# Pull Request - The Million Roses App

## Type of Change
- [ ] Feature (new functionality)
- [ ] Enhancement (improvement to existing feature)
- [ ] Bug Fix (fixes an issue)
- [ ] Refactor (code improvement, no functional change)
- [ ] Database Migration
- [ ] GraphQL Schema Change
- [ ] Shopify Function
- [ ] Checkout Extension
- [ ] Theme Extension
- [ ] Documentation
- [ ] Other (specify):

## Description
Brief description of changes and why they were made.
 this
## Related Issue
Fixes #
Related to #

## Changes Made

### Backend
- [ ] Database schema changes (Prisma)
- [ ] New/modified GraphQL queries
- [ ] API route changes
- [ ] Server utilities
- [ ] Authentication/authorization
- [ ] Other:

### Frontend
- [ ] New/modified routes
- [ ] New/modified components
- [ ] UI/UX improvements
- [ ] Form handling
- [ ] Navigation changes
- [ ] Other:

### Shopify Integration
- [ ] Shopify Function
- [ ] Checkout UI Extension
- [ ] Theme Extension
- [ ] App Bridge integration
- [ ] Webhook handling
- [ ] Other:

### Operations
- [ ] Translation updates
- [ ] Bulk operations
- [ ] Background jobs
- [ ] Configuration changes
- [ ] Other:

## Technical Details

### Database Changes
If schema changed, describe:
- Tables affected:
- Migration file: `prisma/migrations/...`

### GraphQL Changes
If GraphQL changed:
- [ ] Ran `npm run graphql-codegen`
- [ ] Updated generated types
- Queries affected:

### Dependencies
New dependencies added:
-

## Testing

### Manual Testing
Describe how you tested:
1.
2.
3.

### Test Scenarios Covered
- [ ] Happy path
- [ ] Error handling
- [ ] Edge cases
- [ ] Loading states
- [ ] Form validation
- [ ] Navigation flows

## Changelog
- [ ] Updated `changelogs/YYYY-MM-DD.md`
- [ ] Updated `appVersion` in `app._index.tsx` (if significant)

Changelog entry:
```
## [X.X.X] - YYYY-MM-DD

### Added/Enhanced/Fixed
- ...
```

## Code Quality Checklist
- [ ] No `console.log` statements
- [ ] No inline comments
- [ ] Strict TypeScript typing (no `any`)
- [ ] Used `GraphQL.execute()` (not `admin.graphql()`)
- [ ] Used `useNavigate()` for navigation
- [ ] Used `useAppBridgeLoading()` for loading states
- [ ] Used `ShopSettingsCard` for setup pages (if applicable)
- [ ] Followed file naming conventions
- [ ] Used established patterns
- [ ] Error handling with `CustomError`

## Patterns Used
List the established patterns you followed:
-
-

## Breaking Changes
- [ ] This PR includes breaking changes

If yes, describe:


## Screenshots/Videos
If UI changes, attach screenshots or video:


## Deployment Notes
Special deployment considerations:
- [ ] Requires database migration
- [ ] Requires environment variable changes
- [ ] Requires Shopify app configuration
- [ ] Other:

## Post-Merge Tasks
- [ ] Monitor error logs
- [ ] Verify in production
- [ ] Update documentation
- [ ] Notify team
- [ ] Other:
