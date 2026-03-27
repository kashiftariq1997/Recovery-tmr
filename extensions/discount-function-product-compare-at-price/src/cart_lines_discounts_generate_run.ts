import type {
  RunInput,
  CartLinesDiscountsGenerateRunResult,
  ProductDiscountCandidate,
  ProductDiscountCandidateTarget
} from "../generated/api";
import {
  ProductDiscountSelectionStrategy
} from "../generated/api";

/**
 * Constants for the discount calculation
 */
const COMPARE_AT_DISCOUNT_PERCENTAGE = 40; // 40% discount off compare-at price
const COMPARE_AT_PRICE_ATTRIBUTE = "__COMPARE_AT_PRICE";

/**
 * Base configuration type for the discount function
 */
interface Configuration {
  discountPercentage?: number;
}

/**
 * Empty discount result object to return when no discounts apply
 */
const EMPTY_DISCOUNT: CartLinesDiscountsGenerateRunResult = {
  operations: [],
};

/**
 * Runs the function to calculate discounts based on compare at prices
 * @param input - The cart input with lines and their prices
 * @returns CartLinesDiscountsGenerateRunResult with calculated discounts
 */
export function cartLinesDiscountsGenerateRun(input: RunInput): CartLinesDiscountsGenerateRunResult {
  console.log(`\n==== COMPARE AT PRICE DISCOUNT FUNCTION ====`);

  // Parse configuration from metafield if available
  const configuration: Configuration = JSON.parse(
    input?.discount?.metafield?.value ?? "{}"
  );

  // Use configuration value or fall back to default constant
  const compareAtDiscountPercentage = configuration.discountPercentage || COMPARE_AT_DISCOUNT_PERCENTAGE;
  const discountMultiplier = (100 - compareAtDiscountPercentage) / 100;

  const discountCandidates: ProductDiscountCandidate[] = [];
  let successCount = 0;

  // Format table headers
  console.log(`\n📊 PROCESSING ${input.cart.lines.length} CART LINES`);
  console.log(`+------+--------------------+------------+-------------+-----------------+-----------------+----------+`);
  console.log(`| LINE | VARIANT ID         | REG PRICE  | COMP PRICE  | TARGET PRICE    | DISCOUNT        | APPLIED  |`);
  console.log(`+------+--------------------+------------+-------------+-----------------+-----------------+----------+`);

  for (let i = 0; i < input.cart.lines.length; i++) {
    try {
      const cartLine = input.cart.lines[i];
      const lineNum = `${i + 1}`.padEnd(4);

      /**
       * Validate the cart line has valid merchandise of type ProductVariant
       */
      if (!cartLine.merchandise || cartLine.merchandise.__typename !== "ProductVariant") {
        console.log(`| ${lineNum} | INVALID ITEM      | --         | --          | --              | --              | ❌        |`);
        continue;
      }

      /**
       * Extract variant ID for display and reference
       */
      const variantId = cartLine.merchandise.id.substring(cartLine.merchandise.id.lastIndexOf('/') + 1).padEnd(18);

      /**
       * Check if the product has any tags that exclude it from discounts
       * Products with these tags should not receive any discount
       */
      const hasExcludedTag = cartLine.merchandise.product?.hasTags?.some(
        tagObject => (
          (tagObject.tag === "shipping-protection-plus" || tagObject.tag === "tmr-app-discount-exempt")
          && tagObject.hasTag
        )
      );

      if (hasExcludedTag) {
        console.log(`| ${lineNum} | ${variantId} | EXCLUDED   | --          | --              | --              | ❌        |`);
        continue;
      }

      /**
       * Validate the cart line has proper cost information
       */
      if (!cartLine.cost?.amountPerQuantity?.amount) {
        console.log(`| ${lineNum} | ${variantId} | NO PRICE   | --          | --              | --              | ❌        |`);
        continue;
      }

      /**
       * Get the regular price and format for display
       */
      const regularPrice = Number(cartLine.cost.amountPerQuantity.amount);
      const regPriceStr = regularPrice.toFixed(2).padStart(10);

      let discountPercentage: number = 0;
      let finalPrice: number = regularPrice;
      let compareAtPrice: number = 0;
      let discountedCompareAtPrice: number = 0;
      let status = '❌';

      /**
       * Check if there's a valid COMPARE_AT_PRICE attribute with a sensible value
       * (must be a number and higher than the regular price)
       */
      if (cartLine.attribute &&
        cartLine.attribute.key === COMPARE_AT_PRICE_ATTRIBUTE &&
        cartLine.attribute.value &&
        !isNaN(Number(cartLine.attribute.value)) &&
        Number(cartLine.attribute.value) > regularPrice) {

        /**
         * Parse the compare at price and calculate the discounted value
         */
        compareAtPrice = Number(cartLine.attribute.value);
        const compPriceStr = compareAtPrice.toFixed(2).padStart(11);

        /**
         * Calculate what the price would be after applying the configured discount 
         * percentage on the compare-at price
         */
        discountedCompareAtPrice = compareAtPrice * discountMultiplier;
        const targetPriceStr = discountedCompareAtPrice.toFixed(2).padStart(15);

        /**
         * Calculate the difference between regular price and discounted compare-at price
         * Only apply a discount if the regular price is higher than the discounted compare-at price
         */
        const difference = regularPrice - discountedCompareAtPrice;

        if (difference > 0) {
          /**
           * Calculate what percentage discount on the regular price would give 
           * the same final price as 40% off the compare-at price
           */
          discountPercentage = (difference / regularPrice) * 100;
          const discountPercentStr = discountPercentage.toFixed(2);

          /**
           * If the calculated discount percentage exceeds our maximum allowed discount,
           * don't apply any discount
           */
          if (discountPercentage > compareAtDiscountPercentage) {
            console.log(`| ${lineNum} | ${variantId} | ${regPriceStr} | ${compPriceStr} | ${targetPriceStr} | > ${compareAtDiscountPercentage}% (${discountPercentStr.padStart(5)}%) | ❌        |`);
            continue; // Skip this line item
          }

          status = '✅';
          finalPrice = discountedCompareAtPrice;
        } else {
          console.log(`| ${lineNum} | ${variantId} | ${regPriceStr} | ${compPriceStr} | ${targetPriceStr} | NO DISCOUNT NEEDED | ❌        |`);
          continue; // Skip this line item
        }
      } else {
        /**
         * If no valid compare-at price attribute exists, apply the maximum allowed discount
         * directly to the regular price
         */
        discountPercentage = compareAtDiscountPercentage;
        compareAtPrice = 0;
        discountedCompareAtPrice = regularPrice * discountMultiplier;
        finalPrice = discountedCompareAtPrice;
        status = '✅';
      }

      /**
       * Safety check: ensure the discount percentage is within valid range (0-100)
       */
      discountPercentage = Math.min(Math.max(discountPercentage, 0), 100);

      /**
       * Format values for display in the log table
       */
      const compPriceStr = compareAtPrice > 0 ? compareAtPrice.toFixed(2).padStart(11) : '--'.padStart(11);
      const targetPriceStr = discountedCompareAtPrice.toFixed(2).padStart(15);
      const discountPercentStr = `${discountPercentage.toFixed(2)}%`.padStart(15);

      /**
       * Create a target for this line item
       */
      const target: ProductDiscountCandidateTarget = {
        cartLine: {
          id: cartLine.id
        }
      };

      /**
       * Add a discount candidate for this line with percentage value
       * Using parseFloat to ensure we get a clean number with 2 decimal places
       */
      const finalDiscountValue = parseFloat(discountPercentage.toFixed(2));
      discountCandidates.push({
        message: `${finalDiscountValue}% off compare-at price`,
        targets: [target],
        value: {
          percentage: {
            value: finalDiscountValue
          }
        }
      });
      successCount++;

      /**
       * Log the successful discount application
       */
      console.log(`| ${lineNum} | ${variantId} | ${regPriceStr} | ${compPriceStr} | ${targetPriceStr} | ${discountPercentStr} | ${status}        |`);
    } catch (error) {
      /**
       * Handle unexpected errors and log them for debugging
       */
      const lineNum = `${i + 1}`.padEnd(4);
      const merchandise = input.cart.lines[i]?.merchandise;
      const variantId =
        merchandise && merchandise.__typename === "ProductVariant" && merchandise.id
          ? merchandise.id.substring(merchandise.id.lastIndexOf('/') + 1).padEnd(18)
          : "UNKNOWN".padEnd(18);

      console.log(`| ${lineNum} | ${variantId} | ERROR      | --          | --              | --              | ❌        |`);
      console.error(`Error processing cart line ${i + 1}:`, error);
    }
  }

  console.log(`+------+--------------------+------------+-------------+-----------------+-----------------+----------+`);

  /**
   * Log the summary statistics of the discount application
   */
  const percentApplied = input.cart.lines.length > 0 ? Math.round((successCount / input.cart.lines.length) * 100) : 0;
  console.log(`📊 SUMMARY: ${successCount}/${input.cart.lines.length} DISCOUNTS APPLIED (${percentApplied}%)`);

  /**
   * If no discounts were applied, return the empty discount result
   * Otherwise, return the discounts that were applied
   */
  if (discountCandidates.length === 0) {
    return EMPTY_DISCOUNT;
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: discountCandidates,
          selectionStrategy: ProductDiscountSelectionStrategy.All
        }
      }
    ]
  };
}