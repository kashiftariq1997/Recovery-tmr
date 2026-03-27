import {
  json,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "@remix-run/node";
import {
  useActionData,
  useLoaderData,
  useNavigation,
  useSubmit,
} from "@remix-run/react";
import {
  Badge,
  Banner,
  BlockStack,
  Box,
  Button,
  Card,
  Checkbox,
  ColorPicker,
  Divider,
  EmptyState,
  Icon,
  InlineStack,
  Layout,
  List,
  Modal,
  Page,
  Popover,
  Select,
  Text,
  TextField,
} from "@shopify/polaris";
import { NotificationIcon } from "@shopify/polaris-icons";
import { useCallback, useMemo, useState } from "react";
import {
  GET_MARKETS,
  GET_SHOP,
  GET_SHOP_METAFIELD,
} from "~/graphql/admin/common/shop";
import {
  PROMO_BANNER_DEFINITION_CREATE,
  PROMO_BANNER_DEFINITION_DELETE,
  PROMO_BANNER_DEFINITION_QUERY,
  PROMO_BANNER_METAOBJECT_CREATE,
} from "~/graphql/admin/promoBannerMetaobjectCreate";
import {
  PROMO_BANNER_METAOBJECTS_QUERY,
  PROMO_BANNER_METAOBJECT_DELETE,
} from "~/graphql/admin/promoBannerMetaobjectQuery";
import { SET_SHOP_METAFIELD } from "~/graphql/admin/specialized/metaobjects";
import { useActionToast } from "~/hooks/useActionToast";
import { useAppBridgeLoading } from "~/hooks/useAppBridgeLoading";
import { authenticate } from "~/shopify.server";
import type {
  GetMarketsQuery,
  GetShopMetafieldQuery,
  GetShopQuery,
  SetShopMetafieldMutation,
} from "~/types/codegen/admin/admin.generated";
import { GraphQL } from "~/utils.server";

interface PromoBanner {
  id: string;
  handle: string;
  displayName: string;
  status: "active" | "scheduled" | "expired" | "draft";
  timerType: string;
  startDate?: string;
  endDate?: string;
  mainText: string;
  isActive: boolean;
}

const METAFIELD_NAMESPACE = "tmr_app";
const METAFIELD_KEY = "active_promo_banners";

async function getShopId(admin: any): Promise<string> {
  const shopResponse = await GraphQL.execute<GetShopQuery>(admin, GET_SHOP);
  return shopResponse.shop.id;
}

async function ensureActiveBannersMetafield(
  admin: any,
): Promise<{ success: boolean; error?: string }> {
  const shopId = await getShopId(admin);

  const existingMetafield = await GraphQL.execute<GetShopMetafieldQuery>(
    admin,
    GET_SHOP_METAFIELD,
    {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: METAFIELD_KEY,
      },
    },
  );

  if (!existingMetafield?.shop?.metafield) {
    const createResponse = await GraphQL.execute<SetShopMetafieldMutation>(
      admin,
      SET_SHOP_METAFIELD,
      {
        variables: {
          metafields: [
            {
              ownerId: shopId,
              namespace: METAFIELD_NAMESPACE,
              key: METAFIELD_KEY,
              value: JSON.stringify([]),
              type: "json",
            },
          ],
        },
      },
    );

    const userErrors = createResponse?.metafieldsSet?.userErrors;
    if (userErrors && userErrors.length > 0) {
      return {
        success: false,
        error: userErrors.map((e) => e.message).join(", "),
      };
    }
  }

  return { success: true };
}

async function getActiveBannerHandles(admin: any): Promise<{
  handles: string[];
  metafieldId?: string;
  exists: boolean;
}> {
  const activeBannersResponse = await GraphQL.execute<GetShopMetafieldQuery>(
    admin,
    GET_SHOP_METAFIELD,
    {
      variables: {
        namespace: METAFIELD_NAMESPACE,
        key: METAFIELD_KEY,
      },
    },
  );

  if (activeBannersResponse?.shop?.metafield) {
    const handles =
      activeBannersResponse.shop.metafield.jsonValue &&
      Array.isArray(activeBannersResponse.shop.metafield.jsonValue)
        ? activeBannersResponse.shop.metafield.jsonValue.filter(
            (handle): handle is string => typeof handle === "string",
          )
        : [];

    return {
      handles,
      metafieldId: activeBannersResponse.shop.metafield.id,
      exists: true,
    };
  }

  return { handles: [], exists: false };
}

async function updateActiveBannersMetafield(
  admin: any,
  handles: string[],
): Promise<{ success: boolean; error?: string }> {
  const shopId = await getShopId(admin);
  const setResponse = await GraphQL.execute<SetShopMetafieldMutation>(
    admin,
    SET_SHOP_METAFIELD,
    {
      variables: {
        metafields: [
          {
            ownerId: shopId,
            namespace: METAFIELD_NAMESPACE,
            key: METAFIELD_KEY,
            value: JSON.stringify(handles),
            type: "json",
          },
        ],
      },
    },
  );

  const userErrors = setResponse?.metafieldsSet?.userErrors;
  if (userErrors && userErrors.length > 0) {
    return {
      success: false,
      error: userErrors.map((e) => e.message).join(", "),
    };
  }

  return { success: true };
}

function extractTextFromRichText(richText: string | object): string {
  try {
    const richTextJson =
      typeof richText === "string" ? JSON.parse(richText) : richText;

    const extractText = (node: any): string => {
      if (node.type === "text") {
        return node.value || "";
      }
      if (node.children && Array.isArray(node.children)) {
        return node.children.map(extractText).join("");
      }
      return "";
    };

    return extractText(richTextJson);
  } catch {
    return String(richText).substring(0, 100);
  }
}

const LA_TIMEZONE = "America/Los_Angeles";

function getDateInLATimezone(date: Date = new Date()): Date {
  const dateStr = date.toLocaleString("en-US", { timeZone: LA_TIMEZONE });
  return new Date(dateStr);
}

function determineBannerStatus(
  fields: Record<string, any>,
): PromoBanner["status"] {
  if (fields.schedule_enabled === "true") {
    const now = getDateInLATimezone();
    const start = fields.start_date ? new Date(fields.start_date) : null;
    const end = fields.end_date ? new Date(fields.end_date) : null;

    if (start && end) {
      if (now < start) return "scheduled";
      if (now > end) return "expired";
      return "active";
    }
  }
  return "active";
}

