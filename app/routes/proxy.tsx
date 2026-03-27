import type { LoaderFunctionArgs, ActionFunctionArgs, redirect } from "@remix-run/node";
import { authenticate, unauthenticated } from "../shopify.server";
import db from "../db.server";
import { trackCustomCampaignEvent, trackProductViewed } from "~/utils/klaviyo-events.server";

interface ProxyParams {
  logged_in_customer_id: string;
  path_prefix: string;
  product_id: string;
  shop: string;
  signature: string;
  timestamp: string;
  [key: string]: string;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    const { admin, liquid, session, storefront } = await authenticate.public.appProxy(request);

    const requestUrl = new URL(request.url);
    const searchParams = Object.fromEntries(requestUrl.searchParams) as ProxyParams;

    if (searchParams.logged_in_customer_id) {
      // TODO: implement customer-specific functionality.
    } else {
      const mainIP = request.headers.get("X-Forwarded-For")?.split(",")[0];
      if (mainIP) {
        // TODO: implement IP-based functionality.
      } else {
        throw new Response(null, {
          status: 400,
          statusText: "Bad Request",
        });
      }
    }
    return new Response("OK", { status: 200 });
  } catch (error) {
    throw new Response(null, {
      status: 401,
      statusText: "Unauthorized",
    });
  }
}