import { json, type LoaderFunctionArgs } from "@remix-run/node";
import {
  useLoaderData,
  useNavigate,
  useNavigation,
  useSearchParams,
} from "@remix-run/react";
import {
  BlockStack,
  Box,
  Card,
  DataTable,
  InlineStack,
  Layout,
  Page,
  Select,
  Text,
} from "@shopify/polaris";
import { useCallback, useMemo, useState } from "react";
import db from "~/db.server";
import { PROMO_BANNER_METAOBJECTS_QUERY } from "~/graphql/admin/promoBannerMetaobjectQuery";
import { useAppBridgeLoading } from "~/hooks/useAppBridgeLoading";
import { authenticate } from "~/shopify.server";

interface BannerStats {
  bannerId: string;
  bannerName: string;
  views: number;
  clicks: number;
  dismissals: number;
  clickThroughRate: number;
  dismissalRate: number;
}

interface MarketStats {
  market: string;
  views: number;
  clicks: number;
  dismissals: number;
}

interface TimeRangeStats {
  views: number;
  clicks: number;
  dismissals: number;
}

interface LoaderData {
  overallStats: {
    totalViews: number;
    totalClicks: number;
    totalDismissals: number;
    overallCTR: number;
    overallDismissalRate: number;
  };
  bannerStats: BannerStats[];
  marketStats: MarketStats[];
  timeRangeStats: {
    today: TimeRangeStats;
    week: TimeRangeStats;
    month: TimeRangeStats;
    allTime: TimeRangeStats;
  };
  banners: Array<{
    id: string;
    handle: string;
    displayName: string;
  }>;
}

const LA_TIMEZONE = "America/Los_Angeles";

function getDateInLATimezone(date: Date = new Date()): Date {
  const dateStr = date.toLocaleString("en-US", { timeZone: LA_TIMEZONE });
  return new Date(dateStr);
}

