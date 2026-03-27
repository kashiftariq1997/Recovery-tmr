import { json, type ActionFunctionArgs } from "@remix-run/node";
import { unauthenticated } from "../shopify.server";

// FIXME Endpoint not actually used.

export const action = async ({ request }: ActionFunctionArgs) => {
  switch (request.method) {
    case "POST": {
      const receivedHandle = request.headers.get("X-Shopify-Shop-Domain");
      if (receivedHandle) {
        try {
          const { session, admin } = await unauthenticated.admin(receivedHandle);
          const requestUrl = new URL(request.url);
          if (admin) console.log("Admin is logged in");
        } catch (error) {
          console.error("Error while trying to authenticate the request", error);
        }
      }

      return json(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type, X-Shopify-Shop-Domain",
        },
      });
    }
    default: {
      return json(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type, X-Shopify-Shop-Domain",
        },
      });
    }
  }
};

export const loader = async ({ request }: ActionFunctionArgs) => {
  return json(null, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Headers": "Content-Type, X-Shopify-Shop-Domain",
    },
  });
}