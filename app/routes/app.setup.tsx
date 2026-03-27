import { Page } from '@shopify/polaris';
import { Outlet } from "@remix-run/react";
import { TitleBar } from "@shopify/app-bridge-react";

export default function ShippingProfilePage() {
  return (
    <Page>
      <TitleBar title="Setup" />
      <Outlet />
    </Page>
  );
}