function getMetaobjectFieldDefinitions(marketHandles: string[] = []) {
  return [
    {
      key: "main_text",
      name: "Main Banner Text",
      description:
        "The primary message displayed in the banner (supports bold, italic, links)",
      type: "rich_text_field",
      required: true,
    },
    {
      key: "prefix_text",
      name: "Prefix Text",
      description:
        "Optional text displayed before the timer (e.g., 'Sale ends in')",
      type: "single_line_text_field",
      validations: [{ name: "max", value: "100" }],
    },
    {
      key: "timer_type",
      name: "Timer Type",
      description:
        "Choose timer behavior: daily (resets at midnight Los Angeles time), fixed (countdown to specific date), or none",
      type: "single_line_text_field",
      required: true,
      validations: [{ name: "choices", value: '["daily", "fixed", "none"]' }],
    },
    {
      key: "timer_format",
      name: "Timer Display Format",
      description: "How the countdown should be displayed",
      type: "single_line_text_field",
      validations: [
        {
          name: "choices",
          value: '["HH:MM:SS", "DD:HH:MM:SS", "MM:SS", "readable"]',
        },
      ],
    },
    {
      key: "timer_preset",
      name: "Timer Display Preset",
      description:
        "Visual style for the timer: simple (default), cards (individual cards with labels), minimal (no background), or badge (rounded badge)",
      type: "single_line_text_field",
      validations: [
        {
          name: "choices",
          value: '["simple", "cards", "minimal", "badge"]',
        },
      ],
    },
    {
      key: "timer_card_styling",
      name: "Timer Card Styling",
      description:
        "Styling for timer cards (cards preset only). See setup page for JSON format.",
      type: "json",
    },
    {
      key: "countdown_end_date",
      name: "Countdown End Date",
      description:
        "When the countdown should end (only for 'fixed' timer type)",
      type: "date_time",
    },
    {
      key: "schedule_enabled",
      name: "Enable Scheduling",
      description: "Show banner only between specific dates",
      type: "boolean",
    },
    {
      key: "start_date",
      name: "Schedule Start Date",
      description: "When to start showing the banner",
      type: "date_time",
    },
    {
      key: "end_date",
      name: "Schedule End Date",
      description: "When to stop showing the banner",
      type: "date_time",
    },
    {
      key: "page_targeting_enabled",
      name: "Enable Page Targeting",
      description: "Show banner only on specific page types",
      type: "boolean",
    },
    {
      key: "allowed_page_types",
      name: "Allowed Page Types",
      description: "Select which page types should display the banner",
      type: "list.single_line_text_field",
      validations: [
        {
          name: "choices",
          value:
            '["index", "product", "collection", "cart", "search", "page", "blog", "article", "password"]',
        },
      ],
    },
    {
      key: "customer_targeting_enabled",
      name: "Enable Customer Targeting",
      description: "Target specific customer segments",
      type: "boolean",
    },
    {
      key: "customer_target_type",
      name: "Customer Target Type",
      description: "Which customers should see the banner",
      type: "single_line_text_field",
      validations: [
        {
          name: "choices",
          value: '["all", "logged_in", "logged_out", "tags"]',
        },
      ],
    },
    {
      key: "customer_tags",
      name: "Required Customer Tags",
      description: "Customers must have one of these tags (comma-separated)",
      type: "list.single_line_text_field",
    },
    {
      key: "market_targeting_enabled",
      name: "Enable Market Targeting",
      description: "Show banner only in specific markets",
      type: "boolean",
    },
    {
      key: "allowed_markets",
      name: "Allowed Markets",
      description:
        "Market codes/handles that should display the banner (e.g., 'us', 'ca', 'uk')",
      type: "list.single_line_text_field",
      ...(marketHandles.length > 0 && {
        validations: [
          {
            name: "choices",
            value: `[${marketHandles.map((h) => `"${h}"`).join(", ")}]`,
          },
        ],
      }),
    },
    {
      key: "device_targeting_enabled",
      name: "Enable Device Targeting",
      description: "Target specific device types",
      type: "boolean",
    },
    {
      key: "device_type",
      name: "Device Type",
      description: "Which devices should display the banner",
      type: "single_line_text_field",
      validations: [{ name: "choices", value: '["all", "mobile", "desktop"]' }],
    },
    {
      key: "dismissible",
      name: "Allow Dismissal",
      description: "Let users close the banner",
      type: "boolean",
    },
    {
      key: "dismiss_duration",
      name: "Dismiss Duration (seconds)",
      description:
        "How long to hide banner after dismissal (e.g., 86400 = 24 hours)",
      type: "number_integer",
      validations: [
        { name: "min", value: "60" },
        { name: "max", value: "2592000" },
      ],
    },
    {
      key: "show_delay",
      name: "Show Delay (seconds)",
      description: "Delay before displaying banner (0 = immediate)",
      type: "number_integer",
      validations: [
        { name: "min", value: "0" },
        { name: "max", value: "30" },
      ],
    },
    {
      key: "animation_type",
      name: "Animation Type",
      description: "How the banner should appear",
      type: "single_line_text_field",
      validations: [{ name: "choices", value: '["slide", "fade"]' }],
    },
    {
      key: "cta_text",
      name: "Call-to-Action Button Text",
      description: "Text for the CTA button (leave empty to hide button)",
      type: "single_line_text_field",
      validations: [{ name: "max", value: "50" }],
    },
    {
      key: "cta_url",
      name: "Call-to-Action URL",
      description: "Where the CTA button should link to",
      type: "url",
    },
    {
      key: "cta_new_tab",
      name: "Open CTA in New Tab",
      description: "Open the CTA link in a new browser tab",
      type: "boolean",
    },
    {
      key: "banner_styling",
      name: "Banner Styling",
      description:
        "Banner appearance settings. See setup page for JSON format details.",
      type: "json",
    },
    {
      key: "cta_styling",
      name: "CTA Button Styling",
      description:
        "Complete CTA button styling options. See setup page for JSON format details.",
      type: "json",
    },
  ];
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin } = await authenticate.admin(request);

  const metafieldResult = await ensureActiveBannersMetafield(admin);
  const metafieldError = metafieldResult.success ? null : metafieldResult.error;

  const marketsResponse = await GraphQL.execute<GetMarketsQuery>(
    admin,
    GET_MARKETS,
  );
  const marketHandles =
    marketsResponse?.markets?.edges?.map(
      (edge: { node: { handle: string } }) => edge.node.handle,
    ) || [];

  const definitionResponse = await admin.graphql(
    PROMO_BANNER_DEFINITION_QUERY,
    {
      variables: { type: "promo_banner_config" },
    },
  );
  const definitionData = await definitionResponse.json();

  const hasDefinition = !!definitionData.data?.metaobjectDefinitionByType;

  const activeBannersData = await getActiveBannerHandles(admin);
  const activeBannerHandles = activeBannersData.handles;

  const bannersResponse = await admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
    variables: {
      type: "promo_banner_config",
      first: 50,
    },
  });
  const bannersData = await bannersResponse.json();

  const banners: PromoBanner[] =
    bannersData.data?.metaobjects?.edges?.map((edge: any) => {
      const fields = edge.node.fields.reduce((acc: any, field: any) => {
        acc[field.key] = field.value;
        return acc;
      }, {});

      const mainTextDisplay = fields.main_text
        ? extractTextFromRichText(fields.main_text)
        : "";

      return {
        id: edge.node.id,
        handle: edge.node.handle,
        displayName: edge.node.displayName,
        status: determineBannerStatus(fields),
        timerType: fields.timer_type || "daily",
        startDate: fields.start_date,
        endDate: fields.end_date,
        mainText: mainTextDisplay,
        isActive: activeBannerHandles.includes(edge.node.handle),
      };
    }) || [];

  return json({
    banners,
    hasDefinition,
    metafieldError,
    metafieldExists: activeBannersData.exists,
    metafieldId: activeBannersData.metafieldId,
    activeBannerHandles,
    marketHandles,
  });
}

