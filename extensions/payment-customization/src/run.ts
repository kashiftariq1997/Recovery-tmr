import type { FunctionRunResult, RunInput } from "../generated/api";
import type { PaymentCustomizationConfigMetafieldValue } from "./Types";

const createFunctionRunResult = (): FunctionRunResult => ({ operations: [] });
const NO_CHANGES = createFunctionRunResult();

function getTestResults(obj: any, path: string, regexStr: string): boolean[] {
  const regex = new RegExp(regexStr, "i");

  const retrieveValues = (obj: any, pathParts: string[]): any[] => {
    const [currentPart, ...remainingParts] = pathParts;

    if (currentPart === "*") {
      if (Array.isArray(obj))
        return obj.flatMap((item) => retrieveValues(item, remainingParts));
      else throw new Error("Wildcard '*' used on non-array type");
    } else if (obj && currentPart in obj) {
      if (remainingParts.length === 0) return [obj[currentPart]];
      return retrieveValues(obj[currentPart], remainingParts);
    } else return [];
  };

  const pathParts = path.split(".");
  const values = retrieveValues(obj, pathParts);

  return values.map((value) => {
    if (typeof value === "boolean") return value === true;
    if (typeof value === "string") return regex.test(value);
    return false;
  });
}

function isDraftModeActive(
  configuration: PaymentCustomizationConfigMetafieldValue,
  input: RunInput,
): boolean {
  if (configuration.status !== "draft") return false;

  if (!configuration.draftCustomer) return false;

  const customer = input.cart?.buyerIdentity?.customer;
  if (!customer) return false;

  const firstNameMatch =
    customer.firstName?.toLowerCase() ===
    configuration.draftCustomer.firstName.toLowerCase();
  const lastNameMatch =
    customer.lastName?.toLowerCase() ===
    configuration.draftCustomer.lastName.toLowerCase();

  return firstNameMatch && lastNameMatch;
}

function getPaymentMethodsToHide(
  configuration: PaymentCustomizationConfigMetafieldValue,
  paymentMethods: RunInput["paymentMethods"],
  input: RunInput,
): string[] {
  const regexesToHide: string[] = [];

  if (configuration.preset === "hide-paypal-us") {
    const countryCode = input.localization?.country?.isoCode?.toLowerCase();
    if (countryCode === "us") {
      regexesToHide.push("paypal");
    }
  } else if (configuration.preset === "disable-credit-card") {
    regexesToHide.push(
      "credit",
      "card",
      "^shopify payments$",
      "^stripe shared token$",
    );
  } else if (configuration.preset === "disable-shop-pay-keep-installments") {
    regexesToHide.push("^shop pay$");
  }

  return regexesToHide;
}

export function run(input: RunInput): FunctionRunResult {
  const CHANGES = createFunctionRunResult();
  const configuration: PaymentCustomizationConfigMetafieldValue = JSON.parse(
    input?.paymentCustomization?.metafield?.value ?? "{}",
  );

  const isDraft = isDraftModeActive(configuration, input);

  if (configuration.status === "draft" && !isDraft) {
    return NO_CHANGES;
  }

  let regexesToTest: string[] = [];

  if (configuration.preset) {
    const methodsToHide = getPaymentMethodsToHide(
      configuration,
      input.paymentMethods,
      input,
    );
    regexesToTest = methodsToHide;
  } else if (configuration.rules && configuration.rules.length > 0) {
    for (let i = 0; i < configuration.rules.length; i++) {
      const rule = configuration.rules[i];
      let ruleIsValid = true;

      for (let j = 0; j < rule.tests.length; j++) {
        const ruleTest = rule.tests[j];
        const evaluatedTest = getTestResults(
          input,
          ruleTest.path,
          ruleTest.regex,
        );
        if (evaluatedTest.some((testResult) => testResult === true)) {
          ruleIsValid = false;
          break;
        }
      }

      if (ruleIsValid) continue;
      regexesToTest.push(rule.regex);
    }
  }

  if (regexesToTest.length === 0) return NO_CHANGES;

  const operations = input.paymentMethods
    .map((paymentMethod) => {
      const paymentMethodIsInvalid = regexesToTest.some((regex) =>
        new RegExp(regex, "i").test(paymentMethod.name),
      );
      if (!paymentMethodIsInvalid) return null;

      return {
        hide: {
          paymentMethodId: paymentMethod.id,
        },
      };
    })
    .filter((operation) => operation != null);

  CHANGES.operations.push(...operations);
  return CHANGES;
}
