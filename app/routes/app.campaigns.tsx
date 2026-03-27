import { Outlet } from "@remix-run/react";
import { TitleBar } from "@shopify/app-bridge-react";
import { Page } from "@shopify/polaris";

export default function ShippingRates() {
  return (
    <Page>
      <TitleBar title="Operations" />
      <Outlet />
    </Page>
  );
}