export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("action");

  if (actionType === "delete") {
    const id = formData.get("id") as string;

    const bannerResponse = await admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
      variables: {
        type: "promo_banner_config",
        first: 50,
      },
    });
    const bannerData = await bannerResponse.json();
    const bannerToDelete = bannerData.data?.metaobjects?.edges?.find(
      (edge: any) => edge.node.id === id,
    );
    const bannerHandle = bannerToDelete?.node?.handle;

    if (bannerHandle) {
      const activeBannersData = await getActiveBannerHandles(admin);
      const filteredHandles = activeBannersData.handles.filter(
        (handle: string) => handle !== bannerHandle,
      );
      await updateActiveBannersMetafield(admin, filteredHandles);
    }

    const response = await admin.graphql(PROMO_BANNER_METAOBJECT_DELETE, {
      variables: { id },
    });
    const result = await response.json();

    if (result.data?.metaobjectDelete?.userErrors?.length) {
      return json({
        success: false,
        error: result.data.metaobjectDelete.userErrors[0].message,
      });
    }

    return json({ success: true, message: "Banner deleted successfully" });
  }

  if (actionType === "toggleActive") {
    const id = formData.get("id") as string;

    const bannerResponse = await admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
      variables: {
        type: "promo_banner_config",
        first: 50,
      },
    });
    const bannerData = await bannerResponse.json();
    const banner = bannerData.data?.metaobjects?.edges?.find(
      (edge: any) => edge.node.id === id,
    );
    const bannerHandle = banner?.node?.handle;

    if (!bannerHandle) {
      return json({ success: false, error: "Banner not found" });
    }

    const activeBannersData = await getActiveBannerHandles(admin);
    const activeBannerHandles = activeBannersData.handles;
    const isCurrentlyActive = activeBannerHandles.includes(bannerHandle);

    const updatedHandles = isCurrentlyActive
      ? activeBannerHandles.filter((handle: string) => handle !== bannerHandle)
      : [...activeBannerHandles, bannerHandle];

    const result = await updateActiveBannersMetafield(admin, updatedHandles);

    if (!result.success) {
      return json({
        success: false,
        error: result.error || "Failed to update active banners",
      });
    }

    return json({
      success: true,
      message: isCurrentlyActive
        ? "Banner removed from active list"
        : "Banner added to active list",
    });
  }

  if (actionType === "bulkActivate") {
    const bannerIdsJson = formData.get("bannerIds") as string;
    const bannerIds: string[] = JSON.parse(bannerIdsJson);

    const bannerResponse = await admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
      variables: {
        type: "promo_banner_config",
        first: 50,
      },
    });
    const bannerData = await bannerResponse.json();

    const bannersToActivate =
      bannerData.data?.metaobjects?.edges
        ?.filter((edge: any) => bannerIds.includes(edge.node.id))
        .map((edge: any) => edge.node.handle) || [];

    if (bannersToActivate.length === 0) {
      return json({ success: false, error: "No valid banners found" });
    }

    const activeBannersData = await getActiveBannerHandles(admin);
    const activeBannerHandles = activeBannersData.handles;
    const combinedHandles = Array.from(
      new Set([...activeBannerHandles, ...bannersToActivate]),
    );

    const result = await updateActiveBannersMetafield(admin, combinedHandles);

    if (!result.success) {
      return json({
        success: false,
        error: result.error || "Failed to activate banners",
      });
    }

    return json({
      success: true,
      message: `${bannersToActivate.length} banner${bannersToActivate.length !== 1 ? "s" : ""} added to active list`,
    });
  }

  if (actionType === "bulkDeactivate") {
    const bannerIdsJson = formData.get("bannerIds") as string;
    const bannerIds: string[] = JSON.parse(bannerIdsJson);

    const bannerResponse = await admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
      variables: {
        type: "promo_banner_config",
        first: 50,
      },
    });
    const bannerData = await bannerResponse.json();

    const bannersToDeactivate =
      bannerData.data?.metaobjects?.edges
        ?.filter((edge: any) => bannerIds.includes(edge.node.id))
        .map((edge: any) => edge.node.handle) || [];

    if (bannersToDeactivate.length === 0) {
      return json({ success: false, error: "No valid banners found" });
    }

    const activeBannersData = await getActiveBannerHandles(admin);
    const activeBannerHandles = activeBannersData.handles;
    const filteredHandles = activeBannerHandles.filter(
      (handle: string) => !bannersToDeactivate.includes(handle),
    );

    const result = await updateActiveBannersMetafield(admin, filteredHandles);

    if (!result.success) {
      return json({
        success: false,
        error: result.error || "Failed to deactivate banners",
      });
    }

    return json({
      success: true,
      message: `${bannersToDeactivate.length} banner${bannersToDeactivate.length !== 1 ? "s" : ""} removed from active list`,
    });
  }

  if (actionType === "createMetafield") {
    const result = await ensureActiveBannersMetafield(admin);
    if (!result.success) {
      return json({
        success: false,
        error: result.error || "Failed to create metafield",
      });
    }
    return json({
      success: true,
      message: "Active banners metafield created successfully",
    });
  }

  if (actionType === "createDefinition") {
    const marketsResponse = await GraphQL.execute<GetMarketsQuery>(
      admin,
      GET_MARKETS,
    );
    const marketHandles =
      marketsResponse?.markets?.edges?.map(
        (edge: { node: { handle: string } }) => edge.node.handle,
      ) || [];

    const definitionResponse = await admin.graphql(
      PROMO_BANNER_DEFINITION_QUERY,
      {
        variables: { type: "promo_banner_config" },
      },
    );
    const definitionData = await definitionResponse.json();

    if (definitionData.data?.metaobjectDefinitionByType) {
      return json({
        success: false,
        error: "Metaobject definition already exists",
      });
    }

    const createDefinitionResponse = await admin.graphql(
      PROMO_BANNER_DEFINITION_CREATE,
      {
        variables: {
          definition: {
            name: "Promo Banner Config",
            type: "promo_banner_config",
            fieldDefinitions: getMetaobjectFieldDefinitions(marketHandles),
          },
        },
      },
    );

    const createResult = await createDefinitionResponse.json();
    const userErrors =
      createResult.data?.metaobjectDefinitionCreate?.userErrors;

    if (userErrors && userErrors.length > 0) {
      return json({
        success: false,
        error: userErrors.map((e: any) => e.message).join(", "),
      });
    }

    return json({
      success: true,
      message: "Metaobject definition created successfully",
    });
  }

  if (actionType === "refreshDefinition") {
    const marketsResponse = await GraphQL.execute<GetMarketsQuery>(
      admin,
      GET_MARKETS,
    );
    const marketHandles =
      marketsResponse?.markets?.edges?.map(
        (edge: { node: { handle: string } }) => edge.node.handle,
      ) || [];

    const definitionResponse = await admin.graphql(
      PROMO_BANNER_DEFINITION_QUERY,
      {
        variables: { type: "promo_banner_config" },
      },
    );
    const definitionData = await definitionResponse.json();
    const existingDefinition = definitionData.data?.metaobjectDefinitionByType;

    if (!existingDefinition) {
      return json({
        success: false,
        error: "Metaobject definition does not exist. Please create it first.",
      });
    }

    const deleteResponse = await admin.graphql(PROMO_BANNER_DEFINITION_DELETE, {
      variables: { id: existingDefinition.id },
    });
    const deleteResult = await deleteResponse.json();
    const deleteErrors =
      deleteResult.data?.metaobjectDefinitionDelete?.userErrors;

    if (deleteErrors && deleteErrors.length > 0) {
      return json({
        success: false,
        error: deleteErrors.map((e: any) => e.message).join(", "),
      });
    }

    const createDefinitionResponse = await admin.graphql(
      PROMO_BANNER_DEFINITION_CREATE,
      {
        variables: {
          definition: {
            name: "Promo Banner Config",
            type: "promo_banner_config",
            fieldDefinitions: getMetaobjectFieldDefinitions(marketHandles),
          },
        },
      },
    );

    const createResult = await createDefinitionResponse.json();
    const userErrors =
      createResult.data?.metaobjectDefinitionCreate?.userErrors;

    if (userErrors && userErrors.length > 0) {
      return json({
        success: false,
        error: userErrors.map((e: any) => e.message).join(", "),
      });
    }

    return json({
      success: true,
      message: "Metaobject definition refreshed successfully",
    });
  }

  if (actionType === "create") {
    const fields = JSON.parse(formData.get("fields") as string);
    const metaobject = {
      type: "promo_banner_config",
      fields: Object.entries(fields).map(([key, value]) => ({
        key,
        value: String(value),
      })),
    };

    const response = await admin.graphql(PROMO_BANNER_METAOBJECT_CREATE, {
      variables: { metaobject },
    });
    const result = await response.json();

    if (result.data?.metaobjectCreate?.userErrors?.length) {
      return json({
        success: false,
        error: result.data.metaobjectCreate.userErrors[0].message,
      });
    }

    return json({ success: true, message: "Banner created successfully" });
  }

  return json({ success: false, error: "Invalid action" });
}

