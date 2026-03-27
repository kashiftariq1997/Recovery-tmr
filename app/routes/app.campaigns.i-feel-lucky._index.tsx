import { Page, Text, BlockStack, Card, Button, Badge, Banner, InlineStack, EmptyState, Popover, DatePicker, Grid, Box, Tabs, ResourceList, Avatar, Divider, Pagination, TextField, InlineGrid } from "@shopify/polaris";
import { useLoaderData, useNavigation, useNavigate } from "@remix-run/react";
import { type LoaderFunctionArgs } from "@remix-run/node";
import { CalendarIcon, PersonIcon, SearchIcon } from "@shopify/polaris-icons";
import React, { useState, useCallback, useRef, useEffect } from "react";
import db from "../db.server";
import { authenticate } from "../shopify.server";
import { DateTime } from "luxon";

/**
 * Handle React useLayoutEffect SSR warnings with useEffect
 * This follows the recommendation from React team for handling useLayoutEffect in SSR
 */
React.useLayoutEffect = React.useEffect;

interface GroupedApplication {
  email: string;
  applications: Array<{
    id: string;
    email: string;
    customerId: string | null;
    productId: string;
    variantId: string;
    isWinner: boolean;
    status: string;
    createdAt: Date | string;
    wonAt: Date | string | null;
    formBody: unknown;
  }>;
  isLoggedIn: boolean;
  winnerCount: number;
  totalApplications: number;
  latestApplication: Date | string;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const { searchParams } = new URL(request.url);

  const date = DateTime.now();
  const dateParam = searchParams.get('date');
  const selectedDate = dateParam ? DateTime.fromISO(dateParam) : date;

  const pageNumber = parseInt(searchParams.get('page') || '1', 10);
  const pageSize = parseInt(searchParams.get('pageSize') || '10', 10);
  const tabParam = searchParams.get('tab') || '0';
  const selectedTab = parseInt(tabParam, 10);
  const emailSearch = searchParams.get('search') || '';

