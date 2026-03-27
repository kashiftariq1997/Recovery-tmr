import type { LoaderFunctionArgs } from "@remix-run/node";
import {
  Layout,
  Page,
  Text,
  BlockStack,
  Card,
  Banner,
  Button,
  Badge,
  InlineStack,
  Modal,
  InlineGrid,
  Tabs,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";
import {
  useActionData,
  useLoaderData,
  useNavigation,
  useSubmit,
} from "@remix-run/react";
import { useCallback, useState } from "react";
import { useActionToast } from "../hooks/useActionToast";
import {
  GET_PUBLICATIONS,
  BULK_GET_ALL_PRODUCTS,
  BULK_GET_PRODUCTS_IN_PUBLICATION,
  BULK_GET_ALL_COLLECTIONS,
  BULK_GET_COLLECTIONS_IN_PUBLICATION,
} from "../graphql/admin";
import { ShopifyBulk, GraphQL } from "../utils.server";
import { AdminOperationType, GID } from "../types/Utils";
import {
  ActionProcessor,
  createAction,
  createErrorResponse,
  createSuccessResponse,
} from "../utils/remix-extension.server";
import { LatestOperationBanner } from "../components/OperationProgress";
import { renderShopifyId } from "../utils";
import type {
  GetPublicationsQuery,
  GetPublicationsQueryVariables,
} from "../types/codegen/admin/admin.generated";

/**
 * Input type for publication selection
 */
type PublicationInput = {
  publicationId: string;
};

const actionHandlers: ActionProcessor = {
  publishAllProductsToPublication: async ({ admin, session, input }) => {
    const { publicationId } = input as PublicationInput;
    try {
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        BULK_GET_ALL_PRODUCTS,
        AdminOperationType.PUBLICATION_PUBLISH_ALL_PRODUCTS,
        {
          metadata: {
            description: "Get all products to publish to selected publication",
            publicationId,
          },
        },
      );

      return createSuccessResponse(
        operation,
        "Started process to publish all products to the selected publication",
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : String(error),
      );
    }
  },

  unpublishAllProductsFromPublication: async ({ admin, session, input }) => {
    const { publicationId } = input as PublicationInput;
    try {
      const query = BULK_GET_PRODUCTS_IN_PUBLICATION.replace(
        "PUBLICATION_ID_PLACEHOLDER",
        renderShopifyId(publicationId, GID.PUBLICATION).gid || "",
      );

      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        query,
        AdminOperationType.PUBLICATION_UNPUBLISH_ALL_PRODUCTS,
        {
          metadata: {
            description:
              "Get products published to selected publication for unpublishing",
            publicationId,
          },
        },
      );

      return createSuccessResponse(
        operation,
        "Started process to unpublish all products from the selected publication",
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : String(error),
      );
    }
  },

  publishAllCollectionsToPublication: async ({ admin, session, input }) => {
    const { publicationId } = input as PublicationInput;
    try {
      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        BULK_GET_ALL_COLLECTIONS,
        AdminOperationType.PUBLICATION_PUBLISH_ALL_COLLECTIONS,
        {
          metadata: {
            description:
              "Get all collections to publish to selected publication",
            publicationId,
          },
        },
      );

      return createSuccessResponse(
        operation,
        "Started process to publish all collections to the selected publication",
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : String(error),
      );
    }
  },

  unpublishAllCollectionsFromPublication: async ({ admin, session, input }) => {
    const { publicationId } = input as PublicationInput;
    try {
      const query = BULK_GET_COLLECTIONS_IN_PUBLICATION.replace(
        "PUBLICATION_ID_PLACEHOLDER",
        renderShopifyId(publicationId, GID.PUBLICATION).gid || "",
      );

      const operation = await ShopifyBulk.query(
        admin,
        session.shop,
        query,
        AdminOperationType.PUBLICATION_UNPUBLISH_ALL_COLLECTIONS,
        {
          metadata: {
            description:
              "Get collections published to selected publication for unpublishing",
            publicationId,
          },
        },
      );

      return createSuccessResponse(
        operation,
        "Started process to unpublish all collections from the selected publication",
      );
    } catch (error) {
      return createErrorResponse(
        error instanceof Error ? error.message : String(error),
      );
    }
  },
};

type ResourceType = "products" | "collections";

