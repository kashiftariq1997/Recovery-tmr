import type { LoaderFunctionArgs } from "@remix-run/node";
import { useActionData, useLoaderData, useNavigation, useSubmit } from "@remix-run/react";
import { Badge, Banner, BlockStack, Box, Button, Card, Checkbox, DatePicker, Form, FormLayout, Icon, InlineStack, Layout, Page, Popover, Select, Text, TextField } from "@shopify/polaris";
import { CalendarIcon } from "@shopify/polaris-icons";
import { useCallback, useState } from "react";
import { CREATE_AUTOMATIC_APP_DISCOUNT, CREATE_DISCOUNT_CODE_APP, GET_SHOPIFY_FUNCTION } from "../graphql/admin";
import { useActionToast } from "../hooks/useActionToast";
import { useLoaderToast } from "../hooks/useLoaderToast";
import { authenticate } from "../shopify.server";
import type { CreateAutomaticAppDiscountMutation, CreateAutomaticAppDiscountMutationVariables, CreateDiscountCodeAppMutation, CreateDiscountCodeAppMutationVariables, GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables } from "../types/codegen/admin/admin.generated";
import { DiscountClass } from "../types/codegen/admin/admin.types";
import { GraphQL } from "../utils.server";
import type { ActionProcessor } from "../utils/remix-extension.server";
import { createAction, createErrorResponse, createSuccessResponse } from "../utils/remix-extension.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);

  if (!params.id) {
    return {
      shopifyFunction: null,
      error: "Function ID is required"
    };
  }

  try {
    const shopifyFunctionResponse = await GraphQL.execute<GetShopifyFunctionQuery, GetShopifyFunctionQueryVariables>(admin, GET_SHOPIFY_FUNCTION, {
      variables: {
        id: String(params.id)
      }
    });

    return {
      shopifyFunction: shopifyFunctionResponse?.shopifyFunction
    };
  } catch (error) {
    console.error("Failed to load function data:", error);
    return {
      shopifyFunction: null,
      error: error instanceof Error ? error.message : "Unknown error occurred"
    };
  }
};

const handlers: ActionProcessor = {
  create_discount: async ({ admin, input }) => {
    const appName = `TMR App ${process.env.NODE_ENV != "production" ? "(Development)" : "(Production)"}`;

    try {
      const discountMetafieldConfig = {
        targetPrice: input.targetPrice ? parseFloat(input.targetPrice) : 100,
        titleKeyword: input.titleKeyword || "",
        minimumQuantity: input.minimumQuantity ? parseInt(input.minimumQuantity) : 3
      };

      const startsAt = input.startsAt || new Date().toISOString();
      const endsAt = input.endsAt || undefined;

      const combinesWith = {
        orderDiscounts: input.combinesWithOrderDiscounts === "true",
        productDiscounts: input.combinesWithProductDiscounts === "true",
        shippingDiscounts: input.combinesWithShippingDiscounts === "true"
      };

      const metafields = [
        {
          namespace: "tmr_app",
          key: "function-configuration",
          type: "json",
          value: JSON.stringify(discountMetafieldConfig)
        },
        {
          namespace: "tmr_app",
          key: "additional_information",
          type: "single_line_text_field",
          value: `Created at ${new Date().toISOString()}`
        }
      ];

      if (input.isDiscountCode === "true") {
        const discountCodeCreateResponse = await GraphQL.execute<CreateDiscountCodeAppMutation, CreateDiscountCodeAppMutationVariables>(admin, CREATE_DISCOUNT_CODE_APP, {
          variables: {
            codeAppDiscount: {
              title: input.title || `${appName} - Three for Price Discount Code`,
              functionId: String(input.functionId),
              combinesWith,
              startsAt,
              endsAt,
              usageLimit: input.usageLimit ? parseInt(input.usageLimit) : null,
              code: input.code || `TMR${Math.floor(Math.random() * 10000)}`,
              appliesOncePerCustomer: input.appliesOncePerCustomer === "true",
              metafields,
              discountClasses: [DiscountClass.Product]
            }
          }
        });

        const userErrors = discountCodeCreateResponse?.discountCodeAppCreate?.userErrors;
        if (userErrors && userErrors.length > 0) {
          return createErrorResponse(`Failed to create discount code: ${userErrors[0].message}`);
        }

        return createSuccessResponse(
          discountCodeCreateResponse?.discountCodeAppCreate?.codeAppDiscount,
          "Discount code created successfully"
        );
      } else {
        const discountCreateResponse = await GraphQL.execute<CreateAutomaticAppDiscountMutation, CreateAutomaticAppDiscountMutationVariables>(admin, CREATE_AUTOMATIC_APP_DISCOUNT, {
          variables: {
            discount: {
              title: input.title || `${appName} - Three for Price Automatic Discount`,
              functionId: String(input.functionId),
              combinesWith,
              startsAt,
              endsAt,
              metafields,
              discountClasses: [DiscountClass.Product]
            }
          }
        });

        const userErrors = discountCreateResponse?.discountAutomaticAppCreate?.userErrors;
        if (userErrors && userErrors.length > 0) {
          return createErrorResponse(`Failed to create automatic discount: ${userErrors[0].message}`);
        }

        return createSuccessResponse(
          discountCreateResponse?.discountAutomaticAppCreate?.automaticAppDiscount,
          "Automatic discount created successfully"
        );
      }
    } catch (error) {
      console.error("Create discount error:", error);
      return createErrorResponse(error instanceof Error ? error.message : "An unexpected error occurred");
    }
  }
};