  try {
    const startOfDay = selectedDate.startOf('day').toJSDate();
    const endOfDay = selectedDate.endOf('day').toJSDate();

    // Get all applications for the selected date
    const [applications, total] = await Promise.all([
      db.luckyDraw.findMany({
        where: {
          shop: session.shop,
          createdAt: {
            gte: startOfDay,
            lte: endOfDay
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      }),
      db.luckyDraw.count({
        where: {
          shop: session.shop,
          createdAt: {
            gte: startOfDay,
            lte: endOfDay
          }
        }
      })
    ]);

    // Group applications by email
    const groupedByEmail = applications.reduce((acc, app) => {
      const email = app.email;
      if (!acc[email]) {
        acc[email] = [];
      }
      acc[email].push(app);
      return acc;
    }, {} as Record<string, typeof applications>);

    // Convert to grouped format with additional metadata
    const groupedApplications: GroupedApplication[] = Object.entries(groupedByEmail).map(([email, apps]) => {
      const isLoggedIn = apps.some(app => app.customerId !== null);
      const winnerCount = apps.filter(app => app.isWinner).length;
      const latestApplication = apps.reduce((latest, app) => {
        const appDate = typeof app.createdAt === 'string' ? new Date(app.createdAt) : app.createdAt;
        const latestDate = typeof latest === 'string' ? new Date(latest) : latest;
        return appDate > latestDate ? app.createdAt : latest;
      }, apps[0].createdAt);

      return {
        email,
        applications: apps,
        isLoggedIn,
        winnerCount,
        totalApplications: apps.length,
        latestApplication
      };
    });

    // Separate logged-in users and guests
    const loggedInUsers = groupedApplications.filter(group => group.isLoggedIn);
    const guestUsers = groupedApplications.filter(group => !group.isLoggedIn);

    // Apply email search filter
    const applyEmailFilter = (data: GroupedApplication[]) => {
      if (!emailSearch.trim()) return data;
      return data.filter(group =>
        group.email.toLowerCase().includes(emailSearch.toLowerCase().trim())
      );
    };

    const filteredLoggedInUsers = applyEmailFilter(loggedInUsers);
    const filteredGuestUsers = applyEmailFilter(guestUsers);

    // Get the data for the current tab
    const currentData = selectedTab === 0 ? filteredLoggedInUsers : filteredGuestUsers;
    const currentTotal = selectedTab === 0 ? filteredLoggedInUsers.length : filteredGuestUsers.length;

    // Apply pagination to the current tab's data
    const skip = (pageNumber - 1) * pageSize;
    const paginatedData = currentData.slice(skip, skip + pageSize);

    // Calculate pagination info
    const totalPages = Math.ceil(currentTotal / pageSize);
    const hasPrevious = pageNumber > 1;
    const hasNext = pageNumber < totalPages;

    // Check if there's already a winner for the selected date
    const existingWinnerForDay = await db.luckyDraw.findFirst({
      where: {
        shop: session.shop,
        isWinner: true,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay
        }
      }
    });

    return {
      currentData: paginatedData,
      totalLoggedIn: loggedInUsers.length,
      totalGuests: guestUsers.length,
      filteredLoggedIn: filteredLoggedInUsers.length,
      filteredGuests: filteredGuestUsers.length,
      total,
      date: selectedDate.toISODate() as string,
      pageNumber,
      pageSize,
      totalPages,
      hasPrevious,
      hasNext,
      selectedTab,
      currentTotal,
      existingWinnerForDay,
      emailSearch
    };
  } catch (error) {
    throw new Response(`Failed to load applications: ${error instanceof Error ? error.message : 'Unknown error'}`, { status: 500 });
  }
};

// No action handlers needed for this index page - winner selection is handled on individual application pages

export default function LuckyDrawIndexComponent() {
  const loaderData = useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  const [selectedDate, setSelectedDate] = useState(new Date(loaderData.date));
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [selectedTab, setSelectedTab] = useState(loaderData.selectedTab);
  const [emailSearch, setEmailSearch] = useState(loaderData.emailSearch);
  const [{ month, year }, setDateState] = useState({
    month: selectedDate.getMonth(),
    year: selectedDate.getFullYear(),
  });
  const datePickerRef = useRef<HTMLDivElement>(null);

  const handleMonthChange = useCallback((month: number, year: number) => {
    setDateState({ month, year });
  }, []);

  const handleDateChange = useCallback(({ start }: { start: Date }) => {
    const newDate = start;
    setSelectedDate(newDate);
    setDatePickerVisible(false);

    const formattedDate = DateTime.fromJSDate(newDate).toISODate();
    navigate(`?date=${formattedDate}&page=1&tab=${selectedTab}&search=${encodeURIComponent(emailSearch)}`);
  }, [navigate, selectedTab, emailSearch]);

  const toggleDatePicker = useCallback(() => {
    setDatePickerVisible((prev) => !prev);
  }, []);

  const handleDatePickerClose = useCallback(() => {
    setDatePickerVisible(false);
  }, []);

  const handleTabChange = useCallback((selectedTabIndex: number) => {
    setSelectedTab(selectedTabIndex);
    const formattedDate = DateTime.fromJSDate(selectedDate).toISODate();
    navigate(`?date=${formattedDate}&page=1&tab=${selectedTabIndex}&search=${encodeURIComponent(emailSearch)}`);
  }, [navigate, selectedDate, emailSearch]);

  const handlePageChange = useCallback((direction: 'previous' | 'next') => {
    const newPage = direction === 'next' ? loaderData.pageNumber + 1 : loaderData.pageNumber - 1;
    const formattedDate = DateTime.fromJSDate(selectedDate).toISODate();
    navigate(`?date=${formattedDate}&page=${newPage}&tab=${selectedTab}&search=${encodeURIComponent(emailSearch)}`);
  }, [navigate, selectedDate, selectedTab, loaderData.pageNumber, emailSearch]);

  useEffect(() => {
    if (selectedDate) {
      setDateState({
        month: selectedDate.getMonth(),
        year: selectedDate.getFullYear(),
      });
    }
  }, [selectedDate]);

  const handleViewDetails = useCallback((applicationId: string) => {
    navigate(`/app/campaigns/i-feel-lucky/${applicationId}`);
  }, [navigate]);

  const handleSearchChange = useCallback((value: string) => {
    setEmailSearch(value);
  }, []);

  // Debounced search effect
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (emailSearch !== loaderData.emailSearch) {
        const formattedDate = DateTime.fromJSDate(selectedDate).toISODate();
        navigate(`?date=${formattedDate}&page=1&tab=${selectedTab}&search=${encodeURIComponent(emailSearch)}`);
      }
    }, 500); // 500ms delay

    return () => clearTimeout(timeoutId);
  }, [emailSearch, loaderData.emailSearch, navigate, selectedDate, selectedTab]);

  const handleSearchClear = useCallback(() => {
    setEmailSearch('');
    const formattedDate = DateTime.fromJSDate(selectedDate).toISODate();
    navigate(`?date=${formattedDate}&page=1&tab=${selectedTab}&search=`);
  }, [navigate, selectedDate, selectedTab]);

  const tabs = [
    {
      id: 'logged-in',
      content: `Logged-in Users (${loaderData.emailSearch ? `${loaderData.filteredLoggedIn} of ${loaderData.totalLoggedIn}` : loaderData.totalLoggedIn})`,
      panelID: 'logged-in-panel',
    },
    {
      id: 'guests',
      content: `Guest Users (${loaderData.emailSearch ? `${loaderData.filteredGuests} of ${loaderData.totalGuests}` : loaderData.totalGuests})`,
      panelID: 'guests-panel',
    },
  ];

  const renderApplicationGroup = (group: any) => {
    const latestDate = typeof group.latestApplication === 'string'
      ? new Date(group.latestApplication)
      : group.latestApplication;

    return (
      <Card key={group.email}>
        <BlockStack gap="400">
          {/* Group Header */}
          <InlineStack align="space-between" blockAlign="center">
            <InlineStack gap="400" blockAlign="center">
              <Avatar
                customer
                size="lg"
                name={group.email}
                initials={group.email.substring(0, 2).toUpperCase()}
              />
              <BlockStack gap="200">
                <InlineStack gap="200" align="start" blockAlign="center">
                  <Text as="h3" variant="headingMd" fontWeight="semibold">
                    {group.email}
                  </Text>
                  {group.isLoggedIn && <Badge tone="success" size="small">Registered</Badge>}
                </InlineStack>
                <InlineStack gap="300" align="start">
                  <Text as="p" variant="bodySm" tone="subdued">
                    {group.totalApplications} application{group.totalApplications !== 1 ? 's' : ''}
                  </Text>
                  <Text as="p" variant="bodySm" tone="subdued">
                    Latest: {latestDate.toLocaleDateString()} at {latestDate.toLocaleTimeString()}
                  </Text>
                </InlineStack>
              </BlockStack>
            </InlineStack>

            <InlineStack gap="200">
              {group.winnerCount > 0 && (
                <Badge tone="success" size="large">
                  {`🏆 ${group.winnerCount} Winner${group.winnerCount !== 1 ? 's' : ''}`}
                </Badge>
              )}
            </InlineStack>
          </InlineStack>

          <Divider />

          {/* Applications List */}
          <BlockStack gap="300">
            {group.applications.map((app: any) => {
              const createdAt = typeof app.createdAt === "string" ? new Date(app.createdAt) : app.createdAt;

              return (
                <Card key={app.id} background={app.isWinner ? "bg-surface-success" : "bg-surface-secondary"}>
                  <InlineStack align="space-between" blockAlign="center">
                    <BlockStack gap="300">
                      <InlineStack gap="300" align="start" blockAlign="center">
                        <Text as="span" variant="bodyLg" fontWeight="semibold">
                          Application {app.id.substring(0, 8)}...
                        </Text>
                        {app.isWinner ? (
                          <Badge tone="success" size="large">🏆 Winner</Badge>
                        ) : (
                          <Badge tone="attention">Pending</Badge>
                        )}
                      </InlineStack>

                      <InlineGrid columns={2} gap="300">
                        <Box>
                          <Text as="span" variant="bodySm" tone="subdued">Product ID</Text>
                          <Text as="p" variant="bodyMd" fontWeight="medium">
                            {app.productId.substring(0, 12)}...
                          </Text>
                        </Box>
                        {app.customerId && (
                          <Box>
                            <Text as="span" variant="bodySm" tone="subdued">Customer ID</Text>
                            <Text as="p" variant="bodyMd" fontWeight="medium">
                              {app.customerId.substring(0, 12)}...
                            </Text>
                          </Box>
                        )}
                      </InlineGrid>

                      <Box>
                        <Text as="span" variant="bodySm" tone="subdued">Submitted</Text>
                        <Text as="p" variant="bodyMd" fontWeight="medium">
                          {createdAt.toLocaleDateString()} at {createdAt.toLocaleTimeString()}
                        </Text>
                      </Box>
                    </BlockStack>

                    <Button
                      onClick={() => handleViewDetails(app.id)}
                      disabled={isSubmitting}
                      variant="primary"
                      size="slim"
                      accessibilityLabel={`View details for application ${app.id.substring(0, 8)}`}
                    >
                      View Details
                    </Button>
                  </InlineStack>
                </Card>
              );
            })}
          </BlockStack>
        </BlockStack>
      </Card>
    );
  };

  // No loading state - only button loading states are allowed per coding standards

  return (
    <Page
      title="I Feel Lucky Campaign"
      subtitle={`Applications for ${selectedDate.toLocaleDateString()}`}
      backAction={{ content: 'Back', url: '/app/campaigns' }}
      primaryAction={{
        content: 'Refresh Data',
        onAction: () => navigate(`?date=${DateTime.fromJSDate(selectedDate).toISODate()}&page=1&tab=${selectedTab}&search=${encodeURIComponent(emailSearch)}`),
        loading: isSubmitting
      }}
    >
      {/* Winner Status Banner */}
      {loaderData.existingWinnerForDay && (
        <Banner tone="success" title="🎉 Winner Selected!">
          <InlineStack gap="400" align="space-between" blockAlign="center">
            <BlockStack gap="200">
              <Text variant="bodyMd" as="p">
                A winner has already been selected for {selectedDate.toLocaleDateString()}.
              </Text>
              <Text variant="bodySm" as="p" tone="subdued">
                Application ID: {loaderData.existingWinnerForDay.id.substring(0, 12)}...
              </Text>
            </BlockStack>
            <Button
              variant="primary"
              size="slim"
              url={`/app/campaigns/i-feel-lucky/${loaderData.existingWinnerForDay.id}`}
            >
              View Winner Details
            </Button>
          </InlineStack>
        </Banner>
      )}

      {/* Overview Stats */}
      <Box paddingBlockEnd="500">
        <InlineGrid columns={{ xs: 1, sm: 3 }} gap="400">
          <Card>
            <BlockStack gap="200">
              <Text variant="bodySm" as="p" tone="subdued">Total Applications</Text>
              <Text variant="headingXl" as="p" fontWeight="bold">
                {loaderData.total}
              </Text>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="200">
              <Text variant="bodySm" as="p" tone="subdued">Registered Users</Text>
              <Text variant="headingXl" as="p" fontWeight="bold" tone="success">
                {loaderData.totalLoggedIn}
              </Text>
            </BlockStack>
          </Card>

          <Card>
            <BlockStack gap="200">
              <Text variant="bodySm" as="p" tone="subdued">Guest Users</Text>
              <Text variant="headingXl" as="p" fontWeight="bold">
                {loaderData.totalGuests}
              </Text>
            </BlockStack>
          </Card>
        </InlineGrid>
      </Box>

      <Grid>
        <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 8, xl: 8 }}>
          <BlockStack gap="500">
            {loaderData.total === 0 ? (
              <Card>
                <EmptyState
                  heading="No applications found"
                  action={{
                    content: 'Refresh Data',
                    onAction: () => navigate(`?date=${DateTime.fromJSDate(selectedDate).toISODate()}&page=1&tab=${selectedTab}&search=${encodeURIComponent(emailSearch)}`)
                  }}
                  secondaryAction={{
                    content: 'Select Different Date',
                    onAction: toggleDatePicker
                  }}
                  image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                >
                  <Text as="p" variant="bodyMd">
                    No applications were submitted on {selectedDate.toLocaleDateString()}. Try selecting a different date or refreshing the data.
                  </Text>
                </EmptyState>
              </Card>
            ) : (
              <>
                {/* Search and Filter Section */}
                <Card>
                  <BlockStack gap="400">
                    <Text as="h3" variant="headingMd">Search Applications</Text>

                    <TextField
                      label="Search by Email"
                      labelHidden
                      value={emailSearch}
                      onChange={handleSearchChange}
                      placeholder="Search by email address..."
                      prefix={<SearchIcon />}
                      clearButton
                      onClearButtonClick={handleSearchClear}
                      autoComplete="off"
                      helpText="Results update automatically as you type"
                    />

                    {loaderData.emailSearch && (
                      <Banner tone="info">
                        <Text as="span" variant="bodyMd">
                          Found {loaderData.filteredLoggedIn + loaderData.filteredGuests} application{loaderData.filteredLoggedIn + loaderData.filteredGuests !== 1 ? 's' : ''} matching "{loaderData.emailSearch}"
                        </Text>
                      </Banner>
                    )}
                  </BlockStack>
                </Card>

                {/* User Type Tabs */}
                <Tabs tabs={tabs} selected={selectedTab} onSelect={handleTabChange} />

                <BlockStack gap="400">
                  {loaderData.currentData.length === 0 ? (
                    <Card>
                      <EmptyState
                        heading={`No ${selectedTab === 0 ? 'registered users' : 'guest users'} found${loaderData.emailSearch ? ' for your search' : ''}`}
                        action={{
                          content: loaderData.emailSearch ? 'Clear Search' : 'Switch to Other Tab',
                          onAction: () => {
                            if (loaderData.emailSearch) {
                              handleSearchClear();
                            } else {
                              const newTab = selectedTab === 0 ? 1 : 0;
                              const formattedDate = DateTime.fromJSDate(selectedDate).toISODate();
                              navigate(`?date=${formattedDate}&page=1&tab=${newTab}&search=${encodeURIComponent(emailSearch)}`);
                            }
                          }
                        }}
                        secondaryAction={!loaderData.emailSearch ? {
                          content: 'Select Different Date',
                          onAction: toggleDatePicker
                        } : undefined}
                        image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                      >
                        <Text as="p" variant="bodyMd">
                          {loaderData.emailSearch
                            ? `No ${selectedTab === 0 ? 'registered users' : 'guest users'} found matching "${loaderData.emailSearch}". Try clearing your search or switching to the other tab.`
                            : `No ${selectedTab === 0 ? 'registered users' : 'guest users'} submitted applications on this date. Try switching to the other tab or selecting a different date.`
                          }
                        </Text>
                      </EmptyState>
                    </Card>
                  ) : (
                    <>
                      {loaderData.currentData.map(renderApplicationGroup)}

                      {/* Enhanced Pagination */}
                      {loaderData.totalPages > 1 && (
                        <Card>
                          <BlockStack gap="300">
                            <InlineStack align="space-between" blockAlign="center">
                              <Text variant="bodyMd" as="p" tone="subdued">
                                Showing {loaderData.currentData.length} of {loaderData.currentTotal} results
                              </Text>
                              <Text variant="bodyMd" as="p" tone="subdued">
                                Page {loaderData.pageNumber} of {loaderData.totalPages}
                              </Text>
                            </InlineStack>
                            <InlineStack align="center">
                              <Pagination
                                hasPrevious={loaderData.hasPrevious}
                                onPrevious={() => handlePageChange('previous')}
                                hasNext={loaderData.hasNext}
                                onNext={() => handlePageChange('next')}
                                label={`Navigate to page ${loaderData.hasPrevious ? loaderData.pageNumber - 1 : loaderData.pageNumber + 1}`}
                                accessibilityLabel={`Pagination navigation. Currently on page ${loaderData.pageNumber} of ${loaderData.totalPages}`}
                              />
                            </InlineStack>
                          </BlockStack>
                        </Card>
                      )}
                    </>
                  )}
                </BlockStack>
              </>
            )}
          </BlockStack>
        </Grid.Cell>

        <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 2, lg: 4, xl: 4 }}>
          <BlockStack gap="500">
            {/* Date Selection Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingMd">Date Selection</Text>
                  <Badge>{DateTime.fromJSDate(selectedDate).toFormat('MMM dd')}</Badge>
                </InlineStack>

                <Popover
                  active={datePickerVisible}
                  activator={
                    <Button
                      onClick={toggleDatePicker}
                      disabled={isSubmitting}
                      icon={CalendarIcon}
                      fullWidth
                      size="large"
                    >
                      {DateTime.fromJSDate(selectedDate).toFormat('EEEE, MMMM dd, yyyy')}
                    </Button>
                  }
                  onClose={handleDatePickerClose}
                  autofocusTarget="first-node"
                >
                  <div ref={datePickerRef}>
                    <Card>
                      <DatePicker
                        month={month}
                        year={year}
                        selected={selectedDate}
                        onMonthChange={handleMonthChange}
                        onChange={handleDateChange}
                        disableDatesAfter={(() => {
                          const tomorrow = new Date();
                          tomorrow.setDate(tomorrow.getDate() + 1);
                          return tomorrow;
                        })()}
                      />
                    </Card>
                  </div>
                </Popover>
              </BlockStack>
            </Card>

            {/* Enhanced Stats Card */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h3" variant="headingMd">Statistics</Text>
                  <Badge>Live Data</Badge>
                </InlineStack>

                <BlockStack gap="300">
                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Total Applications</Text>
                    <Text as="span" variant="bodyMd" fontWeight="semibold">
                      {loaderData.total}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Registered Users</Text>
                    <Text as="span" variant="bodyMd" fontWeight="semibold" tone="success">
                      {loaderData.totalLoggedIn}
                    </Text>
                  </InlineStack>

                  <InlineStack align="space-between">
                    <Text as="span" variant="bodyMd">Guest Users</Text>
                    <Text as="span" variant="bodyMd" fontWeight="semibold">
                      {loaderData.totalGuests}
                    </Text>
                  </InlineStack>

                  {loaderData.totalPages > 1 && (
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">Current Page</Text>
                      <Text as="span" variant="bodyMd" fontWeight="semibold">
                        {loaderData.pageNumber} of {loaderData.totalPages}
                      </Text>
                    </InlineStack>
                  )}

                  {loaderData.emailSearch && (
                    <InlineStack align="space-between">
                      <Text as="span" variant="bodyMd">Search Results</Text>
                      <Text as="span" variant="bodyMd" fontWeight="semibold" tone="success">
                        {loaderData.filteredLoggedIn + loaderData.filteredGuests}
                      </Text>
                    </InlineStack>
                  )}
                </BlockStack>
              </BlockStack>
            </Card>
          </BlockStack>
        </Grid.Cell>
      </Grid>
    </Page >
  );
}