export default function PromoBanners() {
  const {
    banners,
    hasDefinition,
    metafieldError,
    metafieldExists,
    metafieldId,
    activeBannerHandles,
    marketHandles,
  } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();
  const navigation = useNavigation();
  const [deleteModalActive, setDeleteModalActive] = useState(false);
  const [bannerToDelete, setBannerToDelete] = useState<string | null>(null);
  const [refreshModalActive, setRefreshModalActive] = useState(false);
  const [selectedBanners, setSelectedBanners] = useState<Set<string>>(
    new Set(),
  );
  const [jsonGeneratorModal, setJsonGeneratorModal] = useState(false);
  const [jsonType, setJsonType] = useState<string>("banner_styling");
  const [jsonFormData, setJsonFormData] = useState<Record<string, string>>({});
  const [generatedJson, setGeneratedJson] = useState<string>("");
  const [colorPickerStates, setColorPickerStates] = useState<
    Record<
      string,
      { hue: number; saturation: number; brightness: number; alpha: number }
    >
  >({});
  const [colorPickerPopovers, setColorPickerPopovers] = useState<
    Record<string, boolean>
  >({});

  useActionToast(actionData);

  const isLoading = navigation.state === "loading";
  const isSubmitting = navigation.state === "submitting";
  useAppBridgeLoading(isLoading);

  const { activeBanners, inactiveBanners } = useMemo(() => {
    return {
      activeBanners: banners.filter((b) => b.isActive),
      inactiveBanners: banners.filter((b) => !b.isActive),
    };
  }, [banners]);

  const handleToggleActive = useCallback(
    (id: string) => {
      submit({ action: "toggleActive", id }, { method: "post" });
    },
    [submit],
  );

  const handleBannerSelection = useCallback((id: string, checked: boolean) => {
    setSelectedBanners((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      if (checked) {
        setSelectedBanners(new Set(banners.map((b) => b.id)));
      } else {
        setSelectedBanners(new Set());
      }
    },
    [banners],
  );

  const handleBulkActivate = useCallback(() => {
    if (selectedBanners.size === 0) return;
    submit(
      {
        action: "bulkActivate",
        bannerIds: JSON.stringify(Array.from(selectedBanners)),
      },
      { method: "post" },
    );
    setSelectedBanners(new Set());
  }, [selectedBanners, submit]);

  const handleBulkDeactivate = useCallback(() => {
    if (selectedBanners.size === 0) return;
    submit(
      {
        action: "bulkDeactivate",
        bannerIds: JSON.stringify(Array.from(selectedBanners)),
      },
      { method: "post" },
    );
    setSelectedBanners(new Set());
  }, [selectedBanners, submit]);

  const isAllSelected =
    banners.length > 0 && selectedBanners.size === banners.length;
  const hasSelection = selectedBanners.size > 0;

  const handleDelete = useCallback((id: string) => {
    setBannerToDelete(id);
    setDeleteModalActive(true);
  }, []);

  const confirmDelete = useCallback(() => {
    if (bannerToDelete) {
      submit({ action: "delete", id: bannerToDelete }, { method: "post" });
    }
    setDeleteModalActive(false);
    setBannerToDelete(null);
  }, [bannerToDelete, submit]);

  const handleEdit = useCallback((id: string) => {
    if (typeof window !== "undefined" && window.shopify) {
      const metaobjectId = id.split("/").pop();
      const adminPath = `/content/metaobjects/entries/promo_banner_config/${metaobjectId}`;

      if ((window as any).shopify?.redirect) {
        (window as any).shopify.redirect.dispatch(
          (window as any).shopify.redirect.Action.ADMIN_PATH,
          adminPath,
        );
      } else {
        window.open(
          `https://${window.shopify.config?.shop}/admin${adminPath}`,
          "_blank",
        );
      }
    }
  }, []);

  const handleCreateBanner = useCallback(() => {
    if (typeof window !== "undefined" && window.shopify) {
      window.shopify.saveBar?.hide();
      const adminPath = "/content/metaobjects/entries/promo_banner_config/new";

      if ((window as any).shopify?.redirect) {
        (window as any).shopify.redirect.dispatch(
          (window as any).shopify.redirect.Action.ADMIN_PATH,
          adminPath,
        );
      } else {
        window.open(
          `https://${window.shopify.config?.shop}/admin${adminPath}`,
          "_blank",
        );
      }
    }
  }, []);

  const handleActivateAll = useCallback(() => {
    const allBannerIds = inactiveBanners.map((b) => b.id);
    if (allBannerIds.length > 0) {
      submit(
        {
          action: "bulkActivate",
          bannerIds: JSON.stringify(allBannerIds),
        },
        { method: "post" },
      );
    }
  }, [inactiveBanners, submit]);

  const handleCreateMetafield = useCallback(() => {
    submit({ action: "createMetafield" }, { method: "post" });
  }, [submit]);

  const handleCreateDefinition = useCallback(() => {
    submit({ action: "createDefinition" }, { method: "post" });
  }, [submit]);

  const handleRefreshDefinition = useCallback(() => {
    setRefreshModalActive(true);
  }, []);

  const confirmRefreshDefinition = useCallback(() => {
    submit({ action: "refreshDefinition" }, { method: "post" });
    setRefreshModalActive(false);
  }, [submit]);

  const handleViewMetafield = useCallback(() => {
    if (typeof window !== "undefined" && window.shopify && metafieldId) {
      const metafieldGid = metafieldId.replace("gid://shopify/Metafield/", "");
      const adminPath = `/settings/metafields/${metafieldGid}`;

      if ((window as any).shopify?.redirect) {
        (window as any).shopify.redirect.dispatch(
          (window as any).shopify.redirect.Action.ADMIN_PATH,
          adminPath,
        );
      } else {
        window.open(
          `https://${window.shopify.config?.shop}/admin${adminPath}`,
          "_blank",
        );
      }
    }
  }, [metafieldId]);

  const hexToHsba = useCallback((hex: string) => {
    if (
      !hex ||
      hex === "transparent" ||
      hex === "inherit" ||
      hex === "currentColor"
    ) {
      return { hue: 0, saturation: 0, brightness: 1, alpha: 1 };
    }

    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;

    let hue = 0;
    if (delta !== 0) {
      if (max === r) {
        hue = ((g - b) / delta) % 6;
      } else if (max === g) {
        hue = (b - r) / delta + 2;
      } else {
        hue = (r - g) / delta + 4;
      }
    }
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;

    const saturation = max === 0 ? 0 : delta / max;
    const brightness = max;

    return {
      hue,
      saturation,
      brightness,
      alpha: 1,
    };
  }, []);

  const hsbaToHex = useCallback(
    (hsba: {
      hue: number;
      saturation: number;
      brightness: number;
      alpha: number;
    }) => {
      const h = hsba.hue / 360;
      const s = hsba.saturation;
      const v = hsba.brightness;
      const a = hsba.alpha;

      const c = v * s;
      const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
      const m = v - c;

      let r = 0;
      let g = 0;
      let b = 0;

      if (h < 1 / 6) {
        r = c;
        g = x;
        b = 0;
      } else if (h < 2 / 6) {
        r = x;
        g = c;
        b = 0;
      } else if (h < 3 / 6) {
        r = 0;
        g = c;
        b = x;
      } else if (h < 4 / 6) {
        r = 0;
        g = x;
        b = c;
      } else if (h < 5 / 6) {
        r = x;
        g = 0;
        b = c;
      } else {
        r = c;
        g = 0;
        b = x;
      }

      r = Math.round((r + m) * 255);
      g = Math.round((g + m) * 255);
      b = Math.round((b + m) * 255);

      if (a < 1) {
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }

      return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    },
    [],
  );

  const handleJsonTypeChange = useCallback((value: string) => {
    setJsonType(value);
    setJsonFormData({});
    setGeneratedJson("");
    setColorPickerStates({});
  }, []);

  const handleJsonFormChange = useCallback(
    (field: string, value: string) => {
      setJsonFormData((prev) => ({
        ...prev,
        [field]: value,
      }));

      if (field.includes("_color") && value && value.startsWith("#")) {
        const hsba = hexToHsba(value);
        setColorPickerStates((prev) => ({
          ...prev,
          [field]: hsba,
        }));
      }
    },
    [hexToHsba],
  );

  const handleColorPickerChange = useCallback(
    (
      field: string,
      color: {
        hue: number;
        saturation: number;
        brightness: number;
        alpha: number;
      },
    ) => {
      setColorPickerStates((prev) => ({
        ...prev,
        [field]: color,
      }));

      const hex = hsbaToHex(color);
      setJsonFormData((prev) => ({
        ...prev,
        [field]: hex,
      }));
    },
    [hsbaToHex],
  );

  const toggleColorPickerPopover = useCallback((field: string) => {
    setColorPickerPopovers((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  }, []);

  const getColorPreview = useCallback(
    (field: string) => {
      const value = jsonFormData[field] || "";
      if (value.startsWith("#")) {
        return value;
      }
      if (value.startsWith("rgba")) {
        return value;
      }
      if (value === "transparent") {
        return "transparent";
      }
      return "#cccccc";
    },
    [jsonFormData],
  );

  const generateJson = useCallback(() => {
    const jsonObj: Record<string, string | number> = {};

    if (jsonType === "banner_styling") {
      if (jsonFormData.background_color)
        jsonObj.background_color = jsonFormData.background_color;
      if (jsonFormData.text_color) jsonObj.text_color = jsonFormData.text_color;
      if (jsonFormData.banner_height)
        jsonObj.banner_height = parseInt(jsonFormData.banner_height, 10);
      if (jsonFormData.font_size_desktop)
        jsonObj.font_size_desktop = parseInt(
          jsonFormData.font_size_desktop,
          10,
        );
      if (jsonFormData.font_size_mobile)
        jsonObj.font_size_mobile = parseInt(jsonFormData.font_size_mobile, 10);
    } else if (jsonType === "cta_styling") {
      if (jsonFormData.background_color)
        jsonObj.background_color = jsonFormData.background_color;
      if (jsonFormData.text_color) jsonObj.text_color = jsonFormData.text_color;
      if (jsonFormData.border_color)
        jsonObj.border_color = jsonFormData.border_color;
      if (jsonFormData.border_width)
        jsonObj.border_width = parseInt(jsonFormData.border_width, 10);
      if (jsonFormData.border_style)
        jsonObj.border_style = jsonFormData.border_style;
      if (jsonFormData.border_radius)
        jsonObj.border_radius = parseInt(jsonFormData.border_radius, 10);
      if (jsonFormData.padding_vertical)
        jsonObj.padding_vertical = parseInt(jsonFormData.padding_vertical, 10);
      if (jsonFormData.padding_horizontal)
        jsonObj.padding_horizontal = parseInt(
          jsonFormData.padding_horizontal,
          10,
        );
      if (jsonFormData.font_weight)
        jsonObj.font_weight = jsonFormData.font_weight;
      if (jsonFormData.font_size)
        jsonObj.font_size = parseInt(jsonFormData.font_size, 10);
    } else if (jsonType === "timer_card_styling") {
      if (jsonFormData.background_color)
        jsonObj.background_color = jsonFormData.background_color;
      if (jsonFormData.text_color) jsonObj.text_color = jsonFormData.text_color;
      if (jsonFormData.border_radius)
        jsonObj.border_radius = parseInt(jsonFormData.border_radius, 10);
    }

    const jsonString = JSON.stringify(jsonObj, null, 2);
    setGeneratedJson(jsonString);
  }, [jsonType, jsonFormData]);

  const handleCopyJson = useCallback(async () => {
    if (generatedJson) {
      try {
        await navigator.clipboard.writeText(generatedJson);
        if (window.shopify?.toast) {
          window.shopify.toast.show("JSON copied to clipboard");
        }
      } catch (error) {
        console.error("Failed to copy:", error);
      }
    }
  }, [generatedJson]);

  const handleCloseJsonGenerator = useCallback(() => {
    setJsonGeneratorModal(false);
    setJsonType("banner_styling");
    setJsonFormData({});
    setGeneratedJson("");
    setColorPickerStates({});
    setColorPickerPopovers({});
  }, []);

  const renderColorField = useCallback(
    (
      field: string,
      label: string,
      placeholder: string,
      helpText: string,
      allowAlpha = false,
    ) => {
      const value = jsonFormData[field] || "";
      const isHexColor = value.startsWith("#");
      const isRgbaColor = value.startsWith("rgba");
      const popoverActive = colorPickerPopovers[field] ?? false;

      const hsbaValue =
        colorPickerStates[field] ||
        (isRgbaColor
          ? (() => {
              const match = value.match(
                /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/,
              );
              if (match) {
                const r = parseInt(match[1], 10) / 255;
                const g = parseInt(match[2], 10) / 255;
                const b = parseInt(match[3], 10) / 255;
                const a = match[4] ? parseFloat(match[4]) : 1;
                const max = Math.max(r, g, b);
                const min = Math.min(r, g, b);
                const delta = max - min;
                let hue = 0;
                if (delta !== 0) {
                  if (max === r) hue = ((g - b) / delta) % 6;
                  else if (max === g) hue = (b - r) / delta + 2;
                  else hue = (r - g) / delta + 4;
                }
                hue = Math.round(hue * 60);
                if (hue < 0) hue += 360;
                return {
                  hue,
                  saturation: max === 0 ? 0 : delta / max,
                  brightness: max,
                  alpha: a,
                };
              }
              return { hue: 0, saturation: 0, brightness: 1, alpha: 0.15 };
            })()
          : isHexColor
            ? hexToHsba(value)
            : { hue: 0, saturation: 0, brightness: 0.8, alpha: 1 });

      const colorPreview = getColorPreview(field);

      return (
        <BlockStack gap="200">
          <Text variant="bodySm" as="span" fontWeight="medium">
            {label}
          </Text>
          <InlineStack gap="200" blockAlign="center">
            <Popover
              active={popoverActive}
              activator={
                <div
                  onClick={() => toggleColorPickerPopover(field)}
                  style={{
                    minWidth: "32px",
                    minHeight: "32px",
                    borderRadius: "50%",
                    backgroundColor:
                      colorPreview === "transparent"
                        ? "transparent"
                        : colorPreview,
                    border: "1px solid var(--p-border-base)",
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                />
              }
              onClose={() => toggleColorPickerPopover(field)}
              preferredAlignment="left"
            >
              <Box padding="400">
                <ColorPicker
                  color={hsbaValue}
                  onChange={(color) => handleColorPickerChange(field, color)}
                  allowAlpha={allowAlpha}
                />
              </Box>
            </Popover>
            <div style={{ minWidth: 0, flex: 1 }}>
              <TextField
                label=""
                value={value}
                onChange={(value) => handleJsonFormChange(field, value)}
                placeholder={placeholder}
                helpText={helpText}
                autoComplete="off"
              />
            </div>
          </InlineStack>
        </BlockStack>
      );
    },
    [
      jsonFormData,
      colorPickerStates,
      colorPickerPopovers,
      hexToHsba,
      getColorPreview,
      handleColorPickerChange,
      handleJsonFormChange,
      toggleColorPickerPopover,
    ],
  );

  const renderJsonFormFields = () => {
    if (jsonType === "banner_styling") {
      return (
        <BlockStack gap="400">
          {renderColorField(
            "background_color",
            "Background Color",
            "#000000",
            "Hex color code (e.g., #000000)",
            false,
          )}
          {renderColorField(
            "text_color",
            "Text Color",
            "#ffffff",
            "Hex color code (e.g., #ffffff)",
            false,
          )}
          <TextField
            label="Banner Height (px)"
            type="number"
            value={jsonFormData.banner_height || ""}
            onChange={(value) => handleJsonFormChange("banner_height", value)}
            placeholder="50"
            helpText="Height in pixels (40-150)"
            autoComplete="off"
          />
          <TextField
            label="Desktop Font Size (px)"
            type="number"
            value={jsonFormData.font_size_desktop || ""}
            onChange={(value) =>
              handleJsonFormChange("font_size_desktop", value)
            }
            placeholder="16"
            helpText="Font size for desktop devices (12-32)"
            autoComplete="off"
          />
          <TextField
            label="Mobile Font Size (px)"
            type="number"
            value={jsonFormData.font_size_mobile || ""}
            onChange={(value) =>
              handleJsonFormChange("font_size_mobile", value)
            }
            placeholder="14"
            helpText="Font size for mobile devices (12-24)"
            autoComplete="off"
          />
        </BlockStack>
      );
    }

    if (jsonType === "cta_styling") {
      return (
        <BlockStack gap="400">
          {renderColorField(
            "background_color",
            "Background Color",
            "#ffffff or currentColor",
            "Hex color code or 'currentColor'",
            false,
          )}
          {renderColorField(
            "text_color",
            "Text Color",
            "#000000",
            "Hex color code",
            false,
          )}
          {renderColorField(
            "border_color",
            "Border Color",
            "#000000 or transparent",
            "Hex color code or 'transparent'",
            false,
          )}
          <TextField
            label="Border Width (px)"
            type="number"
            value={jsonFormData.border_width || ""}
            onChange={(value) => handleJsonFormChange("border_width", value)}
            placeholder="0"
            helpText="Border width in pixels (0-10)"
            autoComplete="off"
          />
          <Select
            label="Border Style"
            options={[
              { label: "Solid", value: "solid" },
              { label: "Dashed", value: "dashed" },
              { label: "Dotted", value: "dotted" },
              { label: "Double", value: "double" },
              { label: "Groove", value: "groove" },
              { label: "Ridge", value: "ridge" },
              { label: "Inset", value: "inset" },
              { label: "Outset", value: "outset" },
              { label: "None", value: "none" },
            ]}
            value={jsonFormData.border_style || "solid"}
            onChange={(value) => handleJsonFormChange("border_style", value)}
          />
          <TextField
            label="Border Radius (px)"
            type="number"
            value={jsonFormData.border_radius || ""}
            onChange={(value) => handleJsonFormChange("border_radius", value)}
            placeholder="3"
            helpText="Border radius in pixels (0-50)"
            autoComplete="off"
          />
          <TextField
            label="Vertical Padding (px)"
            type="number"
            value={jsonFormData.padding_vertical || ""}
            onChange={(value) =>
              handleJsonFormChange("padding_vertical", value)
            }
            placeholder="6"
            helpText="Top and bottom padding (4-20)"
            autoComplete="off"
          />
          <TextField
            label="Horizontal Padding (px)"
            type="number"
            value={jsonFormData.padding_horizontal || ""}
            onChange={(value) =>
              handleJsonFormChange("padding_horizontal", value)
            }
            placeholder="12"
            helpText="Left and right padding (8-40)"
            autoComplete="off"
          />
          <Select
            label="Font Weight"
            options={[
              { label: "400 - Normal", value: "400" },
              { label: "500 - Medium", value: "500" },
              { label: "600 - Semi-bold", value: "600" },
              { label: "700 - Bold", value: "700" },
              { label: "800 - Extra-bold", value: "800" },
            ]}
            value={jsonFormData.font_weight || "600"}
            onChange={(value) => handleJsonFormChange("font_weight", value)}
          />
          <TextField
            label="Font Size (px)"
            type="number"
            value={jsonFormData.font_size || ""}
            onChange={(value) => handleJsonFormChange("font_size", value)}
            placeholder="16"
            helpText="Font size in pixels (12-24)"
            autoComplete="off"
          />
        </BlockStack>
      );
    }

    if (jsonType === "timer_card_styling") {
      return (
        <BlockStack gap="400">
          {renderColorField(
            "background_color",
            "Background Color",
            "rgba(255, 255, 255, 0.15)",
            "Hex color or rgba value",
            true,
          )}
          {renderColorField(
            "text_color",
            "Text Color",
            "#ffffff or inherit",
            "Hex color or 'inherit'",
            false,
          )}
          <TextField
            label="Border Radius (px)"
            type="number"
            value={jsonFormData.border_radius || ""}
            onChange={(value) => handleJsonFormChange("border_radius", value)}
            placeholder="4"
            helpText="Border radius in pixels (0-20)"
            autoComplete="off"
          />
        </BlockStack>
      );
    }

    return null;
  };

  const renderBannerCard = (banner: PromoBanner) => {
    const timerTypeDisplay = {
      daily: "Daily Reset",
      fixed: "Fixed Countdown",
      none: "No Timer",
    };

    const scheduleInfo =
      banner.startDate && banner.endDate
        ? `${new Date(banner.startDate).toLocaleDateString("en-US", { timeZone: LA_TIMEZONE })} - ${new Date(banner.endDate).toLocaleDateString("en-US", { timeZone: LA_TIMEZONE })}`
        : null;

    return (
      <Card key={banner.id}>
        <Box padding="400">
          <BlockStack gap="400">
            <InlineStack align="space-between" blockAlign="start">
              <InlineStack gap="300" blockAlign="start">
                <Checkbox
                  label=""
                  checked={selectedBanners.has(banner.id)}
                  onChange={(checked) =>
                    handleBannerSelection(banner.id, checked)
                  }
                />
                <BlockStack gap="200">
                  <InlineStack gap="300" blockAlign="center" wrap>
                    <Text variant="headingMd" as="h3">
                      {banner.displayName}
                    </Text>
                    {banner.isActive && (
                      <Badge tone="success">Active in Theme</Badge>
                    )}
                  </InlineStack>
                  {banner.mainText && (
                    <Text variant="bodySm" as="p" tone="subdued">
                      {banner.mainText}
                    </Text>
                  )}
                </BlockStack>
              </InlineStack>
              <InlineStack gap="200" wrap>
                <Button
                  size="slim"
                  tone={banner.isActive ? "critical" : "success"}
                  onClick={() => handleToggleActive(banner.id)}
                  disabled={isSubmitting}
                >
                  {banner.isActive ? "Deactivate" : "Activate"}
                </Button>
                <Button size="slim" onClick={() => handleEdit(banner.id)}>
                  Edit
                </Button>
                <Button
                  size="slim"
                  tone="critical"
                  onClick={() => handleDelete(banner.id)}
                  disabled={isSubmitting}
                >
                  Delete
                </Button>
              </InlineStack>
            </InlineStack>

            <Divider />

            <InlineStack gap="400" wrap>
              <BlockStack gap="100">
                <Text variant="bodySm" as="span" tone="subdued">
                  Timer Type
                </Text>
                <Text variant="bodyMd" as="span" fontWeight="medium">
                  {timerTypeDisplay[
                    banner.timerType as keyof typeof timerTypeDisplay
                  ] || "Unknown"}
                </Text>
              </BlockStack>

              {scheduleInfo && (
                <BlockStack gap="100">
                  <Text variant="bodySm" as="span" tone="subdued">
                    Schedule
                  </Text>
                  <Text variant="bodyMd" as="span" fontWeight="medium">
                    {scheduleInfo}
                  </Text>
                </BlockStack>
              )}

              <BlockStack gap="100">
                <Text variant="bodySm" as="span" tone="subdued">
                  Handle
                </Text>
                <Text variant="bodyMd" as="span" fontWeight="medium">
                  {banner.handle}
                </Text>
              </BlockStack>
            </InlineStack>
          </BlockStack>
        </Box>
      </Card>
    );
  };

  return (
    <Page
      backAction={{ url: "/app/setup" }}
      title="Promo Banner Timer"
      subtitle="Create promotional banners with countdown timers and advanced targeting"
      primaryAction={{
        content: "Create Banner",
        onAction: handleCreateBanner,
      }}
      secondaryActions={[
        {
          content: "View Analytics",
          url: "/app/setup/promo-banners/stats",
        },
        ...(inactiveBanners.length > 0
          ? [
              {
                content: `Activate All Inactive (${inactiveBanners.length})`,
                onAction: handleActivateAll,
                loading: isSubmitting,
                disabled: isSubmitting,
              },
            ]
          : []),
      ]}
    >
      <BlockStack gap="500">
        {metafieldError && (
          <Banner title="Metafield Setup Required" tone="critical">
            <BlockStack gap="300">
              <Text as="p">
                The active banners metafield could not be created automatically:
                {metafieldError}
              </Text>
              <Button onClick={handleCreateMetafield} size="slim">
                Create Metafield Now
              </Button>
            </BlockStack>
          </Banner>
        )}

        <Layout>
          <Layout.Section>
            <BlockStack gap="500">
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="200">
                        <InlineStack gap="200" align="start">
                          <Text as="span">
                            <Icon source={NotificationIcon} />
                          </Text>
                          <Text variant="headingMd" as="h2">
                            Banner Management
                          </Text>
                        </InlineStack>
                        <Text variant="bodyMd" as="p" tone="subdued">
                          Create and manage promotional banners with countdown
                          timers, advanced targeting, and flexible scheduling
                        </Text>
                      </BlockStack>
                      <Badge
                        tone={banners.length > 0 ? "success" : "attention"}
                      >
                        {banners.length > 0
                          ? `${banners.length} Banner${banners.length !== 1 ? "s" : ""}`
                          : "Not Configured"}
                      </Badge>
                    </InlineStack>

                    <Divider />

                    <BlockStack gap="200">
                      <Text variant="headingSm" as="h3">
                        Quick Start
                      </Text>
                      <List type="number">
                        <List.Item>
                          Click "Create Banner" to open Shopify's metaobject
                          editor
                        </List.Item>
                        <List.Item>
                          Configure your banner settings, targeting, and styling
                        </List.Item>
                        <List.Item>
                          Activate banners below to make them appear in your
                          theme
                        </List.Item>
                        <List.Item>
                          Add the "Promo Banner Timer" block to your theme
                          (active banners appear automatically)
                        </List.Item>
                      </List>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              {banners.length === 0 ? (
                <Card>
                  <Box padding="600">
                    <EmptyState
                      heading="No banners yet"
                      image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                    >
                      <Text as="p" tone="subdued">
                        Create your first promotional banner to get started.
                        Banners support countdown timers, advanced targeting,
                        and flexible scheduling.
                      </Text>
                      <Box paddingBlockStart="400">
                        <Button variant="primary" onClick={handleCreateBanner}>
                          Create Your First Banner
                        </Button>
                      </Box>
                    </EmptyState>
                  </Box>
                </Card>
              ) : (
                <BlockStack gap="500">
                  <BlockStack gap="400">
                    <InlineStack align="space-between" blockAlign="center">
                      <BlockStack gap="200">
                        <Text variant="headingLg" as="h2">
                          All Banners
                        </Text>
                        <InlineStack gap="200" blockAlign="center">
                          <Badge tone="info">{`${banners.length} total`}</Badge>
                          {activeBanners.length > 0 && (
                            <Badge tone="success">
                              {`${activeBanners.length} active`}
                            </Badge>
                          )}
                          {inactiveBanners.length > 0 && (
                            <Badge tone="attention">
                              {`${inactiveBanners.length} inactive`}
                            </Badge>
                          )}
                        </InlineStack>
                      </BlockStack>
                      {banners.length > 0 && (
                        <InlineStack gap="200">
                          <Checkbox
                            label="Select all"
                            checked={isAllSelected}
                            onChange={handleSelectAll}
                          />
                          {hasSelection && (
                            <>
                              <Button
                                size="slim"
                                onClick={handleBulkActivate}
                                disabled={isSubmitting}
                                loading={isSubmitting}
                              >
                                Activate ({selectedBanners.size.toString()})
                              </Button>
                              <Button
                                size="slim"
                                onClick={handleBulkDeactivate}
                                disabled={isSubmitting}
                                loading={isSubmitting}
                                tone="critical"
                              >
                                Deactivate ({selectedBanners.size.toString()})
                              </Button>
                            </>
                          )}
                        </InlineStack>
                      )}
                    </InlineStack>

                    {inactiveBanners.length > 0 && (
                      <Banner tone="info">
                        <Text as="p">
                          <strong>Tip:</strong> Activate banners to make them
                          appear in your theme. Only activated banners will show
                          in the promo banner carousel.
                        </Text>
                      </Banner>
                    )}

                    <BlockStack gap="300">
                      {banners.map((banner) => renderBannerCard(banner))}
                    </BlockStack>
                  </BlockStack>
                </BlockStack>
              )}

              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="200">
                        <Text variant="headingMd" as="h3">
                          Metaobject Definition
                        </Text>
                        <Text variant="bodySm" as="p" tone="subdued">
                          Shopify metaobject definition for promo banner
                          configuration: <code>promo_banner_config</code>
                        </Text>
                      </BlockStack>
                      <Badge tone={hasDefinition ? "success" : "attention"}>
                        {hasDefinition ? "Configured" : "Not Created"}
                      </Badge>
                    </InlineStack>

                    <Divider />

                    {hasDefinition ? (
                      <BlockStack gap="300">
                        <Text variant="bodySm" as="p" tone="subdued">
                          The Promo Banner Config metaobject definition is set
                          up and ready. You can now create promotional banners.
                        </Text>
                        {marketHandles.length > 0 && (
                          <Text variant="bodySm" as="p" tone="subdued">
                            Available markets: {marketHandles.join(", ")}
                          </Text>
                        )}
                        <Button
                          size="slim"
                          onClick={handleRefreshDefinition}
                          disabled={isSubmitting}
                          loading={isSubmitting}
                          tone="critical"
                        >
                          Refresh Definition
                        </Button>
                      </BlockStack>
                    ) : (
                      <BlockStack gap="300">
                        <Banner tone="warning">
                          <Text as="p">
                            The metaobject definition has not been created yet.
                            You need to create it before you can start creating
                            promotional banners.
                          </Text>
                        </Banner>
                        {marketHandles.length > 0 && (
                          <Text variant="bodySm" as="p" tone="subdued">
                            Available markets will be added as options:{" "}
                            {marketHandles.join(", ")}
                          </Text>
                        )}
                        <Button
                          size="slim"
                          onClick={handleCreateDefinition}
                          disabled={isSubmitting}
                          loading={isSubmitting}
                        >
                          Create Metaobject Definition
                        </Button>
                      </BlockStack>
                    )}
                  </BlockStack>
                </Box>
              </Card>

              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="200">
                        <Text variant="headingMd" as="h3">
                          JSON Field Format Guide
                        </Text>
                        <Text variant="bodySm" as="p" tone="subdued">
                          Some fields use JSON format to stay within Shopify's
                          40-field limit. Use these exact formats:
                        </Text>
                      </BlockStack>
                      <Button
                        size="slim"
                        onClick={() => setJsonGeneratorModal(true)}
                      >
                        Generate JSON
                      </Button>
                    </InlineStack>

                    <Divider />

                    <BlockStack gap="400">
                      <BlockStack gap="200">
                        <Text variant="headingSm" as="h4">
                          Banner Styling
                        </Text>
                        <Box
                          padding="300"
                          background="bg-surface-secondary"
                          borderRadius="200"
                        >
                          <pre
                            style={{
                              margin: 0,
                              fontSize: "12px",
                              fontFamily: "monospace",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {`{
  "background_color": "#000000",
  "text_color": "#ffffff",
  "banner_height": 50,
  "font_size_desktop": 16,
  "font_size_mobile": 14
}`}
                          </pre>
                        </Box>
                        <Text variant="bodySm" as="p" tone="subdued">
                          All fields are optional. Use hex colors for color
                          fields.
                        </Text>
                      </BlockStack>

                      <BlockStack gap="200">
                        <Text variant="headingSm" as="h4">
                          CTA Button Styling
                        </Text>
                        <Box
                          padding="300"
                          background="bg-surface-secondary"
                          borderRadius="200"
                        >
                          <pre
                            style={{
                              margin: 0,
                              fontSize: "12px",
                              fontFamily: "monospace",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {`{
  "background_color": "#ffffff",
  "text_color": "#000000",
  "border_color": "transparent",
  "border_width": 0,
  "border_style": "solid",
  "border_radius": 3,
  "padding_vertical": 6,
  "padding_horizontal": 12,
  "font_weight": "600",
  "font_size": 16
}`}
                          </pre>
                        </Box>
                        <Text variant="bodySm" as="p" tone="subdued">
                          Border style options: solid, dashed, dotted, double,
                          groove, ridge, inset, outset, none. Font weight: 400,
                          500, 600, 700, or 800.
                        </Text>
                      </BlockStack>

                      <BlockStack gap="200">
                        <Text variant="headingSm" as="h4">
                          Timer Card Styling
                        </Text>
                        <Box
                          padding="300"
                          background="bg-surface-secondary"
                          borderRadius="200"
                        >
                          <pre
                            style={{
                              margin: 0,
                              fontSize: "12px",
                              fontFamily: "monospace",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {`{
  "background_color": "rgba(255, 255, 255, 0.15)",
  "text_color": "inherit",
  "border_radius": 4
}`}
                          </pre>
                        </Box>
                        <Text variant="bodySm" as="p" tone="subdued">
                          Only used with "cards" timer preset. All fields are
                          optional.
                        </Text>
                      </BlockStack>
                    </BlockStack>
                  </BlockStack>
                </Box>
              </Card>

              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="200">
                        <Text variant="headingMd" as="h3">
                          Active Banners Metafield
                        </Text>
                        <Text variant="bodySm" as="p" tone="subdued">
                          Shop metafield that stores the list of active banner
                          handles: <code>tmr_app.active_promo_banners</code>
                        </Text>
                      </BlockStack>
                      <Badge tone={metafieldExists ? "success" : "attention"}>
                        {metafieldExists ? "Configured" : "Not Created"}
                      </Badge>
                    </InlineStack>

                    <Divider />

                    {metafieldExists ? (
                      <BlockStack gap="300">
                        <BlockStack gap="200">
                          <Text variant="bodySm" as="span" fontWeight="medium">
                            Active Banner Handles ({activeBannerHandles.length})
                          </Text>
                          {activeBannerHandles.length > 0 ? (
                            <Box
                              padding="300"
                              background="bg-surface-secondary"
                              borderRadius="200"
                            >
                              <Text variant="bodySm" as="p">
                                <code>
                                  {activeBannerHandles.length > 0
                                    ? activeBannerHandles.join(", ")
                                    : "No active banners"}
                                </code>
                              </Text>
                            </Box>
                          ) : (
                            <Text variant="bodySm" as="p" tone="subdued">
                              No banners are currently active. Activate banners
                              below to add them to this metafield.
                            </Text>
                          )}
                        </BlockStack>

                        {metafieldId && (
                          <InlineStack gap="200">
                            <Button
                              size="slim"
                              onClick={handleViewMetafield}
                              variant="plain"
                            >
                              View in Shopify Admin
                            </Button>
                          </InlineStack>
                        )}
                      </BlockStack>
                    ) : (
                      <BlockStack gap="300">
                        <Banner tone="warning">
                          <Text as="p">
                            The active banners metafield has not been created
                            yet. It will be created automatically when you
                            activate your first banner, or you can create it
                            now.
                          </Text>
                        </Banner>
                        <Button
                          size="slim"
                          onClick={handleCreateMetafield}
                          disabled={isSubmitting}
                          loading={isSubmitting}
                        >
                          Create Metafield Now
                        </Button>
                      </BlockStack>
                    )}
                  </BlockStack>
                </Box>
              </Card>
            </BlockStack>
          </Layout.Section>

          <Layout.Section variant="oneThird">
            <BlockStack gap="500">
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">
                      Key Features
                    </Text>
                    <List type="bullet">
                      <List.Item>Countdown timers (daily or fixed)</List.Item>
                      <List.Item>
                        Advanced targeting (page, customer, market, device)
                      </List.Item>
                      <List.Item>Flexible scheduling</List.Item>
                      <List.Item>Rich text formatting</List.Item>
                      <List.Item>Dismissible banners</List.Item>
                      <List.Item>Call-to-action buttons</List.Item>
                      <List.Item>Full style customization</List.Item>
                    </List>
                  </BlockStack>
                </Box>
              </Card>

              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">
                      Timer Types
                    </Text>
                    <Text as="p" tone="subdued" variant="bodySm">
                      Choose the timer behavior that fits your campaign:
                    </Text>
                    <List type="bullet">
                      <List.Item>
                        <strong>Daily Reset:</strong> Resets at midnight Los Angeles time
                      </List.Item>
                      <List.Item>
                        <strong>Fixed Date:</strong> Countdown to specific end
                        date/time
                      </List.Item>
                      <List.Item>
                        <strong>No Timer:</strong> Display without countdown
                      </List.Item>
                    </List>
                  </BlockStack>
                </Box>
              </Card>

              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text variant="headingMd" as="h3">
                      Targeting Options
                    </Text>
                    <Text as="p" tone="subdued" variant="bodySm">
                      Control exactly where and when banners appear:
                    </Text>
                    <List type="bullet">
                      <List.Item>
                        <strong>Page:</strong> Specific page types
                      </List.Item>
                      <List.Item>
                        <strong>Customer:</strong> Logged in/out or tags
                      </List.Item>
                      <List.Item>
                        <strong>Market:</strong> Specific markets/languages
                      </List.Item>
                      <List.Item>
                        <strong>Device:</strong> Mobile, desktop, or both
                      </List.Item>
                    </List>
                  </BlockStack>
                </Box>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>

      <Modal
        open={deleteModalActive}
        onClose={() => setDeleteModalActive(false)}
        title="Delete banner?"
        primaryAction={{
          content: "Delete",
          destructive: true,
          onAction: confirmDelete,
          loading: isSubmitting,
          disabled: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setDeleteModalActive(false),
            disabled: isSubmitting,
          },
        ]}
      >
        <Modal.Section>
          <Text as="p">
            This action cannot be undone. The banner will be permanently deleted
            and removed from your active banners list.
          </Text>
        </Modal.Section>
      </Modal>

      <Modal
        open={refreshModalActive}
        onClose={() => setRefreshModalActive(false)}
        title="Refresh Metaobject Definition?"
        primaryAction={{
          content: "Refresh Definition",
          destructive: true,
          onAction: confirmRefreshDefinition,
          loading: isSubmitting,
          disabled: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setRefreshModalActive(false),
            disabled: isSubmitting,
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="300">
            <Banner tone="critical">
              <Text as="p" fontWeight="semibold">
                Warning: This will delete all existing promotional banners!
              </Text>
            </Banner>
            <Text as="p">
              Refreshing the metaobject definition requires deleting and
              recreating it. This will permanently delete all existing promo
              banner configurations. You will need to recreate all banners after
              refreshing.
            </Text>
            {marketHandles.length > 0 && (
              <Text variant="bodySm" as="p" tone="subdued">
                Available markets that will be added: {marketHandles.join(", ")}
              </Text>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>

      <Modal
        open={jsonGeneratorModal}
        onClose={handleCloseJsonGenerator}
        title="Generate JSON for Styling Fields"
        primaryAction={{
          content: "Generate JSON",
          onAction: generateJson,
          disabled: Object.keys(jsonFormData).length === 0,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: handleCloseJsonGenerator,
          },
        ]}
      >
        <Modal.Section>
          <BlockStack gap="500">
            <Select
              label="Select JSON Field Type"
              options={[
                { label: "Banner Styling", value: "banner_styling" },
                { label: "CTA Button Styling", value: "cta_styling" },
                {
                  label: "Timer Card Styling",
                  value: "timer_card_styling",
                },
              ]}
              value={jsonType}
              onChange={handleJsonTypeChange}
            />

            <Divider />

            {renderJsonFormFields()}

            {generatedJson && (
              <>
                <Divider />
                <BlockStack gap="300">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingSm" as="h3">
                      Generated JSON
                    </Text>
                    <Button
                      size="slim"
                      onClick={handleCopyJson}
                      variant="primary"
                    >
                      Copy to Clipboard
                    </Button>
                  </InlineStack>
                  <Box
                    padding="300"
                    background="bg-surface-secondary"
                    borderRadius="200"
                  >
                    <pre
                      style={{
                        margin: 0,
                        fontSize: "12px",
                        fontFamily: "monospace",
                        whiteSpace: "pre-wrap",
                        overflow: "auto",
                        maxHeight: "300px",
                      }}
                    >
                      {generatedJson}
                    </pre>
                  </Box>
                  <Text variant="bodySm" as="p" tone="subdued">
                    Copy this JSON and paste it into the corresponding field in
                    the metaobject editor.
                  </Text>
                </BlockStack>
              </>
            )}
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