function getStartOfDayInLA(): Date {
  const nowInLA = getDateInLATimezone();
  const startOfDayInLA = new Date(nowInLA);
  startOfDayInLA.setHours(0, 0, 0, 0);

  const now = new Date();
  const offsetMs = now.getTime() - nowInLA.getTime();
  return new Date(startOfDayInLA.getTime() + offsetMs);
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const timeRange = url.searchParams.get("timeRange") || "allTime";

  const now = new Date();
  let dateFilter: { gte: Date } | undefined = undefined;

  if (timeRange === "today") {
    const todayStart = getStartOfDayInLA();
    dateFilter = { gte: todayStart };
  } else if (timeRange === "week") {
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 7);
    dateFilter = { gte: weekStart };
  } else if (timeRange === "month") {
    const monthStart = new Date(now);
    monthStart.setMonth(now.getMonth() - 1);
    dateFilter = { gte: monthStart };
  }

  const whereClause = {
    shop: session.shop,
    ...(dateFilter && { createdAt: dateFilter }),
  };

  const [allTracking, bannersResponse] = await Promise.all([
    db.promoBannerTracking.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
    }),
    admin.graphql(PROMO_BANNER_METAOBJECTS_QUERY, {
      variables: {
        type: "promo_banner_config",
        first: 50,
      },
    }),
  ]);

  const bannersData = await bannersResponse.json();
  const banners =
    bannersData.data?.metaobjects?.edges?.map((edge: any) => ({
      id: edge.node.id,
      handle: edge.node.handle,
      displayName: edge.node.displayName,
    })) || [];

  const bannerMap = new Map(banners.map((b) => [b.handle, b.displayName]));

  const overallStats = {
    totalViews: allTracking.filter((t) => t.eventType === "VIEW").length,
    totalClicks: allTracking.filter((t) => t.eventType === "CLICK").length,
    totalDismissals: allTracking.filter((t) => t.eventType === "DISMISS")
      .length,
  };

  const overallCTR =
    overallStats.totalViews > 0
      ? (overallStats.totalClicks / overallStats.totalViews) * 100
      : 0;
  const overallDismissalRate =
    overallStats.totalViews > 0
      ? (overallStats.totalDismissals / overallStats.totalViews) * 100
      : 0;

  const bannerStatsMap = new Map<string, BannerStats>();

  allTracking.forEach((track) => {
    const bannerName = bannerMap.get(track.bannerId) || track.bannerId;
    if (!bannerStatsMap.has(track.bannerId)) {
      bannerStatsMap.set(track.bannerId, {
        bannerId: track.bannerId,
        bannerName,
        views: 0,
        clicks: 0,
        dismissals: 0,
        clickThroughRate: 0,
        dismissalRate: 0,
      });
    }

    const stats = bannerStatsMap.get(track.bannerId)!;
    if (track.eventType === "VIEW") stats.views++;
    if (track.eventType === "CLICK") stats.clicks++;
    if (track.eventType === "DISMISS") stats.dismissals++;
  });

  const bannerStats: BannerStats[] = Array.from(bannerStatsMap.values()).map(
    (stats) => ({
      ...stats,
      clickThroughRate:
        stats.views > 0 ? (stats.clicks / stats.views) * 100 : 0,
      dismissalRate:
        stats.views > 0 ? (stats.dismissals / stats.views) * 100 : 0,
    }),
  );

  bannerStats.sort((a, b) => b.views - a.views);

  const marketStatsMap = new Map<string, MarketStats>();

  allTracking.forEach((track) => {
    if (!marketStatsMap.has(track.market)) {
      marketStatsMap.set(track.market, {
        market: track.market,
        views: 0,
        clicks: 0,
        dismissals: 0,
      });
    }

    const stats = marketStatsMap.get(track.market)!;
    if (track.eventType === "VIEW") stats.views++;
    if (track.eventType === "CLICK") stats.clicks++;
    if (track.eventType === "DISMISS") stats.dismissals++;
  });

  const marketStats: MarketStats[] = Array.from(marketStatsMap.values()).sort(
    (a, b) => b.views - a.views,
  );

  const todayStart = getStartOfDayInLA();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);
  const monthStart = new Date(now);
  monthStart.setMonth(now.getMonth() - 1);

  const getTimeRangeStats = (startDate: Date | null): TimeRangeStats => {
    const filtered = allTracking.filter(
      (t) => !startDate || t.createdAt >= startDate,
    );
    return {
      views: filtered.filter((t) => t.eventType === "VIEW").length,
      clicks: filtered.filter((t) => t.eventType === "CLICK").length,
      dismissals: filtered.filter((t) => t.eventType === "DISMISS").length,
    };
  };

  const timeRangeStats = {
    today: getTimeRangeStats(todayStart),
    week: getTimeRangeStats(weekStart),
    month: getTimeRangeStats(monthStart),
    allTime: getTimeRangeStats(null),
  };

  return json({
    overallStats: {
      ...overallStats,
      overallCTR,
      overallDismissalRate,
    },
    bannerStats,
    marketStats,
    timeRangeStats,
    banners,
  });
}

