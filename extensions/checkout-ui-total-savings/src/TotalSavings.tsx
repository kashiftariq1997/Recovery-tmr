import { useMemo, useState, useEffect } from "react";
import {
  useApi,
  InlineLayout,
  useTranslate,
  reactExtension,
  useSettings,
  useCartLines,
  useDiscountAllocations,
  Image,
  View,
  BlockLayout,
  Heading,
  useLocalizationCountry,
} from "@shopify/ui-extensions-react/checkout";
import type { Settings, CompareAtPriceResponseData } from "./Types";
import { config } from "./Config";
import { debugLog, safeParseNumber } from "./Utils";

// Register extension at purchase.checkout.block.render target
// This is a block extension that can be positioned by merchants in the checkout editor
reactExtension("purchase.checkout.block.render", () => <TotalSavings />);

function TotalSavings() {
  const translate = useTranslate();
  const { i18n, query } = useApi();
  const extensionSettings = useSettings<Settings>();
  const cartLines = useCartLines();
  const discountAllocations = useDiscountAllocations();
  const { isoCode } = useLocalizationCountry();
  const [compareAtPrices, setCompareAtPrices] = useState<Map<string, number>>(
    new Map(),
  );
  const [originalPrices, setOriginalPrices] = useState<Map<string, number>>(
    new Map(),
  );

  // Merge settings with defaults for development
  const settings: Settings = useMemo(() => {
    return {
      enable_debug_logs:
        extensionSettings.enable_debug_logs ??
        config.defaultSettings.enable_debug_logs,
    };
  }, [extensionSettings]);

  // Fetch compare at prices for all cart lines in a single query
  useEffect(() => {
    const abortController = new AbortController();
    let isCancelled = false;

    const fetchCompareAtPrices = async () => {
      if (!isoCode || cartLines.length === 0) {
        debugLog(
          "TotalSavings",
          "Skipping fetch - no isoCode or empty cart",
          { isoCode, cartLinesCount: cartLines.length },
          settings.enable_debug_logs,
        );
        return;
      }

      if (isCancelled || abortController.signal.aborted) {
        return;
      }

      try {
        // Build array of merchandise IDs
        const merchandiseIds = cartLines.map((line) => line.merchandise.id);

        debugLog(
          "TotalSavings",
          "Fetching compare at prices",
          { merchandiseIds, isoCode },
          settings.enable_debug_logs,
        );

        // Single query for all variants with context
        const response = await query(
          `
          query GetCompareAtPrices($ids: [ID!]!) @inContext(country: ${isoCode}) {
            nodes(ids: $ids) {
              ... on ProductVariant {
                price {
                  amount
                  currencyCode
                }
                compareAtPrice {
                  amount
                  currencyCode
                }
              }
            }
          }
        `,
          { variables: { ids: merchandiseIds } },
        );

        if (isCancelled || abortController.signal.aborted) {
          debugLog(
            "TotalSavings",
            "Request cancelled after query",
            {},
            settings.enable_debug_logs,
          );
          return;
        }

        if (response.errors?.length) {
          debugLog(
            "TotalSavings",
            "Query errors",
            response.errors,
            settings.enable_debug_logs,
          );
          return;
        }

        const data = response.data as CompareAtPriceResponseData;

        if (!data?.nodes) {
          debugLog(
            "TotalSavings",
            "No data returned from query",
            {},
            settings.enable_debug_logs,
          );
          return;
        }

        // Build maps of merchandise ID to compare at price and original price
        const compareAtPriceMap = new Map<string, number>();
        const originalPriceMap = new Map<string, number>();

        data.nodes.forEach((node, index) => {
          if (node) {
            const merchandiseId = merchandiseIds[index];

            // Store original price (the actual product price)
            const originalPrice = safeParseNumber(node.price.amount);
            if (originalPrice > 0) {
              originalPriceMap.set(merchandiseId, originalPrice);
            }

            // Store compare at price if it exists
            if (node.compareAtPrice) {
              const compareAtPrice = safeParseNumber(node.compareAtPrice.amount);
              if (compareAtPrice > 0) {
                compareAtPriceMap.set(merchandiseId, compareAtPrice);
              }
            }

            debugLog(
              "TotalSavings",
              "Prices found",
              {
                merchandiseId,
                originalPrice,
                compareAtPrice: node.compareAtPrice
                  ? safeParseNumber(node.compareAtPrice.amount)
                  : null,
                currency: node.price.currencyCode,
              },
              settings.enable_debug_logs,
            );
          }
        });

        if (!isCancelled && !abortController.signal.aborted) {
          setCompareAtPrices(compareAtPriceMap);
          setOriginalPrices(originalPriceMap);

          debugLog(
            "TotalSavings",
            "Prices fetched",
            {
              compareAtPricesCount: compareAtPriceMap.size,
              originalPricesCount: originalPriceMap.size,
            },
            settings.enable_debug_logs,
          );
        }
      } catch (error) {
        if (!isCancelled && !abortController.signal.aborted) {
          debugLog(
            "TotalSavings",
            "Error fetching compare at prices",
            error,
            settings.enable_debug_logs,
          );
          console.error("[TotalSavings] Error:", error);
        }
      }
    };

    fetchCompareAtPrices();

    return () => {
      isCancelled = true;
      abortController.abort();
      debugLog(
        "TotalSavings",
        "Effect cleanup: cancelled request",
        {},
        settings.enable_debug_logs,
      );
    };
  }, [cartLines, isoCode, query, settings.enable_debug_logs]);

  // Calculate total savings with breakdown
  const totalSavings = useMemo(() => {
    debugLog(
      "TotalSavings",
      "Calculating total savings",
      {
        cartLinesCount: cartLines.length,
        discountAllocationsCount: discountAllocations.length,
        compareAtPricesCount: compareAtPrices.size,
        originalPricesCount: originalPrices.size,
        discountAllocations: discountAllocations.map((d) => ({
          amount: d.discountedAmount.amount,
          currency: d.discountedAmount.currencyCode,
        })),
      },
      settings.enable_debug_logs,
    );

    let totalCompareAtPrice = 0;
    let totalOriginalPrice = 0;
    let totalFinalPrice = 0;
    let currency = "";

    // First, calculate total discounts
    let totalDiscountAmount = 0;
    for (const discount of discountAllocations) {
      totalDiscountAmount += safeParseNumber(discount.discountedAmount.amount);

      if (!currency && discount.discountedAmount.currencyCode) {
        currency = discount.discountedAmount.currencyCode;
      }

      debugLog(
        "TotalSavings",
        "Discount allocation",
        {
          amount: discount.discountedAmount.amount,
          currency: discount.discountedAmount.currencyCode,
        },
        settings.enable_debug_logs,
      );
    }

    // Calculate prices for all cart lines
    for (const line of cartLines) {
      const compareAtPricePerUnit = compareAtPrices.get(line.merchandise.id);
      const originalPricePerUnit = originalPrices.get(line.merchandise.id);

      // Get the final price (after all discounts - from cart)
      const finalAmount = safeParseNumber(line.cost.totalAmount.amount);
      const finalPricePerUnit = finalAmount / line.quantity;

      totalFinalPrice += finalPricePerUnit * line.quantity;

      // Use the original product price from GraphQL if available
      if (originalPricePerUnit && originalPricePerUnit > 0) {
        totalOriginalPrice += originalPricePerUnit * line.quantity;
      } else {
        // Fallback: use final price + cart-level discounts
        totalOriginalPrice += finalPricePerUnit * line.quantity;
      }

      // Build compare-at price total
      if (compareAtPricePerUnit && compareAtPricePerUnit > 0) {
        totalCompareAtPrice += compareAtPricePerUnit * line.quantity;
      } else if (originalPricePerUnit && originalPricePerUnit > 0) {
        // No compare-at price, use original price
        totalCompareAtPrice += originalPricePerUnit * line.quantity;
      } else {
        // No compare-at or original price, use final price
        totalCompareAtPrice += finalPricePerUnit * line.quantity;
      }

      if (!currency) {
        currency = line.cost.totalAmount.currencyCode;
      }

      debugLog(
        "TotalSavings",
        "Line item calculation",
        {
          merchandiseId: line.merchandise.id,
          quantity: line.quantity,
          compareAtPricePerUnit,
          originalPricePerUnit,
          finalPricePerUnit,
          lineCompareAtTotal: compareAtPricePerUnit
            ? compareAtPricePerUnit * line.quantity
            : 0,
          lineOriginalTotal: originalPricePerUnit
            ? originalPricePerUnit * line.quantity
            : 0,
          lineFinalTotal: finalPricePerUnit * line.quantity,
        },
        settings.enable_debug_logs,
      );
    }

    // Add cart-level discounts to original price
    totalOriginalPrice += totalDiscountAmount;

    // Calculate breakdown:
    // - Compare-at savings: Difference between compare-at price and original price
    // - Discount savings: Difference between original price and final price (includes both product-level and cart-level discounts)
    const compareAtSavings = totalCompareAtPrice - totalOriginalPrice;
    const discountSavings = totalOriginalPrice - totalFinalPrice;
    const totalSavingsAmount = totalCompareAtPrice - totalFinalPrice;

    debugLog(
      "TotalSavings",
      "Final savings calculation",
      {
        totalCompareAtPrice,
        totalOriginalPrice,
        totalFinalPrice,
        compareAtSavings,
        discountSavings,
        totalDiscountAmount,
        totalSavingsAmount,
        currency,
      },
      settings.enable_debug_logs,
    );

    // Only return if there are actual savings
    if (totalSavingsAmount > 0 && currency) {
      return {
        amount: totalSavingsAmount,
        currency,
        compareAtSavings,
        discountSavings,
      };
    }

    return null;
  }, [
    cartLines,
    discountAllocations,
    compareAtPrices,
    originalPrices,
    settings.enable_debug_logs,
  ]);

  // Don't render if no savings
  if (!totalSavings) {
    debugLog(
      "TotalSavings",
      "No savings to display, not rendering",
      {},
      settings.enable_debug_logs,
    );
    return null;
  }

  // Format the savings amounts
  const formattedTotalSavings = i18n.formatCurrency(totalSavings.amount, {
    currency: totalSavings.currency,
    currencyDisplay: config.CURRENCY_DISPLAY,
    currencySign: config.CURRENCY_SIGN,
  });

  const formattedProductsDiscount = i18n.formatCurrency(
    totalSavings.compareAtSavings,
    {
      currency: totalSavings.currency,
      currencyDisplay: config.CURRENCY_DISPLAY,
      currencySign: config.CURRENCY_SIGN,
    },
  );

  debugLog(
    "TotalSavings",
    "Rendering total savings",
    {
      amount: totalSavings.amount,
      compareAtSavings: totalSavings.compareAtSavings,
      discountSavings: totalSavings.discountSavings,
      currency: totalSavings.currency,
      formattedTotal: formattedTotalSavings,
      formattedProducts: formattedProductsDiscount,
    },
    settings.enable_debug_logs,
  );

  return (
    <BlockLayout rows={["auto", "auto"]} spacing="loose">
      {/* First line: Product savings (compare-at to original price) */}
      {totalSavings.compareAtSavings > 0 && (
        <InlineLayout
          columns={["auto", "fill"]}
          spacing={"extraTight"}
          blockAlignment={"center"}
        >
          <View maxInlineSize={18} maxBlockSize={18}>
            <Image
              source="https://cdn.shopify.com/s/files/1/0773/6577/2506/files/discount_f93f2d3b-1614-47bb-9cc2-0d52f2bf60cc.png"
              accessibilityDescription="Coupon icon"
            />
          </View>
          <Heading>
            {translate("productSavings").toUpperCase()} {formattedProductsDiscount}
          </Heading>
        </InlineLayout>
      )}

      {/* Second line: Total savings (all savings combined) */}
      <InlineLayout
        columns={["auto", "fill"]}
        spacing={"extraTight"}
        blockAlignment={"center"}
      >
        <View maxInlineSize={20} maxBlockSize={20}>
          <Image
            source="https://cdn.shopify.com/s/files/1/0773/6577/2506/files/discount.png"
            accessibilityDescription="Discount icon"
          />
        </View>
        <Heading level={2} >
          {translate("totalSavings").toUpperCase()} {formattedTotalSavings}
        </Heading>
      </InlineLayout>
    </BlockLayout>
  );
}