import fs from "fs";
import {
  // TODO Change back when shopify updates their packages
  LATEST_API_VERSION,
  ApiVersion
} from "@shopify/shopify-api";
import { shopifyApiProject, ApiType } from "@shopify/api-codegen-preset";
import type { IGraphQLConfig } from "graphql-config";

function getConfig() {
  const config: IGraphQLConfig = {
    projects: {
      adminApi: shopifyApiProject({
        apiType: ApiType.Admin,
        apiVersion: ApiVersion.July25,
        documents: ["./app/graphql/admin/**/*.ts"],
        outputDir: "./app/types/codegen/admin",
      }),
      storefrontApi: shopifyApiProject({
        apiType: ApiType.Storefront,
        apiVersion: ApiVersion.July25,
        documents: ["./app/graphql/storefront/**/*.ts"],
        outputDir: "./app/types/codegen/storefront",
      }),
    },
  };

  let extensions: string[] = [];
  try {
    extensions = fs.readdirSync("./extensions");
  } catch {
    // ignore if no extensions
  }

  for (const entry of extensions) {
    const extensionPath = `./extensions/${entry}`;
    const schema = `${extensionPath}/schema.graphql`;
    if (!fs.existsSync(schema)) continue;
    config.projects[entry] = {
      schema,
      documents: [`${extensionPath}/**/*.graphql`],
    };
  }

  return config;
}

module.exports = getConfig();
