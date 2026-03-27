import * as fs from 'fs/promises'; // Use fs promises API for cleaner async code
import Handlebars from "handlebars";
import { GID, ShopifyIdParsed } from "./types/Utils";
import { format, isToday, isYesterday, isThisWeek } from "date-fns";

/**
 * Converts a Shopify ID to a string
 * @param shopifyId - The Shopify ID to convert
 * @example
 * const shopifyId = 'gid://shopify/Product/1234567890';
 * const id = renderShopifyId(shopifyId); // Returns { id: '1234567890', type: 'Product' }
 */
export const renderShopifyId = (input: string, objectType?: GID): ShopifyIdParsed => {
  if (!input) throw new Error('Input is required');

  const gidPattern = /^gid:\/\/shopify\/([^/]+)\/(\d+)$/;

  const match = input.match(gidPattern);
  if (match) {
    const [_, typeString, id] = match;

    const typeEntry = Object.entries(GID).find(
      ([, value]) => value === `gid://shopify/${typeString}/`
    );

    if (!typeEntry) throw new Error(`Unknown Shopify GID type: ${typeString}`);

    const type = typeEntry[1] as GID;
    return {
      id,
      gid: input,
      type,
    };
  }

  if (!objectType) throw new Error(`Missing objectType for plain ID input: "${input}". Provide a GID enum value.`);

  return {
    id: input,
    gid: `${objectType}${input}`,
    type: objectType,
  };
};

/**
 * Converts a string to a handle
 * @param input - The string to convert
 * @example
 * const handle = handleize('Hello World!'); // Returns 'hello-world'
 */
export const handleize = (input: string): string => {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Checks if a string contains all strings from any collection
 * @param input - The string to check
 * @param collections - The collections to check against
 * @example
 * const input = 'Hello World!';
 * const collections = [['hello', 'world'], ['foo', 'bar']];
 * const containsAll = containsAllFromAnyCollection(input, collections); // Returns true
 * @returns A boolean indicating if the input contains all strings from any collection
 */
export const containsAllFromAnyCollection = (input: string, collections: string[][]): boolean => {
  const lowerCaseInput = input.toLowerCase();

  for (const array of collections) {
    const allStringsPresent = array.every(str => {
      const regex = new RegExp(str, 'i');
      return regex.test(lowerCaseInput);
    });

    if (allStringsPresent) {
      return true;
    }
  }

  return false;
}

/**
 * Asynchronously compiles a Handlebars template from a file.
 * 
 * @param filePath - The path to the Handlebars template file.
 * @param data - The data to be injected into the template.
 * @returns The compiled HTML string.
 */
export const compileTemplate = async (filePath: string, data: Record<string, any>): Promise<string> => {
  const source = await fs.readFile(filePath, 'utf8');
  const template = Handlebars.compile(source);

  return template(data);
}

/**
 * Trims whitespace from strings in an object or array.
 * @param input - The object or array to trim.
 * @returns The trimmed object or array.
 * @example
 * const input = { name: ' John ', age: 30, hobbies: [' reading ', ' coding '] };
 * const trimmed = trimObject(input); // Returns { name: 'John', age: 30, hobbies: ['reading', 'coding'] }
 */
export const trimObject = <T>(input: T): T => {
  if (typeof input === 'string') {
    return input.trim() as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => trimObject(item)) as T;
  }

  if (input !== null && typeof input === 'object') {
    const result: any = {};
    for (const [key, value] of Object.entries(input)) {
      result[key] = trimObject(value);
    }
    return result as T;
  }

  return input;
}

export const toTitleCase = (str: string): string => {
  return str
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export const formatDate = (date: Date) => {
  const parsedDate = new Date(date);

  let prefix = format(parsedDate, "MMM d, yyyy"); // Default format
  if (isToday(parsedDate)) prefix = "Today";
  else if (isYesterday(parsedDate)) prefix = "Yesterday";
  else if (isThisWeek(parsedDate, { weekStartsOn: 1 })) prefix = format(parsedDate, "EEEE"); // "Monday", "Tuesday", etc.

  return `${prefix}, ${format(parsedDate, "h:mm a")}`;
};