export const action = createAction(handlers, {
  source: "three-for-price-discount"
});

export default function ThreeForPriceDiscountDetail() {
  const nav = useNavigation();
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  const [isDiscountCode, setIsDiscountCode] = useState(false);
  const [title, setTitle] = useState("");
  const [targetPrice, setTargetPrice] = useState("100");
  const [titleKeyword, setTitleKeyword] = useState("");
  const [minimumQuantity, setMinimumQuantity] = useState("3");
  const [discountCode, setDiscountCode] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [appliesOncePerCustomer, setAppliesOncePerCustomer] = useState(false);

  const [startDate, setStartDate] = useState<Date>(new Date());
  const [endDate, setEndDate] = useState<Date | undefined>(undefined);
  const [startDateMonth, setStartDateMonth] = useState({ month: new Date().getMonth(), year: new Date().getFullYear() });
  const [endDateMonth, setEndDateMonth] = useState({ month: new Date().getMonth(), year: new Date().getFullYear() });
  const [dateError, setDateError] = useState<string | null>(null);

  const [showEndDate, setShowEndDate] = useState(false);
  const [startHour, setStartHour] = useState("09");
  const [startMinute, setStartMinute] = useState("00");
  const [startAmPm, setStartAmPm] = useState("AM");
  const [endHour, setEndHour] = useState("05");
  const [endMinute, setEndMinute] = useState("00");
  const [endAmPm, setEndAmPm] = useState("PM");

  const [startDatePopoverActive, setStartDatePopoverActive] = useState(false);
  const [endDatePopoverActive, setEndDatePopoverActive] = useState(false);

  const [combinesWithProductDiscounts, setCombinesWithProductDiscounts] = useState(false);
  const [combinesWithOrderDiscounts, setCombinesWithOrderDiscounts] = useState(false);
  const [combinesWithShippingDiscounts, setCombinesWithShippingDiscounts] = useState(false);

  const { shopifyFunction } = loaderData;
  const error = "error" in loaderData ? loaderData.error : undefined;

  const isSubmitting = ["loading", "submitting"].includes(nav.state) && nav.formMethod === "POST";
  const isLoading = ["loading"].includes(nav.state) || isSubmitting;

  const isDataLoaded = !!shopifyFunction;
  const functionId = shopifyFunction?.id || "";

  const handleStartDateMonthChange = useCallback(
    (month: number, year: number) => setStartDateMonth({ month, year }),
    []
  );

  const handleEndDateMonthChange = useCallback(
    (month: number, year: number) => setEndDateMonth({ month, year }),
    []
  );

  const combineDateAndTime = useCallback((date: Date, hour: string, minute: string, amPm: string): Date => {
    const result = new Date(date);
    let hourNum = parseInt(hour);

    if (amPm === "PM" && hourNum < 12) {
      hourNum += 12;
    } else if (amPm === "AM" && hourNum === 12) {
      hourNum = 0;
    }

    result.setHours(hourNum, parseInt(minute), 0, 0);
    return result;
  }, []);

  const validateDateRange = useCallback((start: Date, end: Date | undefined): boolean => {
    if (!end) return true;

    const fullStartDate = combineDateAndTime(start, startHour, startMinute, startAmPm);
    const fullEndDate = combineDateAndTime(end, endHour, endMinute, endAmPm);

    return fullEndDate > fullStartDate;
  }, [startHour, startMinute, startAmPm, endHour, endMinute, endAmPm, combineDateAndTime]);

  const handleStartDateChange = useCallback(
    (date: Date | { start: Date; end: Date }) => {
      let newStartDate: Date;

      if (date instanceof Date) {
        newStartDate = date;
      } else {
        newStartDate = date.start;
      }

      setStartDate(newStartDate);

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
        if (!validateDateRange(startDate, newEndDate)) {
          setDateError("End date must be after start date");
        } else {
          setDateError(null);
        }
      } else {
        newEndDate = date.start;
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

  const toggleShowEndDate = useCallback(() => {
    const nextShowEndDate = !showEndDate;
    setShowEndDate(nextShowEndDate);

    if (nextShowEndDate && !endDate) {
      const tomorrow = new Date(startDate);
      tomorrow.setDate(tomorrow.getDate() + 1);
      setEndDate(tomorrow);
      setDateError(null);
    }

    if (!nextShowEndDate) {
      setDateError(null);
    }
  }, [showEndDate, endDate, startDate]);

  const clearEndDate = useCallback(() => {
    setEndDate(undefined);
    setShowEndDate(false);
    setDateError(null);
  }, []);

  const toggleStartDatePopover = useCallback(() => {
    setStartDatePopoverActive(prev => !prev);
  }, []);

  const toggleEndDatePopover = useCallback(() => {
    setEndDatePopoverActive(prev => !prev);
  }, []);

  const validateTimeChange = useCallback(() => {
    if (showEndDate && endDate) {
      if (!validateDateRange(startDate, endDate)) {
        setDateError("End date and time must be after start date and time");
      } else {
        setDateError(null);
      }
    }
  }, [showEndDate, endDate, startDate, validateDateRange]);

  const getHourOptions = useCallback(() => {
    return Array(12).fill(0).map((_, i) => {
      const hour = i === 0 ? 12 : i;
      return { label: hour.toString().padStart(2, "0"), value: hour.toString().padStart(2, "0") };
    });
  }, []);

  const getMinuteOptions = useCallback(() => {
    return [0, 15, 30, 45].map(minute => ({
      label: minute.toString().padStart(2, "0"),
      value: minute.toString().padStart(2, "0")
    }));
  }, []);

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
        title: "Create a Three for Price Discount",
        content: "Configure your discount settings below. This discount will automatically apply a fixed price (default 100 EUR) to products when customers purchase 3 or more items with matching titles."
      }
    },
    errors: {
      generic: "An error occurred. Please try again.",
      loading: "Failed to load function data. Please refresh the page."
    }
  };

  const handleSubmit = useCallback(() => {
    if (!isDataLoaded || !functionId) {
      console.warn("Cannot create: missing function ID");
      return;
    }

    if (showEndDate && endDate) {
      const isValid = validateDateRange(startDate, endDate);
      if (!isValid) {
        setDateError("End date must be after start date");
        return;
      }
    }

    const fullStartDate = combineDateAndTime(startDate, startHour, startMinute, startAmPm);
    const fullEndDate = endDate && showEndDate ? combineDateAndTime(endDate, endHour, endMinute, endAmPm) : undefined;

    submit({
      action: "create_discount",
      functionId,
      title,
      isDiscountCode: isDiscountCode.toString(),
      targetPrice,
      titleKeyword,
      minimumQuantity,
      code: discountCode || `TMR${Math.floor(Math.random() * 10000)}`,
      usageLimit,
      appliesOncePerCustomer: appliesOncePerCustomer.toString(),
      startsAt: fullStartDate.toISOString(),
      endsAt: fullEndDate ? fullEndDate.toISOString() : null,
      combinesWithProductDiscounts: combinesWithProductDiscounts.toString(),
      combinesWithOrderDiscounts: combinesWithOrderDiscounts.toString(),
      combinesWithShippingDiscounts: combinesWithShippingDiscounts.toString()
    }, { replace: true, method: "POST", encType: "application/json" });
  }, [
    isDataLoaded, functionId, submit, title, isDiscountCode, targetPrice, titleKeyword, minimumQuantity,
    discountCode, usageLimit, appliesOncePerCustomer, startDate, endDate,
    combinesWithProductDiscounts, combinesWithOrderDiscounts, combinesWithShippingDiscounts,
    startHour, startMinute, startAmPm, endHour, endMinute, endAmPm, showEndDate,
    combineDateAndTime, validateDateRange
  ]);

  const generateRandomCode = useCallback(() => {
    const prefix = "TMR";
    const randomNum = Math.floor(Math.random() * 10000);
    setDiscountCode(`${prefix}${randomNum}`);
  }, []);

  const getBannerInfo = (): { tone: "critical" | "info"; title: string; content: string } => {
    if (!isDataLoaded) {
      return {
        tone: "critical" as const,
        title: coms.bannerMessages.noData.title,
        content: coms.bannerMessages.noData.content
      };
    }

    return {
      tone: "info" as const,
      title: coms.bannerMessages.createDiscount.title,
      content: coms.bannerMessages.createDiscount.content
    };
  };

  useActionToast(actionData);
  useLoaderToast(
    { error },
    "error",
    {
      errorMessage: error || coms.errors.loading
    }
  );

  const bannerInfo = getBannerInfo();

  return (
    <Page
      backAction={{ content: coms.backAction, url: "/app/function" }}
      title={coms.pageTitle}
      subtitle={coms.pageSubtitle}
      titleMetadata={functionId && <Badge>{coms.badge(functionId)}</Badge>}
    >
      <BlockStack gap="1000">
        <Banner title={bannerInfo.title} tone={bannerInfo.tone}>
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
                        placeholder="3 for 100 EUR - Baby Heart Box"
                        autoComplete="off"
                        helpText="A descriptive name for this discount"
                      />
                    </FormLayout>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">Discount Configuration</Text>
                    <FormLayout>
                      <FormLayout.Group>
                        <TextField
                          label="Target Price per Item"
                          value={targetPrice}
                          onChange={setTargetPrice}
                          type="number"
                          min="1"
                          suffix="EUR"
                          placeholder="100"
                          autoComplete="off"
                          helpText="Each item in a set of 3 will be discounted to this price"
                        />

                        <TextField
                          label="Minimum Quantity"
                          value={minimumQuantity}
                          onChange={setMinimumQuantity}
                          type="number"
                          min="2"
                          placeholder="3"
                          autoComplete="off"
                          helpText="Number of items required for discount"
                        />
                      </FormLayout.Group>

                      <TextField
                        label="Title Keyword"
                        value={titleKeyword}
                        onChange={setTitleKeyword}
                        placeholder="Baby Heart"
                        autoComplete="off"
                        helpText="Products with titles containing this keyword will be grouped together (e.g., 'Baby Heart' matches 'Baby Heart Box - Red Roses')"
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
                          placeholder="SUMMER25"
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

                        {dateError && (
                          <Box paddingBlockStart="200">
                            <Banner tone="critical">
                              <Text as="p" variant="bodyMd">{dateError}</Text>
                            </Banner>
                          </Box>
                        )}

                        <Box paddingBlockStart="200">
                          <Checkbox
                            label="Set end date"
                            checked={showEndDate}
                            onChange={toggleShowEndDate}
                            helpText="Specify when this discount should end"
                          />
                        </Box>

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
                    disabled={isLoading || !functionId || !!dateError}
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
                        <strong>Target price:</strong> {targetPrice} EUR per item
                      </Text>
                      <Text as="p" variant="bodyMd">
                        <strong>Minimum quantity:</strong> {minimumQuantity} items
                      </Text>
                      {titleKeyword && (
                        <Text as="p" variant="bodyMd">
                          <strong>Title keyword:</strong> {titleKeyword}
                        </Text>
                      )}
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
                    </BlockStack>
                  </BlockStack>
                </Box>

                <Box padding="400" borderColor="border">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">How It Works</Text>
                    <BlockStack gap="300">
                      <Text as="p" variant="bodyMd">
                        When customers add {minimumQuantity} or more products with titles containing "{titleKeyword || "[keyword]"}" to their cart, each item will be discounted to {targetPrice} EUR.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        Products are grouped by the title keyword, and the discount applies to complete sets of {minimumQuantity}.
                      </Text>
                      <Text as="p" variant="bodyMd">
                        Example: 4 matching items = 3 discounted + 1 at regular price
                      </Text>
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
