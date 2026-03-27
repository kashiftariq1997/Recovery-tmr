import type { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
import { useLoaderData, useActionData, useNavigation, useSubmit, useNavigate } from "@remix-run/react";
import { useState, useCallback, useMemo } from "react";
import {
  Page,
  Layout,
  Card,
  Text,
  Button,
  Badge,
  InlineStack,
  Box,
  Banner,
  BlockStack,
  Select,
  TextField,
  Checkbox,
  FormLayout,
  Tag,
  Autocomplete,
  Icon,
  RadioButton,
} from "@shopify/polaris";
import {
  SearchIcon,
  CashDollarIcon,
  FilterIcon,
  PlayIcon,
} from "@shopify/polaris-icons";
import { authenticate } from "~/shopify.server";
import { priceManagementService } from "~/services/price-management.server";
import adminOperationsService from "~/services/admin-operations.server";
import { createErrorResponse, createSuccessResponse } from "~/utils/remix-extension.server";
import { useActionToast } from "~/hooks/useActionToast";
import { useAppBridgeLoading } from "~/hooks/useAppBridgeLoading";
import { AdminOperationType } from "~/types/Utils";
import type { PriceUpdateFilters, PriceUpdateAction } from "../types/PriceManagement";

interface LoaderData {
  hasRunningOperation: boolean;
  hasRunningSync: boolean;
  filterOptions: {
    collections: string[];
    productTypes: string[];
    vendors: string[];
    tags: string[];
  };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);

  try {
    // Check for running price update operations
    const runningPriceOps = await adminOperationsService.getRunningOperations(
      session.shop,
      [AdminOperationType.PRICE_UPDATE]
    );

    // Check for running sync operations
    const runningSyncOps = await adminOperationsService.getRunningOperations(
      session.shop,
      [AdminOperationType.PRICE_SYNC]
    );

    // Get filter options
    const filterOptions = await priceManagementService.getFilterOptions(admin);

    return {
      hasRunningOperation: runningPriceOps.length > 0,
      hasRunningSync: runningSyncOps.length > 0,
      filterOptions,
    };
  } catch (error) {
    console.error("Error loading execute page:", error);
    return {
      hasRunningOperation: false,
      hasRunningSync: false,
      filterOptions: {
        collections: [],
        productTypes: [],
        vendors: [],
        tags: [],
      },
    };
  }
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();

  try {
    // Parse filters from form data
    const filters: PriceUpdateFilters = {
      action: formData.get("action") as PriceUpdateAction,
      value: parseFloat(formData.get("value") as string),
      roundTo: formData.get("roundTo") ? parseFloat(formData.get("roundTo") as string) : undefined,
      updateCompareAt: formData.get("updateCompareAt") === "true",
      collections: formData.getAll("collections").filter(Boolean) as string[],
      productTypes: formData.getAll("productTypes").filter(Boolean) as string[],
      vendors: formData.getAll("vendors").filter(Boolean) as string[],
      tags: formData.getAll("tags").filter(Boolean) as string[],
      tagsMode: formData.get("tagsMode") as 'include' | 'exclude' | undefined,
      minPrice: formData.get("minPrice") ? parseFloat(formData.get("minPrice") as string) : undefined,
      maxPrice: formData.get("maxPrice") ? parseFloat(formData.get("maxPrice") as string) : undefined,
      maxVariants: formData.get("maxVariants") ? parseInt(formData.get("maxVariants") as string) : undefined,
    };

    const result = await priceManagementService.executePriceUpdate(
      admin,
      session.shop,
      filters
    );

    return createSuccessResponse(result, result.message);
  } catch (error) {
    return createErrorResponse(
      `Failed to execute price update: ${error instanceof Error ? error.message : String(error)}`
    );
  }
};

