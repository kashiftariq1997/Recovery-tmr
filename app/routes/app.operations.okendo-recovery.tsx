import type { LoaderFunctionArgs } from "@remix-run/node";
import { Layout, Page, BlockStack, Card, DropZone, Button, Banner, Text, InlineStack, Box, Divider, Badge, RadioButton } from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import { useActionData, useNavigation, useSubmit, useLoaderData, useNavigate } from "@remix-run/react";
import { useState, useCallback, useEffect } from "react";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { ShopifyBulk } from "../utils.server";
import { GET_ALL_PRODUCTS_FOR_MATCHING } from "../graphql/admin";
import { AdminOperationType } from "../types/Utils";
import { LatestOperationBanner } from "../components/OperationProgress";
import { useAppBridgeLoading } from "../hooks/useAppBridgeLoading";
import { useActionToast } from "../hooks/useActionToast";

type MatchingMode = 'fetch' | 'upload';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  // Fetch operations for this type
  const db = (await import("../db.server")).default;

  // Get active operation (RUNNING or PENDING) for conditional UI logic
  const activeOperation = await db.adminOperation.findFirst({
    where: {
      shop: session.shop,
      type: AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS,
      status: {
        in: ["RUNNING", "PENDING"]
      }
    },
    orderBy: {
      updatedAt: 'desc'
    }
  });

  // Get completed operations for download
  const completedOperations = await db.adminOperation.findMany({
    where: {
      shop: session.shop,
      type: AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS,
      status: "COMPLETED"
    },
    orderBy: {
      updatedAt: 'desc'
    },
    take: 10
  });

  return {
    shop: session.shop,
    hasActiveOperation: !!activeOperation,
    completedOperations: completedOperations.map(op => ({
      id: op.id,
      updatedAt: op.updatedAt,
      data: op.data as any,
      result: op.result as any
    }))
  };
};

