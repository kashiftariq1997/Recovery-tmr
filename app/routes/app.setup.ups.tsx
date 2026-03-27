import { ActionFunctionArgs, json, LoaderFunctionArgs } from '@remix-run/node';
import { Page, BlockStack, Text, Layout, Banner } from '@shopify/polaris';
import { authenticate } from '../shopify.server';
import { useActionData, useLoaderData, useNavigation, useSubmit } from '@remix-run/react';
import { Code } from '../components/Code';
import ups from '../ups.server';

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const { authenticated, url, appName, upsAccessToken } = await ups.authenticate.admin(session);

  return json({
    app_name: upsAccessToken?.appName ?? appName,
    authenticated,
    url,
  });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const appName = `TMR App ${process.env.NODE_ENV != 'production' ? '(Development)' : '(Production)'}`;

  const { admin, session, sessionToken } = await authenticate.admin(request);
  const body = await request.json();

  // TODO Configure recreate and delete.
  switch (body.action) {
    default:
      break;
  }

  return json({});
};

export default function FunctionPage() {
  const nav = useNavigation();
  const { authenticated, url, app_name } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  const isLoading = ["loading", "submitting"].includes(nav.state) && nav.formMethod === "POST";

  const deleteUPSToken = () => submit({ action: "delete" }, { replace: true, method: "POST", encType: "application/json" });
  const reCreateUPSToken = () => submit({ action: "recreate" }, { replace: true, method: "POST", encType: "application/json" });

  const getBannerInfo = () => {
    if (!authenticated) {
      return {
        tone: 'critical',
        title: 'UPS is not connected',
        content: 'Click on the connect button to connect to UPS.'
      }
    } else {
      return {
        tone: 'success',
        title: 'UPS is connected',
        content: 'You can now activate dynamic rates for your store.'
      }
    }
  }

  return (
    <Page
      backAction={{ content: 'UPS', url: '/app/setup' }}
      title="UPS"
      subtitle={app_name || "UPS Custom Carrier Service"}
      // titleMetadata={<Badge>{"Function Id: " + targetFunction.id}</Badge>}
      primaryAction={{
        content: 'Connect',
        disabled: isLoading || authenticated || !url,
        url: url || undefined,
        external: true
      }}
      secondaryActions={[
        {
          content: 'Recreate',
          disabled: isLoading || !authenticated,
          onAction: reCreateUPSToken
        },
        {
          content: 'Delete',
          destructive: true,
          disabled: isLoading || !authenticated,
          onAction: deleteUPSToken
        },
      ]}
    >
      <Layout.Section>
        <BlockStack gap="1000">
          {!isLoading && (
            <Banner title={getBannerInfo().title} tone={getBannerInfo().tone as any}>
              <p>{getBannerInfo().content}</p>
            </Banner>
          )}

          <BlockStack gap="300">
            <Text as='h1'>Loader Data</Text>
            <Code json={{ authenticated, url, app_name }} />
          </BlockStack>

          <BlockStack gap="300">
            <Text as='h1'>Action Data</Text>
            {actionData && (<Code json={actionData} />)}
          </BlockStack>
        </BlockStack>
      </Layout.Section>
    </Page>
  );
}