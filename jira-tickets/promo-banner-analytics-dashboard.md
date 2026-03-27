# Jira Ticket: Promo Banner Analytics Dashboard - Stats UI Implementation

## Ticket Details

**Summary:**

```
Promo Banner Analytics Dashboard - Stats UI Implementation
```

**Issue Type:** Task
**Priority:** High
**Component:** TMR Shop
**Labels:** `shopify`, `analytics`, `promo-banners`

## Description

h2. Overview

Implemented a comprehensive analytics dashboard UI for viewing promo banner tracking statistics and performance metrics. This provides merchants with insights into banner performance, engagement rates, and conversion metrics.

h2. Implementation Details

h3. New Stats Page

Created new route at {code}app.setup.promo-banners.stats.tsx{code} that displays:

- Overall statistics cards showing total views, clicks, dismissals, CTR, and dismissal rates
- Per-banner performance breakdown table with individual banner metrics
- Market-based performance analysis showing stats grouped by market handle
- Time range filtering with options for Today, Last 7 Days, Last 30 Days, and All Time
- Time range comparison table showing performance across different periods side-by-side
- Empty state handling when no tracking data is available
- Helpful tips and metric explanations in sidebar

h3. Navigation Integration

- Added "View Analytics" button to main promo banners setup page ({code}app.setup.promo-banners.\_index.tsx{code})
- Button appears in secondaryActions for easy access
- Proper navigation using Remix {code}useNavigate{code} hook

h3. Technical Features

- Server-side data aggregation using Prisma queries for efficient performance
- Time range filtering with proper date calculations
- CTR (Click-Through Rate) and dismissal rate calculations
- Integration with existing banner metadata queries to display banner names
- App Bridge Loading API integration for proper loading states
- Responsive layout with main content and sidebar sections
- Follows established UI patterns with Polaris components

h2. Metrics Displayed

- _Views_: Number of times banners were displayed to users (one per session per banner)
- _Clicks_: Number of times users clicked the CTA button in banners
- _Dismissals_: Number of times users closed dismissible banners
- _CTR (Click-Through Rate)_: Percentage of views that resulted in clicks
- _Dismissal Rate_: Percentage of views that resulted in dismissals

h2. Files Changed

- {code}app/routes/app.setup.promo-banners.stats.tsx{code} - New stats page route
- {code}app/routes/app.setup.promo-banners.\_index.tsx{code} - Added analytics navigation button
- {code}changelogs/2025-12-09.md{code} - Documentation entry

h2. Testing Checklist

- Verify stats page loads correctly
- Test time range filtering functionality
- Verify banner performance table displays correctly
- Check market breakdown table
- Test navigation from main promo banners page
- Verify empty state displays when no data exists
- Check loading states during data fetch
- Verify CTR and dismissal rate calculations are accurate

h2. Related

This builds on the Promo Banner Tracking System implemented previously (see changelog 2025-11-27) which established the database tracking infrastructure.

## Additional Notes

- Implementation date: 2025-12-09
- Changelog entry: `changelogs/2025-12-09.md`
- Related tracking system: Promo Banner Tracking System (changelog 2025-11-27)