export default function PromoBannerStats() {
  const { overallStats, bannerStats, marketStats, timeRangeStats } =
    useLoaderData<LoaderData>();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [timeRange, setTimeRange] = useState(
    searchParams.get("timeRange") || "allTime",
  );

  const isLoading = navigation.state === "loading";
  useAppBridgeLoading(isLoading);

  const currentTimeRangeStats = useMemo(() => {
    return timeRangeStats[timeRange as keyof typeof timeRangeStats];
  }, [timeRange, timeRangeStats]);

  const handleTimeRangeChange = useCallback(
    (value: string) => {
      const params = new URLSearchParams(window.location.search);
      params.set("timeRange", value);
      navigate(`?${params.toString()}`);
    },
    [navigate],
  );

  const bannerTableRows = useMemo(() => {
    return bannerStats.map((stat) => [
      stat.bannerName,
      stat.bannerId,
      stat.views.toLocaleString(),
      stat.clicks.toLocaleString(),
      stat.dismissals.toLocaleString(),
      `${stat.clickThroughRate.toFixed(2)}%`,
      `${stat.dismissalRate.toFixed(2)}%`,
    ]);
  }, [bannerStats]);

  const marketTableRows = useMemo(() => {
    return marketStats.map((stat) => [
      stat.market,
      stat.views.toLocaleString(),
      stat.clicks.toLocaleString(),
      stat.dismissals.toLocaleString(),
      stat.views > 0
        ? `${((stat.clicks / stat.views) * 100).toFixed(2)}%`
        : "0%",
    ]);
  }, [marketStats]);

  return (
    <Page
      backAction={{ url: "/app/setup/promo-banners" }}
      title="Promo Banner Analytics"
      subtitle="Track banner performance, engagement, and conversion metrics"
    >
      <Layout>
        <Layout.Section>
          <BlockStack gap="500">
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <InlineStack align="space-between" blockAlign="center">
                    <Text variant="headingMd" as="h2">
                      Time Range
                    </Text>
                    <Select
                      label=""
                      options={[
                        { label: "Today", value: "today" },
                        { label: "Last 7 Days", value: "week" },
                        { label: "Last 30 Days", value: "month" },
                        { label: "All Time", value: "allTime" },
                      ]}
                      value={timeRange}
                      onChange={handleTimeRangeChange}
                    />
                  </InlineStack>

                  <InlineStack gap="400" wrap>
                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Total Views
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.views.toLocaleString()}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Total Clicks
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.clicks.toLocaleString()}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Total Dismissals
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.dismissals.toLocaleString()}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Click-Through Rate
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.views > 0
                            ? `${(
                              (currentTimeRangeStats.clicks /
                                currentTimeRangeStats.views) *
                              100
                            ).toFixed(2)}%`
                            : "0%"}
                        </Text>
                      </BlockStack>
                    </Card>

                    <Card padding="400">
                      <BlockStack gap="200">
                        <Text variant="bodySm" as="span" tone="subdued">
                          Dismissal Rate
                        </Text>
                        <Text variant="headingLg" as="span">
                          {currentTimeRangeStats.views > 0
                            ? `${(
                              (currentTimeRangeStats.dismissals /
                                currentTimeRangeStats.views) *
                              100
                            ).toFixed(2)}%`
                            : "0%"}
                        </Text>
                      </BlockStack>
                    </Card>
                  </InlineStack>
                </BlockStack>
              </Box>
            </Card>

            {bannerStats.length > 0 ? (
              <Card>
                <Box padding="400">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">
                      Banner Performance
                    </Text>
                    <DataTable
                      columnContentTypes={[
                        "text",
                        "text",
                        "numeric",
                        "numeric",
                        "numeric",
                        "numeric",
                        "numeric",
                      ]}
                      headings={[
                        "Banner Name",
                        "Handle",
                        "Views",
                        "Clicks",
                        "Dismissals",
                        "CTR",
                        "Dismissal Rate",
                      ]}
                      rows={bannerTableRows}
                    />
                  </BlockStack>
                </Box>
              </Card>
            ) : (
              <Card>
                <Box padding="600">
                  <BlockStack gap="300" align="center">
                    <Text variant="headingMd" as="h2">
                      No Tracking Data
                    </Text>
                    <Text as="p" tone="subdued" alignment="center">
                      No banner tracking data found for the selected time range.
                      Banners need to be active and displayed to users to
                      generate tracking data.
                    </Text>
                  </BlockStack>
                </Box>
              </Card>
            )}

            {marketStats.length > 0 && (
              <Card>
                <Box padding="400">
                  <BlockStack gap="400">
                    <Text variant="headingMd" as="h2">
                      Performance by Market
                    </Text>
                    <DataTable
                      columnContentTypes={[
                        "text",
                        "numeric",
                        "numeric",
                        "numeric",
                        "numeric",
                      ]}
                      headings={[
                        "Market",
                        "Views",
                        "Clicks",
                        "Dismissals",
                        "CTR",
                      ]}
                      rows={marketTableRows}
                    />
                  </BlockStack>
                </Box>
              </Card>
            )}

            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text variant="headingMd" as="h2">
                    Time Range Comparison
                  </Text>
                  <DataTable
                    columnContentTypes={[
                      "text",
                      "numeric",
                      "numeric",
                      "numeric",
                      "numeric",
                    ]}
                    headings={[
                      "Period",
                      "Views",
                      "Clicks",
                      "Dismissals",
                      "CTR",
                    ]}
                    rows={[
                      [
                        "Today",
                        timeRangeStats.today.views.toLocaleString(),
                        timeRangeStats.today.clicks.toLocaleString(),
                        timeRangeStats.today.dismissals.toLocaleString(),
                        timeRangeStats.today.views > 0
                          ? `${(
                            (timeRangeStats.today.clicks /
                              timeRangeStats.today.views) *
                            100
                          ).toFixed(2)}%`
                          : "0%",
                      ],
                      [
                        "Last 7 Days",
                        timeRangeStats.week.views.toLocaleString(),
                        timeRangeStats.week.clicks.toLocaleString(),
                        timeRangeStats.week.dismissals.toLocaleString(),
                        timeRangeStats.week.views > 0
                          ? `${(
                            (timeRangeStats.week.clicks /
                              timeRangeStats.week.views) *
                            100
                          ).toFixed(2)}%`
                          : "0%",
                      ],
                      [
                        "Last 30 Days",
                        timeRangeStats.month.views.toLocaleString(),
                        timeRangeStats.month.clicks.toLocaleString(),
                        timeRangeStats.month.dismissals.toLocaleString(),
                        timeRangeStats.month.views > 0
                          ? `${(
                            (timeRangeStats.month.clicks /
                              timeRangeStats.month.views) *
                            100
                          ).toFixed(2)}%`
                          : "0%",
                      ],
                      [
                        "All Time",
                        timeRangeStats.allTime.views.toLocaleString(),
                        timeRangeStats.allTime.clicks.toLocaleString(),
                        timeRangeStats.allTime.dismissals.toLocaleString(),
                        timeRangeStats.allTime.views > 0
                          ? `${(
                            (timeRangeStats.allTime.clicks /
                              timeRangeStats.allTime.views) *
                            100
                          ).toFixed(2)}%`
                          : "0%",
                      ],
                    ]}
                  />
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
                    Understanding Metrics
                  </Text>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Views
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Number of times banners were displayed to users (one per
                      session per banner).
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Clicks
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Number of times users clicked the CTA button in banners.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Dismissals
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Number of times users closed dismissible banners.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      CTR (Click-Through Rate)
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Percentage of views that resulted in clicks. Higher CTR
                      indicates more engaging banners.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p" fontWeight="medium">
                      Dismissal Rate
                    </Text>
                    <Text variant="bodySm" as="p" tone="subdued">
                      Percentage of views that resulted in dismissals. Lower
                      dismissal rate indicates better banner acceptance.
                    </Text>
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>

            <Card>
              <Box padding="400">
                <BlockStack gap="300">
                  <Text variant="headingMd" as="h3">
                    Tips for Better Performance
                  </Text>
                  <BlockStack gap="200">
                    <Text variant="bodySm" as="p">
                      • Monitor CTR to identify which banners resonate with
                      users
                    </Text>
                    <Text variant="bodySm" as="p">
                      • High dismissal rates may indicate banner fatigue or
                      irrelevant messaging
                    </Text>
                    <Text variant="bodySm" as="p">
                      • Compare performance across markets to optimize targeting
                    </Text>
                    <Text variant="bodySm" as="p">
                      • Test different banner designs and messaging to improve
                      engagement
                    </Text>
                    <Text variant="bodySm" as="p">
                      • Use scheduling to show banners at optimal times
                    </Text>
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>
          </BlockStack>
        </Layout.Section>
      </Layout>
    </Page>
  );
}