const actionHandlers: ActionProcessor = {
  /**
   * Upload CSV and store in session for later processing
   */
  uploadCSV: async ({ input }) => {
    try {
      const { csvContent, fileName } = input as { csvContent: string; fileName: string };

      if (!csvContent) {
        return createErrorResponse("No CSV content provided");
      }

      // Basic validation and count failed reviews
      const lines = csvContent.split('\n').filter(line => line.trim());
      if (lines.length < 2) {
        return createErrorResponse("CSV file must contain at least a header row and one data row");
      }

      // Count failed reviews
      const failedCount = lines.slice(1).filter(line => {
        const lowerLine = line.toLowerCase();
        return lowerLine.includes('failed');
      }).length;

      const totalReviews = lines.length - 1;

      if (failedCount === 0) {
        return createErrorResponse("No failed reviews found in this CSV. All reviews have been imported successfully!");
      }

      return createSuccessResponse({
        csvContent,
        fileName,
        totalReviews,
        failedCount,
        successCount: totalReviews - failedCount
      }, `Found ${failedCount} failed reviews out of ${totalReviews} total reviews`);

    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Start bulk operation to fetch all products for matching
   */
  startMatching: async ({ input, admin, session }) => {
    try {
      const { csvContent } = input as { csvContent: string };

      if (!csvContent) {
        return createErrorResponse("No CSV content provided");
      }

      // Start bulk operation to get all products
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        GET_ALL_PRODUCTS_FOR_MATCHING,
        AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS,
        {
          metadata: {
            description: "Fetch all products for Okendo review recovery",
            csvContent, // Store CSV in operation metadata
            fileName: (input as any).fileName || 'reviews.csv'
          }
        }
      );

      return createSuccessResponse({
        operationId: operation.id
      }, "Started product matching operation. This may take a few moments...");

    } catch (error) {
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  },

  /**
   * Direct matching using uploaded products JSONL (no bulk operation)
   */
  directMatching: async ({ input, admin, session }) => {
    try {
      const { csvContent, productsContent, fileName } = input as {
        csvContent: string;
        productsContent: string;
        fileName: string
      };

      if (!csvContent) {
        return createErrorResponse("No reviews CSV content provided");
      }

      if (!productsContent) {
        return createErrorResponse("No products JSONL content provided");
      }

      // Parse products JSONL (same format as bulk operation results)
      const products = parseProductsJSONL(productsContent);

      if (products.length === 0) {
        return createErrorResponse("No products found in uploaded JSONL file");
      }

      // Import the processing function from bulk-operation-results
      const { processOkendoRecovery } = await import("../utils/bulk-operation-results.server");

      // Process matching
      const { outputCSV, unmatchedCSV, stats } = await processOkendoRecovery(csvContent, products);

      const outputFileName = fileName.replace('.csv', '-matched.csv');
      const unmatchedFileName = fileName.replace('.csv', '-unmatched.csv');

      // Upload both CSVs to Shopify (same as bulk operation mode)
      const { ShopifyMedia } = await import("../utils.server");

      // Upload matched reviews
      const csvBlob = new Blob([outputCSV], { type: 'text/csv' });
      const csvFile = new File([csvBlob], outputFileName, { type: 'text/csv' });
      const fileURL = await ShopifyMedia.upload(admin, csvFile, {
        contentType: 'text/csv'
      });

      // Upload unmatched reviews
      const unmatchedBlob = new Blob([unmatchedCSV], { type: 'text/csv' });
      const unmatchedFile = new File([unmatchedBlob], unmatchedFileName, { type: 'text/csv' });
      const unmatchedFileURL = await ShopifyMedia.upload(admin, unmatchedFile, {
        contentType: 'text/csv'
      });

      // Create a completed "operation" record for download history
      const db = (await import("../db.server")).default;
      await db.adminOperation.create({
        data: {
          shop: session.shop,
          type: AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS,
          name: "Okendo Review Recovery (Direct Upload)",
          status: "COMPLETED",
          progress: 100,
          result: {
            stats,
            fileURL,
            fileName: outputFileName,
            unmatchedFileURL,
            unmatchedFileName,
            message: `Successfully matched ${stats.matched} of ${stats.failed} failed reviews using uploaded products file`
          }
        }
      });

      return createSuccessResponse({
        stats,
        fileURL,
        fileName: outputFileName,
        unmatchedFileURL,
        unmatchedFileName
      }, `Successfully matched ${stats.matched} of ${stats.failed} failed reviews. Download both files below.`);

    } catch (error) {
      console.error("Error in direct matching:", error);
      return createErrorResponse(error instanceof Error ? error.message : String(error));
    }
  }
};

/**
 * Parse Shopify bulk operation JSONL file into format expected by matching algorithm
 * JSONL format: each line is a JSON object representing a product
 * This is the same format returned by Shopify bulk operations
 */
function parseProductsJSONL(jsonlContent: string): any[] {
  const lines = jsonlContent.trim().split('\n').filter(line => line.trim());

  if (lines.length === 0) {
    throw new Error("JSONL file is empty");
  }

  const products: any[] = [];

  for (const line of lines) {
    try {
      const product = JSON.parse(line);

      // Only include products with proper structure
      if (product.id && product.id.includes('Product')) {
        products.push(product);
      }
    } catch (error) {
      console.error(`Error parsing JSONL line: ${error}`);
      // Skip invalid lines
    }
  }

  if (products.length === 0) {
    throw new Error("No valid products found in JSONL file");
  }

  return products;
}

export const action = createAction(actionHandlers, {
  source: "okendo-recovery"
});

export default function OkendoRecovery() {
  const nav = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const actionData = useActionData<typeof action>();
  const { shop, hasActiveOperation, completedOperations } = useLoaderData<typeof loader>();

  const [file, setFile] = useState<File | null>(null);
  const [csvContent, setCsvContent] = useState<string>("");
  const [matchingMode, setMatchingMode] = useState<MatchingMode>('fetch');
  const [productsFile, setProductsFile] = useState<File | null>(null);
  const [productsContent, setProductsContent] = useState<string>("");
  const [operationStarted, setOperationStarted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isLoading = ["loading", "submitting"].includes(nav.state);

  // Check if there's an active operation (from server or local state)
  const hasRunningOperation = hasActiveOperation || operationStarted;

  useAppBridgeLoading(isLoading);
  useActionToast(actionData);

  // Reset refreshing state when navigation completes
  useEffect(() => {
    if (nav.state === 'idle' && isRefreshing) {
      setIsRefreshing(false);
    }
  }, [nav.state, isRefreshing]);

  // Reset operationStarted when loader reports no active operation
  // This ensures upload section reappears when operation completes
  useEffect(() => {
    if (!hasActiveOperation) {
      setOperationStarted(false);
    }
  }, [hasActiveOperation]);

  // Handle refresh - triggers loader by navigating to current URL
  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    navigate('.', { replace: true });
  }, [navigate]);

  // Handle Okendo reviews file upload
  const handleDropZoneDrop = useCallback(
    (_dropFiles: File[], acceptedFiles: File[], _rejectedFiles: File[]) => {
      const uploadedFile = acceptedFiles[0];
      if (uploadedFile) {
        setFile(uploadedFile);
        const reader = new FileReader();
        reader.onload = (e) => {
          const content = e.target?.result as string;
          setCsvContent(content);

          // Submit upload action
          submit(
            {
              action: "uploadCSV",
              csvContent: content,
              fileName: uploadedFile.name
            },
            { replace: true, method: "POST", encType: "application/json" }
          );
        };
        reader.readAsText(uploadedFile);
      }
    },
    [submit]
  );

  // Handle products JSONL file upload
  const handleProductsDropZoneDrop = useCallback(
    (_dropFiles: File[], acceptedFiles: File[], _rejectedFiles: File[]) => {
      const uploadedFile = acceptedFiles[0];
      if (uploadedFile) {
        setProductsFile(uploadedFile);
        const reader = new FileReader();
        reader.onload = (e) => {
          const content = e.target?.result as string;
          setProductsContent(content);
        };
        reader.readAsText(uploadedFile);
      }
    },
    []
  );

  // Start matching process
  const handleStartMatching = useCallback(() => {
    if (!csvContent) {
      return;
    }

    if (matchingMode === 'upload' && !productsContent) {
      return;
    }

    setOperationStarted(true);

    if (matchingMode === 'upload') {
      // Direct matching with uploaded products file
      submit(
        {
          action: "directMatching",
          csvContent,
          productsContent,
          fileName: file?.name || 'reviews.csv'
        },
        { replace: true, method: "POST", encType: "application/json" }
      );
    } else {
      // Bulk operation mode (fetch from Shopify)
      submit(
        {
          action: "startMatching",
          csvContent,
          fileName: file?.name || 'reviews.csv'
        },
        { replace: true, method: "POST", encType: "application/json" }
      );
    }
  }, [csvContent, productsContent, matchingMode, file, submit]);

  return (
    <Page
      backAction={{ content: "Operations", url: "/app/operations" }}
      title="Okendo Review Recovery"
      secondaryActions={[
        {
          content: "Refresh",
          onAction: handleRefresh,
          loading: isRefreshing
        }
      ]}
    >
      <Layout>
        {/* Operation Status - Full Width (shows ANY status: running, pending, completed, failed) */}
        <Layout.Section>
          <LatestOperationBanner
            key={completedOperations[0]?.id || 'no-operations'}
            operationType={AdminOperationType.OKENDO_RECOVERY_GET_ALL_PRODUCTS}
            operationsPageUrl="/app/operations/status"
            returnPath="/app/operations/okendo-recovery"
          />
        </Layout.Section>

        <Layout.Section>
          <BlockStack gap="400">
            {/* Instructions */}
            <Banner tone="info">
              <BlockStack gap="200">
                <Text as="p" fontWeight="bold">
                  Fix Failed Okendo Review Imports
                </Text>
                <Text as="p">
                  Upload your Okendo import result CSV → Choose to fetch products from Shopify or upload a products export → Match failed reviews to current products → Download corrected CSV → Re-import into Okendo
                </Text>
              </BlockStack>
            </Banner>

            {/* Upload Section - Hide when operation is running */}
            {!hasRunningOperation && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">
                    Step 1: Upload Okendo Reviews CSV
                  </Text>
                  <DropZone
                    onDrop={handleDropZoneDrop}
                    accept=".csv,text/csv"
                    type="file"
                    allowMultiple={false}
                  >
                    {file ? (
                      <Box padding="400">
                        <BlockStack gap="400">
                          <InlineStack gap="200" align="space-between" blockAlign="center">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              ✓ {file.name}
                            </Text>
                            <Badge tone="success">Uploaded</Badge>
                          </InlineStack>

                          {actionData?.success && actionData.data && (
                            <>
                              <Divider />
                              <BlockStack gap="300">
                                <Text as="h3" variant="headingSm">
                                  Review Statistics
                                </Text>
                                <InlineStack gap="400" wrap={false}>
                                  <Box>
                                    <BlockStack gap="100">
                                      <Text as="p" variant="bodyMd" tone="subdued">
                                        Total Reviews
                                      </Text>
                                      <Text as="p" variant="headingLg">
                                        {actionData.data.totalReviews}
                                      </Text>
                                    </BlockStack>
                                  </Box>
                                  <Box>
                                    <BlockStack gap="100">
                                      <Text as="p" variant="bodyMd" tone="subdued">
                                        Already Successful
                                      </Text>
                                      <Text as="p" variant="headingLg">
                                        <InlineStack gap="100" blockAlign="center">
                                          <Text as="span" tone="success">
                                            {actionData.data.successCount}
                                          </Text>
                                          <Badge tone="success">✓</Badge>
                                        </InlineStack>
                                      </Text>
                                    </BlockStack>
                                  </Box>
                                  <Box>
                                    <BlockStack gap="100">
                                      <Text as="p" variant="bodyMd" tone="subdued">
                                        Failed (To Fix)
                                      </Text>
                                      <Text as="p" variant="headingLg">
                                        <InlineStack gap="100" blockAlign="center">
                                          <Text as="span" tone="critical">
                                            {actionData.data.failedCount}
                                          </Text>
                                          <Badge tone="warning">⚠</Badge>
                                        </InlineStack>
                                      </Text>
                                    </BlockStack>
                                  </Box>
                                </InlineStack>
                              </BlockStack>
                            </>
                          )}
                        </BlockStack>
                      </Box>
                    ) : (
                      <DropZone.FileUpload />
                    )}
                  </DropZone>

                  {csvContent && (
                    <>
                      <Divider />
                      <BlockStack gap="400">
                        <Text as="h2" variant="headingMd">
                          Step 2: Choose Product Data Source
                        </Text>
                        <BlockStack gap="300">
                          <RadioButton
                            label="Fetch products from Shopify (starts bulk operation)"
                            checked={matchingMode === 'fetch'}
                            id="fetch-mode"
                            onChange={() => setMatchingMode('fetch')}
                          />
                          <RadioButton
                            label="Upload products JSONL file (from previous bulk operation)"
                            checked={matchingMode === 'upload'}
                            id="upload-mode"
                            onChange={() => setMatchingMode('upload')}
                          />
                        </BlockStack>

                        {matchingMode === 'upload' && (
                          <>
                            <Divider />
                            <BlockStack gap="300">
                              <Text as="h3" variant="headingSm">
                                Upload Products JSONL File
                              </Text>
                              <Text as="p" tone="subdued">
                                Upload the JSONL file you downloaded from a Shopify bulk operation products query. This is the same file format that the "Fetch from Shopify" option would generate.
                              </Text>
                              <DropZone
                                onDrop={handleProductsDropZoneDrop}
                                accept=".jsonl,.json,application/x-ndjson,application/jsonl"
                                type="file"
                                allowMultiple={false}
                              >
                                {productsFile ? (
                                  <Box padding="400">
                                    <InlineStack gap="200" align="space-between" blockAlign="center">
                                      <Text as="p" variant="bodyMd" fontWeight="semibold">
                                        ✓ {productsFile.name}
                                      </Text>
                                      <Badge tone="success">Uploaded</Badge>
                                    </InlineStack>
                                  </Box>
                                ) : (
                                  <DropZone.FileUpload />
                                )}
                              </DropZone>
                            </BlockStack>
                          </>
                        )}
                      </BlockStack>

                      <Divider />
                      <BlockStack gap="300">
                        <Text as="h2" variant="headingMd">
                          Step 3: Start Matching
                        </Text>
                        <InlineStack gap="200">
                          <Button
                            onClick={handleStartMatching}
                            disabled={isLoading || !csvContent || (matchingMode === 'upload' && !productsContent)}
                            variant="primary"
                          >
                            {matchingMode === 'fetch' ? 'Start Matching (Fetch from Shopify)' : 'Start Matching (Use Uploaded File)'}
                          </Button>
                        </InlineStack>
                      </BlockStack>
                    </>
                  )}
                </BlockStack>
              </Card>
            )}

            {/* Completed Operations List */}
            {completedOperations.length > 0 && (
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">
                    Recent Completed Matches
                  </Text>
                  <Text as="p" tone="subdued">
                    Download your corrected CSV files from previous matching operations
                  </Text>
                  <BlockStack gap="300">
                    {completedOperations.map((op) => {
                      // Support both data structure formats:
                      // - Bulk operations store in op.data.result
                      // - Direct upload stores in op.result
                      const dataResult = (op.data as any)?.result;
                      const directResult = op.result as any;
                      const result = directResult || dataResult;

                      const stats = result?.stats;
                      const fileURL = result?.fileURL;
                      const fileName = result?.fileName || 'matched-reviews.csv';
                      const unmatchedFileURL = result?.unmatchedFileURL;
                      const unmatchedFileName = result?.unmatchedFileName || 'unmatched-reviews.csv';

                      return (
                        <Card key={op.id}>
                          <BlockStack gap="400">
                            {/* Header with date and stats */}
                            <BlockStack gap="200">
                              <Text as="p" variant="bodyMd" fontWeight="semibold">
                                {new Date(op.updatedAt).toLocaleString()}
                              </Text>
                              {stats && (
                                <InlineStack gap="300" wrap={false}>
                                  <InlineStack gap="100" blockAlign="center">
                                    <Text as="span" variant="bodySm" tone="success" fontWeight="semibold">
                                      {stats.matched || 0}
                                    </Text>
                                    <Text as="span" variant="bodySm" tone="subdued">
                                      matched
                                    </Text>
                                  </InlineStack>
                                  <Text as="span" variant="bodySm" tone="subdued">
                                    •
                                  </Text>
                                  <InlineStack gap="100" blockAlign="center">
                                    <Text as="span" variant="bodySm" tone="critical" fontWeight="semibold">
                                      {stats.unmatched || 0}
                                    </Text>
                                    <Text as="span" variant="bodySm" tone="subdued">
                                      unmatched
                                    </Text>
                                  </InlineStack>
                                </InlineStack>
                              )}
                            </BlockStack>

                            {/* Download actions */}
                            <InlineStack gap="200" wrap>
                              {fileURL && (
                                <Button
                                  url={fileURL}
                                  download
                                  variant="primary"
                                >
                                  Download Matched Reviews
                                </Button>
                              )}
                              {unmatchedFileURL && (
                                <Button
                                  url={unmatchedFileURL}
                                  download
                                >
                                  Download Unmatched Reviews
                                </Button>
                              )}
                            </InlineStack>
                          </BlockStack>
                        </Card>
                      );
                    })}
                  </BlockStack>
                </BlockStack>
              </Card>
            )}

            {/* Error Display */}
            {actionData?.errors && actionData.errors.length > 0 && (
              <Banner tone="critical" title="Error">
                {actionData.errors.map((error: string, index: number) => (
                  <Text as="p" key={index}>{error}</Text>
                ))}
              </Banner>
            )}
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
