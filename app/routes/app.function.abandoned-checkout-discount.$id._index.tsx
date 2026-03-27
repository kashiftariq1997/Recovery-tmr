import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { useState, useCallback } from "react";
import { Page, Layout, BlockStack, Banner, Badge, Card, Text, Form, FormLayout, Checkbox, TextField, Button, DatePicker, InlineStack, Box, Select, Popover, Icon } from "@shopify/polaris";
import { CalendarIcon, ClockIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";
import { CREATE_AUTOMATIC_APP_DISCOUNT, CREATE_DISCOUNT_CODE_APP, GET_SHOPIFY_FUNCTION } from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { ActionProcessor, createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";
import { getShopSettings, GraphQL } from "../utils.server";
import { CreateAutomaticAppDiscountMutation, CreateAutomaticAppDiscountMutationVariables, CreateDiscountCodeAppMutation, CreateDiscountCodeAppMutationVariables, GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables } from "../types/codegen/admin/admin.generated";
import { DiscountClass } from "../types/codegen/admin/admin.types";

/**
 * Loads Shopify Function for the abandoned checkout discount creation page
 */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const functionId = params.id;

  if (!functionId) {
    throw new Error("Function ID is required");
  }

  try {
    // Get the function details
    const functionResponse = await GraphQL.execute<GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables>(admin, GET_SHOPIFY_FUNCTION, {
      variables: { id: functionId }
    });

    // Get shop settings to check abandoned checkout configuration
    const settings = await getShopSettings(session.shop);
    const abandonedCheckoutConfig = settings?.abandonedCheckout;

    return {
      shopifyFunction: functionResponse?.shopifyFunction,
      functionId,
      abandonedCheckoutConfig,
      isConfigured: Boolean(abandonedCheckoutConfig?.enabled),
      error: null
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      functionId,
      abandonedCheckoutConfig: null,
      isConfigured: false,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

/**
 * Define action handlers for abandoned checkout discount creation operations
 */
const handlers: ActionProcessor = {
  create_discount: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      // Abandoned checkout discount configuration
      const discountMetafieldConfig = {
        abandonedCheckoutDiscount: true,
        rules: [
          {
            productSelector: {
              productVariantIds: input.variantIds ? JSON.parse(input.variantIds) : []
            }
          }
        ]
      };

      // Format dates to ISO string if they exist
      const startsAt = input.startsAt || new Date().toISOString();
      const endsAt = input.endsAt || undefined;

      // Common combines with settings
      const combinesWith = {
        orderDiscounts: input.combinesWithOrderDiscounts === "true",
        productDiscounts: input.combinesWithProductDiscounts === "true",
        shippingDiscounts: input.combinesWithShippingDiscounts === "true"
      };

      // Create metafields for the discount
      const metafields = [
        {
          namespace: "tmr_app",
          key: "function_configuration",
          type: "json",
          value: JSON.stringify(discountMetafieldConfig)
        },
        {
          namespace: "tmr_app",
          key: "additional_information",
          type: "single_line_text_field",
          value: `Abandoned Checkout Discount - Created at ${new Date().toISOString()}`
        }
      ];

      // Decide whether to create a discount code or an automatic discount
      if (input.isDiscountCode === "true") {
        // Create discount code
        const discountCodeCreateResponse = await GraphQL.execute<CreateDiscountCodeAppMutation, CreateDiscountCodeAppMutationVariables>(admin, CREATE_DISCOUNT_CODE_APP, {
          variables: {
            codeAppDiscount: {
              title: input.title || `${appName} - Abandoned Checkout Discount Code`,
              functionId: String(input.functionId),
              combinesWith,
              startsAt,
              endsAt,
              usageLimit: input.usageLimit ? parseInt(input.usageLimit) : null,
              code: input.code || `COMEBACK${Math.floor(Math.random() * 10000)}`,
              appliesOncePerCustomer: input.appliesOncePerCustomer === "true",
              metafields,
              discountClasses: [DiscountClass.Product]
            }
          }
        });

        // Check for user errors
        const userErrors = discountCodeCreateResponse?.discountCodeAppCreate?.userErrors;
        if (userErrors && userErrors.length > 0) {
          return createErrorResponse(`Failed to create discount code: ${userErrors[0].message}`);
        }

        return createSuccessResponse(
          discountCodeCreateResponse?.discountCodeAppCreate?.codeAppDiscount,
          "Abandoned checkout discount code created successfully"
        );
      } else {
        // Create automatic discount
        const discountCreateResponse = await GraphQL.execute<CreateAutomaticAppDiscountMutation, CreateAutomaticAppDiscountMutationVariables>(admin, CREATE_AUTOMATIC_APP_DISCOUNT, {
          variables: {
            discount: {
              title: input.title || `${appName} - Abandoned Checkout Automatic Discount`,
              functionId: String(input.functionId),
              combinesWith,
              startsAt,
              endsAt,
              metafields,
              discountClasses: [DiscountClass.Product],
            }
          }
        });

        // Check for user errors
        const userErrors = discountCreateResponse?.discountAutomaticAppCreate?.userErrors;
        if (userErrors && userErrors.length > 0) {
          return createErrorResponse(`Failed to create automatic discount: ${userErrors[0].message}`);
        }

        return createSuccessResponse(
          discountCreateResponse?.discountAutomaticAppCreate?.automaticAppDiscount,
          "Abandoned checkout automatic discount created successfully"
        );
      }
    } catch (error) {
      console.error("Create abandoned checkout discount error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  }
};

/**
 * Export the action function using the createAction utility
 */
export const action = createAction(handlers, {
  source: "abandoned-checkout-discount"
});

/**
 * AbandonedCheckoutDiscountDetail - Component for creating abandoned checkout discounts
 */
export default function AbandonedCheckoutDiscountDetail() {
  const nav = useNavigation();
  const submit = useSubmit();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  // Form states
  const [isDiscountCode, setIsDiscountCode] = useState(false);
  const [title, setTitle] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [appliesOncePerCustomer, setAppliesOncePerCustomer] = useState(false);

  // Date and time picker states
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [startDateMonth, setStartDateMonth] = useState({ month: new Date().getMonth(), year: new Date().getFullYear() });
  const [endDateMonth, setEndDateMonth] = useState({ month: new Date().getMonth(), year: new Date().getFullYear() });
  const [dateError, setDateError] = useState<string | null>(null);

  // Time picker states
  const [showEndDate, setShowEndDate] = useState(false);
  const [startHour, setStartHour] = useState("09");
  const [startMinute, setStartMinute] = useState("00");
  const [startAmPm, setStartAmPm] = useState("AM");
  const [endHour, setEndHour] = useState("05");
  const [endMinute, setEndMinute] = useState("00");
  const [endAmPm, setEndAmPm] = useState("PM");

  // Date picker popovers
  const [startDatePopoverActive, setStartDatePopoverActive] = useState(false);
  const [endDatePopoverActive, setEndDatePopoverActive] = useState(false);

  // Combines with settings
  const [combinesWithProductDiscounts, setCombinesWithProductDiscounts] = useState(false);
  const [combinesWithOrderDiscounts, setCombinesWithOrderDiscounts] = useState(false);
  const [combinesWithShippingDiscounts, setCombinesWithShippingDiscounts] = useState(false);

  // Extract data from loader
  const { shopifyFunction, functionId, abandonedCheckoutConfig, isConfigured } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  // Define loading states
  const isSubmitting = ["loading", "submitting"].includes(nav.state) && nav.formMethod === "POST";
  const isLoading = ["loading"].includes(nav.state) || isSubmitting;

  // Determine data states
  const isDataLoaded = !!shopifyFunction;

  // Safe access to IDs
  const functionIdSafe = shopifyFunction?.id || functionId;

  // Handle date picker month changes
  const handleStartDateMonthChange = useCallback(
    (month: number, year: number) => setStartDateMonth({ month, year }),
    []
  );

  const handleEndDateMonthChange = useCallback(
    (month: number, year: number) => setEndDateMonth({ month, year }),
    []
  );

  // Toast hooks
  useActionToast(actionData);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || "Failed to load function data. Please refresh the page."
    }
  );

  /**
   * Validates if the end date/time is after the start date/time
   * @param {Date} start - The start date
   * @param {Date} end - The end date
   * @returns {boolean} Whether the end date is valid
   */
  const validateDateRange = useCallback((start: Date, end: Date | undefined): boolean => {
    if (!end) return true;

    // Create full datetime objects for comparison
    const fullStartDate = combineDateAndTime(start, startHour, startMinute, startAmPm);
    const fullEndDate = combineDateAndTime(end, endHour, endMinute, endAmPm);

    // End date must be after start date
    return fullEndDate > fullStartDate;
  }, [startHour, startMinute, startAmPm, endHour, endMinute, endAmPm]);

  /**
   * Creates a full datetime by combining date and time components
   */
  const combineDateAndTime = useCallback((date: Date, hour: string, minute: string, amPm: string): Date => {
    const result = new Date(date);
    let hourNum = parseInt(hour);

    // Convert to 24-hour format
    if (amPm === "PM" && hourNum < 12) {
      hourNum += 12;
    } else if (amPm === "AM" && hourNum === 12) {
      hourNum = 0;
    }

    result.setHours(hourNum, parseInt(minute), 0, 0);
    return result;
  }, []);

  // Date picker handlers
  const handleStartDateChange = useCallback(
    (date: Date | { start: Date; end: Date }) => {
      let newStartDate: Date;

      if (date instanceof Date) {
        newStartDate = date;
      } else {
        newStartDate = date.start;
      }

      setStartDate(newStartDate);

      // Validate date range if end date exists
      if (endDate) {
        if (!validateDateRange(newStartDate, endDate)) {
          setDateError("End date must be after start date");
        } else {
          setDateError(null);
        }
      }

      setStartDatePopoverActive(false);
    },
    [endDate, validateDateRange]
  );

  const handleEndDateChange = useCallback(
    (date: Date | { start: Date; end: Date } | null) => {
      let newEndDate: Date | undefined;

      if (date === null) {
        newEndDate = undefined;
        setDateError(null);
      } else if (date instanceof Date) {
        newEndDate = date;
        // Validate that end date is after start date
        if (!validateDateRange(startDate, newEndDate)) {
          setDateError("End date must be after start date");
        } else {
          setDateError(null);
        }
      } else {
        newEndDate = date.start;
        // Validate that end date is after start date
        if (!validateDateRange(startDate, newEndDate)) {
          setDateError("End date must be after start date");
        } else {
          setDateError(null);
        }
      }

      setEndDate(newEndDate);
      setEndDatePopoverActive(false);
    },
    [startDate, validateDateRange]
  );

  /**
   * Toggles the end date section
   */
  const toggleShowEndDate = useCallback(() => {
    const nextShowEndDate = !showEndDate;
    setShowEndDate(nextShowEndDate);

    // If enabling end date and no date is set, set it to tomorrow
    if (nextShowEndDate && !endDate) {
      const tomorrow = new Date(startDate);
      tomorrow.setDate(tomorrow.getDate() + 1);
      setEndDate(tomorrow);
      setDateError(null); // Reset any errors
    }

    // If disabling end date, clear any errors
    if (!nextShowEndDate) {
      setDateError(null);
    }
  }, [showEndDate, endDate, startDate]);

  /**
   * Clears the end date
   */
  const clearEndDate = useCallback(() => {
    setEndDate(undefined);
    setShowEndDate(false);
    setDateError(null); // Clear any date errors
  }, []);

  /**
   * Toggle popover states
   */
  const toggleStartDatePopover = useCallback(() => {
    setStartDatePopoverActive(prev => !prev);
  }, []);

  const toggleEndDatePopover = useCallback(() => {
    setEndDatePopoverActive(prev => !prev);
  }, []);

  /**
   * Validates the date range when time values change
   */
  const validateTimeChange = useCallback(() => {
    if (showEndDate && endDate) {
      if (!validateDateRange(startDate, endDate)) {
        setDateError("End date and time must be after start date and time");
      } else {
        setDateError(null);
      }
    }
  }, [showEndDate, endDate, startDate, validateDateRange]);

  /**
   * Gets options for hour select
   */
  const getHourOptions = useCallback(() => {
    return Array(12).fill(0).map((_, i) => {
      const hour = i === 0 ? 12 : i;
      return { label: hour.toString().padStart(2, "0"), value: hour.toString().padStart(2, "0") };
    });
  }, []);

  /**
   * Gets options for minute select
   */
  const getMinuteOptions = useCallback(() => {
    return [0, 15, 30, 45].map(minute => ({
      label: minute.toString().padStart(2, "0"),
      value: minute.toString().padStart(2, "0")
    }));
  }, []);

  /**
   * Handles form submission
   */
  const handleSubmit = useCallback(() => {
    if (!isDataLoaded || !functionIdSafe) {
      console.warn("Cannot create: missing function ID");
      return;
    }

    if (!isConfigured) {
      console.warn("Cannot create: abandoned checkout not configured");
      return;
    }

    // Validate the date range if end date is set
    if (showEndDate && endDate) {
      const isValid = validateDateRange(startDate, endDate);
      if (!isValid) {
        setDateError("End date must be after start date");
        return;
      }
    }

    // Combine date and time for start and end dates
    const fullStartDate = combineDateAndTime(startDate, startHour, startMinute, startAmPm);
    const fullEndDate = endDate && showEndDate ? combineDateAndTime(endDate, endHour, endMinute, endAmPm) : undefined;

    submit({
      action: "create_discount",
      functionId: functionIdSafe,
      title,
      isDiscountCode: isDiscountCode.toString(),
      code: discountCode || `COMEBACK${Math.floor(Math.random() * 10000)}`,
      usageLimit,
      appliesOncePerCustomer: appliesOncePerCustomer.toString(),
      startsAt: fullStartDate.toISOString(),
      endsAt: fullEndDate ? fullEndDate.toISOString() : null,
      combinesWithProductDiscounts: combinesWithProductDiscounts.toString(),
      combinesWithOrderDiscounts: combinesWithOrderDiscounts.toString(),
      combinesWithShippingDiscounts: combinesWithShippingDiscounts.toString(),
      variantIds: JSON.stringify(abandonedCheckoutConfig?.variantIds || [])
    }, { replace: true, method: "POST", encType: "application/json" });
  }, [
    isDataLoaded, functionIdSafe, isConfigured, submit, title, isDiscountCode,
    discountCode, usageLimit, appliesOncePerCustomer, startDate, endDate,
    combinesWithProductDiscounts, combinesWithOrderDiscounts, combinesWithShippingDiscounts,
    startHour, startMinute, startAmPm, endHour, endMinute, endAmPm, showEndDate,
    combineDateAndTime, validateDateRange, abandonedCheckoutConfig
  ]);

  /**
   * Generates a random discount code
   */
  const generateRandomCode = useCallback(() => {
    setDiscountCode(`COMEBACK${Math.floor(Math.random() * 10000)}`);
  }, []);

  /** 
   * Component text content
   */
  const coms = {
    pageTitle: shopifyFunction?.title || "Function Details",
    pageSubtitle: shopifyFunction?.description || "No description available",
    backAction: "Functions",
    badge: (id: string) => `Function Id: ${id}`,
    buttons: {
      create: "Create Discount",
      generatingCode: "Generating...",
      generateCode: "Generate Code"
    },
    bannerMessages: {
      noData: {
        title: "Function Data Not Available",
        content: "Unable to load function data. Please try refreshing the page."
      },
      createDiscount: {
        title: "Create Abandoned Checkout Discount",
        content: "Configure your abandoned checkout discount settings below. You can create either an automatic discount that applies automatically, or a discount code that customers must enter at checkout."
      },
      notConfigured: {
        title: "Abandoned Checkout Not Configured",
        content: "You need to configure your abandoned checkout settings before creating discounts. This includes setting up product variants, discount codes, and market configurations."
      },
      configured: {
        title: "Abandoned Checkout Configured",
        content: "Your abandoned checkout is configured and ready for discount creation."
      }
    },
    errors: {
      generic: "An error occurred. Please try again.",
      loading: "Failed to load function data. Please refresh the page."
    }
  };

  /**
   * Gets appropriate banner info based on function status
   * @returns {Object} Banner info object with title, content, and tone
   */
  const getBannerInfo = () => {
    if (!isDataLoaded) {
      return {
        tone: "critical",
        title: coms.bannerMessages.noData.title,
        content: coms.bannerMessages.noData.content
      };
    }

    if (!isConfigured) {
      return {
        tone: "warning",
        title: coms.bannerMessages.notConfigured.title,
        content: coms.bannerMessages.notConfigured.content
      };
    }

    return {
      tone: "success",
      title: coms.bannerMessages.configured.title,
      content: `${coms.bannerMessages.configured.content} Your configuration includes ${abandonedCheckoutConfig?.variantIds?.length || 0} product variants and ${abandonedCheckoutConfig?.marketsConfig?.length || 0} market configurations.`
    };
  };

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: coms.backAction, url: "/app/function" }}
      title={coms.pageTitle}
      subtitle={coms.pageSubtitle}
      titleMetadata={functionIdSafe && <Badge>{coms.badge(functionIdSafe)}</Badge>}
    >
      <BlockStack gap="1000">
        <Banner
          title={bannerInfo.title}
          tone={bannerInfo.tone as any}
          action={!isConfigured ? {
            content: "Configure Now",
            url: "/app/setup/abandoned-checkout/configure"
          } : undefined}
        >
          <p>{bannerInfo.content}</p>
        </Banner>

        <Form onSubmit={handleSubmit}>
          <Layout>
            <Layout.Section>
              <Card>
                <Box padding="400">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Discount Type</Text>
                    <Checkbox
                      label="This is a discount code"
                      checked={isDiscountCode}
                      onChange={setIsDiscountCode}
                      helpText="Customers must enter a code at checkout"
                    />

                    <Text as="p" variant="bodyMd">
                      {isDiscountCode
                        ? "Customers will need to enter this code at checkout to receive the discount."
                        : "This discount will be automatically applied to eligible orders."}
                    </Text>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Basic Information</Text>
                    <FormLayout>
                      <TextField
                        label="Discount Title"
                        value={title}
                        onChange={setTitle}
                        placeholder="Abandoned Checkout Recovery Discount"
                        autoComplete="off"
                        helpText="A descriptive name for this discount"
                      />
                    </FormLayout>
                  </BlockStack>
                </Box>

                {isDiscountCode && (
                  <Box padding="400" borderColor="border">
                    <BlockStack gap="400">
                      <Text variant="headingMd" as="h2">Discount Code Settings</Text>
                      <FormLayout>
                        <TextField
                          label="Discount Code"
                          value={discountCode}
                          onChange={setDiscountCode}
                          placeholder="COMEBACK10"
                          autoComplete="off"
                          helpText="The code customers will enter at checkout"
                          connectedRight={
                            <Button onClick={generateRandomCode} disabled={isLoading}>
                              {coms.buttons.generateCode}
                            </Button>
                          }
                        />

                        <FormLayout.Group>
                          <TextField
                            label="Usage Limit"
                            value={usageLimit}
                            onChange={setUsageLimit}
                            type="number"
                            min="0"
                            placeholder="100"
                            autoComplete="off"
                            helpText="Leave blank for unlimited uses"
                          />

                          <div style={{ marginTop: "1.6rem" }}>
                            <Checkbox
                              label="Applies once per customer"
                              checked={appliesOncePerCustomer}
                              onChange={setAppliesOncePerCustomer}
                              helpText="Limit the discount to one use per customer"
                            />
                          </div>
                        </FormLayout.Group>
                      </FormLayout>
                    </BlockStack>
                  </Box>
                )}

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Date and Time Range</Text>
                    <FormLayout>
                      <Text as="p" variant="bodyMd">
                        Select when this discount should be active
                      </Text>

                      <FormLayout>
                        {/* Start Date & Time Section */}
                        <FormLayout.Group condensed>
                          <BlockStack gap="200">
                            <Text as="p" variant="bodyMd" fontWeight="bold">Start date</Text>
                            <InlineStack gap="300" align="start" blockAlign="center">
                              <Popover
                                active={startDatePopoverActive}
                                activator={
                                  <Button
                                    onClick={toggleStartDatePopover}
                                    icon={<Icon source={CalendarIcon} />}
                                  >
                                    {startDate.toLocaleDateString()}
                                  </Button>
                                }
                                onClose={toggleStartDatePopover}
                                preferredAlignment="left"
                              >
                                <Box padding="400">
                                  <DatePicker
                                    month={startDateMonth.month}
                                    year={startDateMonth.year}
                                    onChange={handleStartDateChange}
                                    onMonthChange={handleStartDateMonthChange}
                                    selected={startDate}
                                    disableDatesBefore={new Date()}
                                  />
                                </Box>
                              </Popover>
                            </InlineStack>
                          </BlockStack>
                          <BlockStack gap="200">
                            <Text as="p" variant="bodyMd" fontWeight="bold">Start time (EDT)</Text>
                            <InlineStack gap="100" align="start" blockAlign="center">
                              <Select
                                label="Hour"
                                labelHidden
                                options={getHourOptions()}
                                value={startHour}
                                onChange={(value) => {
                                  setStartHour(value);
                                  validateTimeChange();
                                }}
                              />
                              <Text as="p" variant="bodyMd">:</Text>
                              <Select
                                label="Minute"
                                labelHidden
                                options={getMinuteOptions()}
                                value={startMinute}
                                onChange={(value) => {
                                  setStartMinute(value);
                                  validateTimeChange();
                                }}
                              />
                              <Select
                                label="AM/PM"
                                labelHidden
                                options={[
                                  { label: 'AM', value: 'AM' },
                                  { label: 'PM', value: 'PM' }
                                ]}
                                value={startAmPm}
                                onChange={(value) => {
                                  setStartAmPm(value);
                                  validateTimeChange();
                                }}
                              />
                            </InlineStack>
                          </BlockStack>
                        </FormLayout.Group>

                        {/* Date Error Message */}
                        {dateError && (
                          <Box paddingBlockStart="200">
                            <Banner tone="critical">
                              <Text as="p" variant="bodyMd">{dateError}</Text>
                            </Banner>
                          </Box>
                        )}

                        {/* End Date Checkbox */}
                        <Box paddingBlockStart="200">
                          <Checkbox
                            label="Set end date"
                            checked={showEndDate}
                            onChange={toggleShowEndDate}
                            helpText="Specify when this discount should end"
                          />
                        </Box>

                        {/* End Date & Time Section */}
                        {showEndDate && (
                          <FormLayout.Group condensed>
                            <BlockStack gap="200">
                              <Text as="p" variant="bodyMd" fontWeight="bold">End date</Text>
                              <InlineStack gap="300" align="start" blockAlign="center">
                                <Popover
                                  active={endDatePopoverActive}
                                  activator={
                                    <Button
                                      onClick={toggleEndDatePopover}
                                      icon={<Icon source={CalendarIcon} />}
                                    >
                                      {endDate ? endDate.toLocaleDateString() : 'Select a date'}
                                    </Button>
                                  }
                                  onClose={toggleEndDatePopover}
                                  preferredAlignment="left"
                                >
                                  <Box padding="400">
                                    <DatePicker
                                      month={endDateMonth.month}
                                      year={endDateMonth.year}
                                      onChange={handleEndDateChange}
                                      onMonthChange={handleEndDateMonthChange}
                                      selected={endDate}
                                      disableDatesBefore={startDate}
                                    />
                                  </Box>
                                </Popover>

                                {endDate && (
                                  <Button variant="plain" onClick={clearEndDate}>
                                    Clear
                                  </Button>
                                )}
                              </InlineStack>
                            </BlockStack>
                            <BlockStack gap="200">
                              <Text as="p" variant="bodyMd" fontWeight="bold">End time (EDT)</Text>
                              <InlineStack gap="100" align="start" blockAlign="center">
                                <Select
                                  label="Hour"
                                  labelHidden
                                  options={getHourOptions()}
                                  value={endHour}
                                  onChange={(value) => {
                                    setEndHour(value);
                                    validateTimeChange();
                                  }}
                                />
                                <Text as="p" variant="bodyMd">:</Text>
                                <Select
                                  label="Minute"
                                  labelHidden
                                  options={getMinuteOptions()}
                                  value={endMinute}
                                  onChange={(value) => {
                                    setEndMinute(value);
                                    validateTimeChange();
                                  }}
                                />
                                <Select
                                  label="AM/PM"
                                  labelHidden
                                  options={[
                                    { label: 'AM', value: 'AM' },
                                    { label: 'PM', value: 'PM' }
                                  ]}
                                  value={endAmPm}
                                  onChange={(value) => {
                                    setEndAmPm(value);
                                    validateTimeChange();
                                  }}
                                />
                              </InlineStack>
                            </BlockStack>
                          </FormLayout.Group>
                        )}
                      </FormLayout>
                    </FormLayout>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Compatibility Settings</Text>
                    <FormLayout>
                      <Text as="p" variant="bodyMd">
                        Choose which other discounts can be combined with this discount
                      </Text>

                      <BlockStack gap="300">
                        <Checkbox
                          label="Combines with product discounts"
                          checked={combinesWithProductDiscounts}
                          onChange={setCombinesWithProductDiscounts}
                        />

                        <Checkbox
                          label="Combines with order discounts"
                          checked={combinesWithOrderDiscounts}
                          onChange={setCombinesWithOrderDiscounts}
                        />

                        <Checkbox
                          label="Combines with shipping discounts"
                          checked={combinesWithShippingDiscounts}
                          onChange={setCombinesWithShippingDiscounts}
                        />
                      </BlockStack>
                    </FormLayout>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <Button
                    variant="primary"
                    submit
                    disabled={isLoading || !functionIdSafe || !isConfigured}
                    loading={isLoading}
                  >
                    {isDiscountCode ? 'Create Discount Code' : 'Create Automatic Discount'}
                  </Button>
                </Box>
              </Card>
            </Layout.Section>

            <Layout.Section variant="oneThird">
              <Card>
                <Box padding="400">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Summary</Text>
                    <BlockStack gap="300">
                      <Text as="p" variant="bodyMd">
                        <strong>Discount type:</strong> {isDiscountCode ? "Discount code" : "Automatic discount"}
                      </Text>
                      {title && (
                        <Text as="p" variant="bodyMd">
                          <strong>Title:</strong> {title}
                        </Text>
                      )}
                      <Text as="p" variant="bodyMd">
                        <strong>Target:</strong> Abandoned checkout recovery
                      </Text>
                      {isDiscountCode && discountCode && (
                        <Text as="p" variant="bodyMd">
                          <strong>Code:</strong> {discountCode}
                        </Text>
                      )}
                      <Text as="p" variant="bodyMd">
                        <strong>Starts:</strong> {startDate.toLocaleDateString()} at {startHour}:{startMinute} {startAmPm} EDT
                      </Text>
                      {showEndDate && endDate && (
                        <Text as="p" variant="bodyMd">
                          <strong>Ends:</strong> {endDate.toLocaleDateString()} at {endHour}:{endMinute} {endAmPm} EDT
                        </Text>
                      )}
                      {abandonedCheckoutConfig?.variantIds && abandonedCheckoutConfig.variantIds.length > 0 && (
                        <Text as="p" variant="bodyMd">
                          <strong>Configured variants:</strong> {abandonedCheckoutConfig.variantIds.length}
                        </Text>
                      )}
                    </BlockStack>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Need Help?</Text>
                    <BlockStack gap="300">
                      <Text as="p" variant="bodyMd">
                        If you need to modify this discount after creation, you can do so in your Shopify admin under Discounts.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        Make sure your abandoned checkout configuration is properly set up before creating discounts.
                      </Text>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>
            </Layout.Section>
          </Layout>
        </Form>
      </BlockStack>
    </Page>
  );
}