function PublicationCard({
  publication,
  resourceType,
  onPublishAll,
  onUnpublishAll,
  isLoading,
}: {
  publication: any;
  resourceType: ResourceType;
  onPublishAll: (publicationId: string) => void;
  onUnpublishAll: (publicationId: string) => void;
  isLoading: boolean;
}) {
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    action: "publish" | "unpublish" | null;
  }>({
    open: false,
    action: null,
  });

  const resourceLabel =
    resourceType === "products" ? "Products" : "Collections";

  const handleConfirm = useCallback(() => {
    if (confirmModal.action === "publish") {
      onPublishAll(publication.id);
    } else if (confirmModal.action === "unpublish") {
      onUnpublishAll(publication.id);
    }
    setConfirmModal({ open: false, action: null });
  }, [confirmModal.action, publication.id, onPublishAll, onUnpublishAll]);

  return (
    <>
      <Card>
        <BlockStack gap="400">
          <InlineStack align="space-between">
            <Text as="h3" variant="headingMd">
              {publication?.name ||
                publication.catalog?.title ||
                "Unnamed Publication"}
            </Text>
            <Badge tone="info">Publication</Badge>
          </InlineStack>

          <Text as="p" variant="bodySm" tone="subdued">
            ID: {publication.id}
          </Text>

          {publication.catalog?.status && (
            <Text as="p" variant="bodySm">
              Status: {publication.catalog.status}
            </Text>
          )}

          <InlineStack gap="300">
            <Button
              variant="primary"
              onClick={() => setConfirmModal({ open: true, action: "publish" })}
              disabled={isLoading}
              loading={isLoading}
            >
              Publish All {resourceLabel}
            </Button>
            <Button
              variant="secondary"
              tone="critical"
              onClick={() =>
                setConfirmModal({ open: true, action: "unpublish" })
              }
              disabled={isLoading}
              loading={isLoading}
            >
              Unpublish All {resourceLabel}
            </Button>
          </InlineStack>
        </BlockStack>
      </Card>

      <Modal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, action: null })}
        title={`Confirm ${confirmModal.action === "publish" ? "Publish" : "Unpublish"} ${resourceLabel}`}
        primaryAction={{
          content:
            confirmModal.action === "publish"
              ? `Publish All ${resourceLabel}`
              : `Unpublish All ${resourceLabel}`,
          onAction: handleConfirm,
          destructive: confirmModal.action === "unpublish",
          loading: isLoading,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setConfirmModal({ open: false, action: null }),
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <Text as="p">
              {confirmModal.action === "publish"
                ? `You're about to publish ALL ${resourceType} to the publication "${publication.catalog?.title || publication.name}". This operation will make all your store's ${resourceType} available through this sales channel.`
                : `You're about to unpublish ALL ${resourceType} from the publication "${publication.catalog?.title || publication.name}". This operation will remove all ${resourceType} from this sales channel.`}
            </Text>
            <Banner tone="warning">
              <Text as="p">
                This is a bulk operation that will affect all {resourceType} in
                your store. Please make sure this is what you want to do.
              </Text>
            </Banner>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </>
  );
}

