import { Box, Card } from "@shopify/polaris";

export function Code({ json }: { json: any }) {
  return (
    <Card>
      <Box padding="400" background="bg-surface-active" borderWidth="025" borderRadius="200" borderColor="border" overflowX="scroll">
        <pre style={{ margin: 0 }}>
          <code>
            {JSON.stringify(json, null, 2)}
          </code>
        </pre>
      </Box>
    </Card>
  );
}