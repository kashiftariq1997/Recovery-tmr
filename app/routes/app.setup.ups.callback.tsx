import { redirect, type LoaderFunctionArgs } from "@remix-run/node";
import { authenticate } from "../shopify.server";
import ups from "../ups.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const appName = `${process.env.NODE_ENV != "production" ? "dev-" : ""}tmr-app`;

  const { admin, session } = await authenticate.admin(request);
  const requestUrl = new URL(request.url);
  const searchParams = requestUrl.searchParams;
  const code = searchParams.get("code");

  if (!code) {
    console.error("No code found in the request");
    return redirect(`/setup/ups`);
  }

  const { session: ups_session } = await ups.authenticate.client(session, code);
  console.log("Created UPS Session", ups_session);

  return redirect(`/setup/ups`);
};