export default function PublicationOperationsPage() {
  const nav = useNavigation();
  const submit = useSubmit();
  const actionData = useActionData<typeof action>();
  const { publications } = useLoaderData<typeof loader>();
  const [selectedTab, setSelectedTab] = useState(0);

  const isLoading = ["loading", "submitting"].includes(nav.state);

  useActionToast(actionData);

  const tabs = [
    {
      id: "products",
      content: "Products",
      accessibilityLabel: "Products",
      panelID: "products-panel",
    },
    {
      id: "collections",
      content: "Collections",
      accessibilityLabel: "Collections",
      panelID: "collections-panel",
    },
  ];

  const handlePublishAllProducts = useCallback(
    (publicationId: string) => {
      submit(
        { action: "publishAllProductsToPublication", publicationId },
        { method: "post", encType: "application/json" },
      );
    },
    [submit],
  );

  const handleUnpublishAllProducts = useCallback(
    (publicationId: string) => {
      submit(
        { action: "unpublishAllProductsFromPublication", publicationId },
        { method: "post", encType: "application/json" },
      );
    },
    [submit],
  );

  const handlePublishAllCollections = useCallback(
    (publicationId: string) => {
      submit(
        { action: "publishAllCollectionsToPublication", publicationId },
        { method: "post", encType: "application/json" },
      );
    },
    [submit],
  );

  const handleUnpublishAllCollections = useCallback(
    (publicationId: string) => {
      submit(
        { action: "unpublishAllCollectionsFromPublication", publicationId },
        { method: "post", encType: "application/json" },
      );
    },
    [submit],
  );

  const renderPublicationList = (resourceType: ResourceType) => {
    const onPublish =
      resourceType === "products"
        ? handlePublishAllProducts
        : handlePublishAllCollections;
    const onUnpublish =
      resourceType === "products"
        ? handleUnpublishAllProducts
        : handleUnpublishAllCollections;

    if (!publications?.edges?.length) {
      return (
        <Card>
          <Banner title="No publications available" tone="info">
            <p>
              You don't have any app publications set up. Publications are used
              to organize your {resourceType} for different sales channels. You
              can create publications through your Shopify admin or via API.
            </p>
          </Banner>
        </Card>
      );
    }

    return (
      <BlockStack gap="400">
        {publications.edges.map(({ node }) => (
          <PublicationCard
            key={node.id}
            publication={node}
            resourceType={resourceType}
            onPublishAll={onPublish}
            onUnpublishAll={onUnpublish}
            isLoading={isLoading}
          />
        ))}
      </BlockStack>
    );
  };

  const renderOperationBanners = () => {
    if (selectedTab === 0) {
      return (
        <InlineGrid alignItems="center" columns={"auto auto"} gap={"400"}>
          <BlockStack>
            <LatestOperationBanner
              operationType={
                AdminOperationType.PUBLICATION_PUBLISH_ALL_PRODUCTS
              }
              returnPath="/app/operations/publications"
              showDetails={false}
            />
          </BlockStack>
          <BlockStack>
            <LatestOperationBanner
              operationType={
                AdminOperationType.PUBLICATION_UNPUBLISH_ALL_PRODUCTS
              }
              returnPath="/app/operations/publications"
              showDetails={false}
            />
          </BlockStack>
        </InlineGrid>
      );
    }

    return (
      <InlineGrid alignItems="center" columns={"auto auto"} gap={"400"}>
        <BlockStack>
          <LatestOperationBanner
            operationType={
              AdminOperationType.PUBLICATION_PUBLISH_ALL_COLLECTIONS
            }
            returnPath="/app/operations/publications"
            showDetails={false}
          />
        </BlockStack>
        <BlockStack>
          <LatestOperationBanner
            operationType={
              AdminOperationType.PUBLICATION_UNPUBLISH_ALL_COLLECTIONS
            }
            returnPath="/app/operations/publications"
            showDetails={false}
          />
        </BlockStack>
      </InlineGrid>
    );
  };

  const resourceType: ResourceType =
    selectedTab === 0 ? "products" : "collections";
  const resourceLabel =
    resourceType === "products" ? "products" : "collections";

  return (
    <Page
      title="Publication Operations"
      subtitle="Manage product and collection publishing across your sales channels"
      backAction={{ content: "Operations", url: "/app/operations" }}
    >
      <BlockStack gap={"500"}>
        <Tabs tabs={tabs} selected={selectedTab} onSelect={setSelectedTab} />

        {renderOperationBanners()}

        <Layout>
          <Layout.AnnotatedSection
            title="Available Publications"
            description={`Select a publication to manage ${resourceLabel} publishing. You can publish all ${resourceLabel} to a publication or unpublish all ${resourceLabel} from it.`}
          >
            {renderPublicationList(resourceType)}
          </Layout.AnnotatedSection>

          <Layout.AnnotatedSection
            title="How It Works"
            description="Understanding publication operations"
          >
            <Card>
              <BlockStack gap="400">
                <Text as="h3" variant="headingMd">
                  Publication Operations
                </Text>

                <Text as="p">
                  <strong>
                    Publish All{" "}
                    {resourceType === "products" ? "Products" : "Collections"}:
                  </strong>{" "}
                  This operation will make ALL {resourceLabel} in your store
                  available through the selected publication/sales channel. This
                  is useful when setting up a new sales channel and you want all
                  your {resourceLabel} to be available.
                </Text>

                <Text as="p">
                  <strong>
                    Unpublish All{" "}
                    {resourceType === "products" ? "Products" : "Collections"}:
                  </strong>{" "}
                  This operation will remove ALL {resourceLabel} from the
                  selected publication/sales channel. Use this when you want to
                  stop selling through a particular channel or reset the{" "}
                  {resourceLabel} availability.
                </Text>

                <Banner tone="warning">
                  <Text as="p">
                    These operations affect ALL {resourceLabel} in your store.
                    Make sure you understand the impact before proceeding. The
                    operations run in the background and may take some time to
                    complete depending on the number of {resourceLabel}.
                  </Text>
                </Banner>
              </BlockStack>
            </Card>
          </Layout.AnnotatedSection>
        </Layout>
      </BlockStack>
    </Page>
  );
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);

  try {
    const publicationsResponse = await GraphQL.execute<
      GetPublicationsQuery,
      GetPublicationsQueryVariables
    >(admin, GET_PUBLICATIONS, { variables: { first: 20 } });

    return {
      publications: publicationsResponse?.publications,
    };
  } catch (error) {
    console.error("Failed to load publications:", error);
    return {
      publications: null,
    };
  }
}

export const action = createAction(actionHandlers, { adminAuth: true });