export default function PriceExecutePage() {
  const { hasRunningOperation, hasRunningSync, filterOptions } = useLoaderData<LoaderData>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const submit = useSubmit();
  const navigate = useNavigate();
  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";

  useAppBridgeLoading(isLoading);
  useActionToast(actionData);

  // Prevent concurrent operations
  const hasAnyRunningOperation = hasRunningOperation || hasRunningSync;

  // Form state
  const [priceAction, setPriceAction] = useState<PriceUpdateAction>("INCREASE_PERCENTAGE");
  const [value, setValue] = useState("10");
  const [roundTo, setRoundTo] = useState("");
  const [updateCompareAt, setUpdateCompareAt] = useState(false);

  // Filters
  const [selectedCollections, setSelectedCollections] = useState<string[]>([]);
  const [selectedProductTypes, setSelectedProductTypes] = useState<string[]>([]);
  const [selectedVendors, setSelectedVendors] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagsMode, setTagsMode] = useState<'include' | 'exclude'>('include');
  const [tagSearchValue, setTagSearchValue] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [maxVariants, setMaxVariants] = useState("");

  // Filters visibility
  const [showFilters, setShowFilters] = useState(false);

  const handleExecute = useCallback(() => {
    const formData = new FormData();
    formData.append("action", priceAction);
    formData.append("value", value);
    if (roundTo) formData.append("roundTo", roundTo);
    formData.append("updateCompareAt", updateCompareAt.toString());

    selectedCollections.forEach(c => formData.append("collections", c));
    selectedProductTypes.forEach(t => formData.append("productTypes", t));
    selectedVendors.forEach(v => formData.append("vendors", v));

    selectedTags.forEach(tag => formData.append("tags", tag));
    if (selectedTags.length > 0) {
      formData.append("tagsMode", tagsMode);
    }

    if (minPrice) formData.append("minPrice", minPrice);
    if (maxPrice) formData.append("maxPrice", maxPrice);
    if (maxVariants) formData.append("maxVariants", maxVariants);

    submit(formData, { method: "post" });
  }, [priceAction, value, roundTo, updateCompareAt, selectedCollections, selectedProductTypes, selectedVendors, selectedTags, tagsMode, minPrice, maxPrice, maxVariants, submit]);

  const getActionDescription = () => {
    const val = parseFloat(value) || 0;
    switch (priceAction) {
      case "INCREASE_PERCENTAGE":
        return `Increase prices by ${val}%`;
      case "DECREASE_PERCENTAGE":
        return `Decrease prices by ${val}%`;
      case "INCREASE_FIXED":
        return `Increase prices by $${val}`;
      case "DECREASE_FIXED":
        return `Decrease prices by $${val}`;
      case "SET_FIXED":
        return `Set all prices to $${val}`;
      case "ROUND_UP":
        return `Round prices up to nearest $${val}`;
      case "ROUND_DOWN":
        return `Round prices down to nearest $${val}`;
      case "SET_COMPARE_AT_FIXED":
        return `Set all compare-at prices to $${val}`;
      case "INCREASE_COMPARE_AT_PERCENTAGE":
        return `Increase compare-at prices by ${val}%`;
      case "DECREASE_COMPARE_AT_PERCENTAGE":
        return `Decrease compare-at prices by ${val}%`;
      case "INCREASE_COMPARE_AT_FIXED":
        return `Increase compare-at prices by $${val}`;
      case "DECREASE_COMPARE_AT_FIXED":
        return `Decrease compare-at prices by $${val}`;
      default:
        return "";
    }
  };

  const getPreviewExample = () => {
    const val = parseFloat(value) || 0;
    const samplePrice = 49.99;
    const sampleCompareAt = 69.99;
    let newPrice = samplePrice;

    switch (priceAction) {
      case "INCREASE_PERCENTAGE":
        newPrice = samplePrice * (1 + val / 100);
        break;
      case "DECREASE_PERCENTAGE":
        newPrice = samplePrice * (1 - val / 100);
        break;
      case "INCREASE_FIXED":
        newPrice = samplePrice + val;
        break;
      case "DECREASE_FIXED":
        newPrice = samplePrice - val;
        break;
      case "SET_FIXED":
        newPrice = val;
        break;
      case "ROUND_UP":
        newPrice = Math.ceil(samplePrice / val) * val;
        break;
      case "ROUND_DOWN":
        newPrice = Math.floor(samplePrice / val) * val;
        break;
      case "SET_COMPARE_AT_FIXED":
        return `$${sampleCompareAt.toFixed(2)} → $${val.toFixed(2)} (Compare At)`;
      case "INCREASE_COMPARE_AT_PERCENTAGE":
        newPrice = sampleCompareAt * (1 + val / 100);
        return `$${sampleCompareAt.toFixed(2)} → $${newPrice.toFixed(2)} (Compare At)`;
      case "DECREASE_COMPARE_AT_PERCENTAGE":
        newPrice = sampleCompareAt * (1 - val / 100);
        return `$${sampleCompareAt.toFixed(2)} → $${newPrice.toFixed(2)} (Compare At)`;
      case "INCREASE_COMPARE_AT_FIXED":
        newPrice = sampleCompareAt + val;
        return `$${sampleCompareAt.toFixed(2)} → $${newPrice.toFixed(2)} (Compare At)`;
      case "DECREASE_COMPARE_AT_FIXED":
        newPrice = sampleCompareAt - val;
        return `$${sampleCompareAt.toFixed(2)} → $${newPrice.toFixed(2)} (Compare At)`;
    }

    if (roundTo && !priceAction.includes("COMPARE_AT")) {
      const decimal = parseFloat(roundTo) % 1;
      if (decimal > 0) {
        newPrice = Math.floor(newPrice) + decimal;
      } else {
        newPrice = Math.round(newPrice / parseFloat(roundTo)) * parseFloat(roundTo);
      }
    }

    return `$${samplePrice.toFixed(2)} → $${newPrice.toFixed(2)}`;
  };

  // Count active filters
  const activeFiltersCount =
    selectedCollections.length +
    selectedProductTypes.length +
    selectedVendors.length +
    selectedTags.length +
    (minPrice ? 1 : 0) +
    (maxPrice ? 1 : 0);

  // Tag selection helpers
  const removeTag = useCallback((tagToRemove: string) => () => {
    setSelectedTags((prev) => prev.filter(tag => tag !== tagToRemove));
  }, []);

  // Generate deselected options for Autocomplete
  const deselectedTagOptions = useMemo(() => {
    return filterOptions.tags.filter(
      tag => !selectedTags.includes(tag)
    );
  }, [filterOptions.tags, selectedTags]);

  // Generate filtered options based on search
  const tagOptions = useMemo(() => {
    if (tagSearchValue === '') {
      return deselectedTagOptions;
    }

    const filterRegex = new RegExp(tagSearchValue, 'i');
    return deselectedTagOptions.filter(tag => tag.match(filterRegex));
  }, [deselectedTagOptions, tagSearchValue]);

  // Convert to option format for Autocomplete
  const tagAutocompleteOptions = useMemo(() => {
    return tagOptions.map(tag => ({ value: tag, label: tag }));
  }, [tagOptions]);

  // Handle tag selection
  const updateTagSelection = useCallback((selected: string[]) => {
    const newTag = selected.find(tag => !selectedTags.includes(tag));
    if (newTag) {
      setSelectedTags(prev => [...prev, newTag]);
      setTagSearchValue('');
    }
  }, [selectedTags]);

  // Text field component for Autocomplete
  const tagTextField = (
    <Autocomplete.TextField
      onChange={setTagSearchValue}
      label="Search and select tags"
      value={tagSearchValue}
      placeholder="Start typing to search tags..."
      autoComplete="off"
      prefix={<Icon source={SearchIcon} />}
    />
  );

  return (
    <Page
      title="Execute Price Update"
      subtitle="Configure and execute bulk price changes across your products"
      backAction={{ url: "/app/operations/prices" }}
      primaryAction={{
        content: "Execute Price Update",
        icon: PlayIcon,
        onAction: handleExecute,
        loading: isSubmitting,
        disabled: hasAnyRunningOperation || !value,
      }}
      secondaryActions={[
        {
          content: "Cancel",
          onAction: () => navigate("/app/operations/prices"),
        },
      ]}
    >
      <Layout>
        {hasAnyRunningOperation && (
          <Layout.Section>
            <Banner
              title="Operation in Progress"
              tone="warning"
            >
              {hasRunningSync && <p>A price sync operation is currently running.</p>}
              {hasRunningOperation && <p>A price update operation is currently running.</p>}
              <p>Please wait for the current operation to complete before starting a new one.</p>
            </Banner>
          </Layout.Section>
        )}

        <Layout.Section>
          <BlockStack gap="400">
            {/* Price Action Configuration Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={CashDollarIcon} tone="base" />
                    <Text variant="headingMd" as="h2">Price Action</Text>
                  </InlineStack>
                </InlineStack>

                <FormLayout>
                  <Select
                    label="Action Type"
                    options={[
                      { label: "Price: Increase by Percentage", value: "INCREASE_PERCENTAGE" },
                      { label: "Price: Decrease by Percentage", value: "DECREASE_PERCENTAGE" },
                      { label: "Price: Increase by Fixed Amount", value: "INCREASE_FIXED" },
                      { label: "Price: Decrease by Fixed Amount", value: "DECREASE_FIXED" },
                      { label: "Price: Set Fixed Price", value: "SET_FIXED" },
                      { label: "Price: Round Up to Nearest", value: "ROUND_UP" },
                      { label: "Price: Round Down to Nearest", value: "ROUND_DOWN" },
                      { label: "Compare At: Set Fixed Price", value: "SET_COMPARE_AT_FIXED" },
                      { label: "Compare At: Increase by Percentage", value: "INCREASE_COMPARE_AT_PERCENTAGE" },
                      { label: "Compare At: Decrease by Percentage", value: "DECREASE_COMPARE_AT_PERCENTAGE" },
                      { label: "Compare At: Increase by Fixed Amount", value: "INCREASE_COMPARE_AT_FIXED" },
                      { label: "Compare At: Decrease by Fixed Amount", value: "DECREASE_COMPARE_AT_FIXED" },
                    ]}
                    value={priceAction}
                    onChange={(val) => setPriceAction(val as PriceUpdateAction)}
                  />

                  <FormLayout.Group>
                    <TextField
                      label="Value"
                      type="number"
                      value={value}
                      onChange={setValue}
                      suffix={priceAction.includes("PERCENTAGE") ? "%" : "$"}
                      helpText={
                        priceAction === "SET_FIXED" || priceAction === "SET_COMPARE_AT_FIXED"
                          ? "All prices will be set to this value"
                          : priceAction.includes("ROUND")
                            ? "Round to nearest multiple of this value"
                            : "Amount to adjust prices by"
                      }
                      autoComplete="off"
                    />

                    {!priceAction.includes("COMPARE_AT") && (
                      <TextField
                        label="Round Result To (Optional)"
                        type="number"
                        value={roundTo}
                        onChange={setRoundTo}
                        helpText="e.g., 0.99 for .99 endings, 5 for nearest $5"
                        placeholder="No rounding"
                        autoComplete="off"
                      />
                    )}
                  </FormLayout.Group>

                  {!priceAction.includes("COMPARE_AT") && (
                    <Checkbox
                      label="Also update compare-at prices"
                      checked={updateCompareAt}
                      onChange={setUpdateCompareAt}
                      helpText="Apply the same changes to compare-at prices where they exist"
                    />
                  )}
                </FormLayout>

                {/* Preview Badge */}
                <Box
                  background="bg-surface-secondary"
                  padding="400"
                  borderRadius="200"
                >
                  <BlockStack gap="200">
                    <InlineStack gap="200" blockAlign="center">
                      <Badge tone="info">Preview</Badge>
                      <Text variant="headingSm" as="h3" fontWeight="semibold">
                        {getActionDescription()}
                      </Text>
                    </InlineStack>
                    <InlineStack gap="400" blockAlign="center" wrap>
                      <InlineStack gap="200" blockAlign="center">
                        <Text variant="bodySm" as="span" tone="subdued">Example:</Text>
                        <Text variant="bodySm" as="span" fontWeight="semibold">
                          {getPreviewExample()}
                        </Text>
                      </InlineStack>
                      {!priceAction.includes("COMPARE_AT") && updateCompareAt && (
                        <Badge tone="attention">Compare-at prices included</Badge>
                      )}
                    </InlineStack>
                  </BlockStack>
                </Box>
              </BlockStack>
            </Card>

            {/* Filters Section */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <InlineStack gap="200" blockAlign="center">
                    <Icon source={FilterIcon} tone="base" />
                    <Text variant="headingMd" as="h2">Product Filters</Text>
                    {activeFiltersCount > 0 && (
                      <Badge tone="info">{`${activeFiltersCount} active`}</Badge>
                    )}
                  </InlineStack>
                  <Button
                    onClick={() => setShowFilters(!showFilters)}
                    variant="plain"
                    disclosure={showFilters ? "up" : "down"}
                  >
                    {showFilters ? "Hide" : "Show"} Filters
                  </Button>
                </InlineStack>

                {!showFilters && activeFiltersCount === 0 && (
                  <Text variant="bodySm" as="p" tone="subdued">
                    No filters applied - all products will be affected
                  </Text>
                )}

                {!showFilters && activeFiltersCount > 0 && (
                  <InlineStack gap="200" wrap>
                    {selectedCollections.length > 0 && (
                      <Badge>{`Collection: ${selectedCollections[0]}`}</Badge>
                    )}
                    {selectedProductTypes.length > 0 && (
                      <Badge>{`Type: ${selectedProductTypes[0]}`}</Badge>
                    )}
                    {selectedVendors.length > 0 && (
                      <Badge>{`Vendor: ${selectedVendors[0]}`}</Badge>
                    )}
                    {selectedTags.length > 0 && (
                      <Badge tone={tagsMode === 'exclude' ? 'warning' : 'info'}>
                        {`${tagsMode === 'exclude' ? 'Exclude' : 'Include'} ${selectedTags.length.toString()} tag${selectedTags.length > 1 ? 's' : ''}`}
                      </Badge>
                    )}
                    {(minPrice || maxPrice) && (
                      <Badge>
                        {`Price: ${minPrice ? `$${minPrice}` : '—'} - ${maxPrice ? `$${maxPrice}` : '—'}`}
                      </Badge>
                    )}
                  </InlineStack>
                )}

                {showFilters && (
                  <BlockStack gap="400">
                    <FormLayout>
                      <FormLayout.Group>
                        <Select
                          label="Collection"
                          options={[
                            { label: "All collections", value: "" },
                            ...filterOptions.collections.map(c => ({ label: c, value: c }))
                          ]}
                          value={selectedCollections[0] || ""}
                          onChange={(val) => val ? setSelectedCollections([val]) : setSelectedCollections([])}
                        />

                        <Select
                          label="Product Type"
                          options={[
                            { label: "All types", value: "" },
                            ...filterOptions.productTypes.map(t => ({ label: t, value: t }))
                          ]}
                          value={selectedProductTypes[0] || ""}
                          onChange={(val) => val ? setSelectedProductTypes([val]) : setSelectedProductTypes([])}
                        />

                        <Select
                          label="Vendor"
                          options={[
                            { label: "All vendors", value: "" },
                            ...filterOptions.vendors.map(v => ({ label: v, value: v }))
                          ]}
                          value={selectedVendors[0] || ""}
                          onChange={(val) => val ? setSelectedVendors([val]) : setSelectedVendors([])}
                        />
                      </FormLayout.Group>

                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">Product Tags</Text>

                        <InlineStack gap="400">
                          <RadioButton
                            label="Include products with these tags"
                            id="include"
                            name="tagsMode"
                            checked={tagsMode === 'include'}
                            onChange={() => setTagsMode('include')}
                          />
                          <RadioButton
                            label="Exclude products with these tags"
                            id="exclude"
                            name="tagsMode"
                            checked={tagsMode === 'exclude'}
                            onChange={() => setTagsMode('exclude')}
                          />
                        </InlineStack>

                        <Autocomplete
                          options={tagAutocompleteOptions}
                          selected={selectedTags}
                          onSelect={updateTagSelection}
                          textField={tagTextField}
                          allowMultiple
                        />

                        {selectedTags.length > 0 && (
                          <Box>
                            <InlineStack gap="200" wrap>
                              {selectedTags.map((tag) => (
                                <Tag key={tag} onRemove={removeTag(tag)}>
                                  {tag}
                                </Tag>
                              ))}
                            </InlineStack>
                          </Box>
                        )}
                      </BlockStack>

                      <FormLayout.Group>
                        <TextField
                          label="Minimum Price"
                          type="number"
                          value={minPrice}
                          onChange={setMinPrice}
                          prefix="$"
                          placeholder="0.00"
                          autoComplete="off"
                        />

                        <TextField
                          label="Maximum Price"
                          type="number"
                          value={maxPrice}
                          onChange={setMaxPrice}
                          prefix="$"
                          placeholder="No limit"
                          autoComplete="off"
                        />
                      </FormLayout.Group>

                      <TextField
                        label="Limit Variants (Optional)"
                        type="number"
                        value={maxVariants}
                        onChange={setMaxVariants}
                        helpText="Limit the number of variants to update for testing"
                        placeholder="No limit"
                        autoComplete="off"
                      />
                    </FormLayout>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
