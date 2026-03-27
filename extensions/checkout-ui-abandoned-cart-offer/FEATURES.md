# Abandoned Cart Offer Extension Documentation

This extension provides a dynamic abandoned cart offer component that displays 3-6 products for selection with a progress bar showing threshold requirements.

## Features

### 1. Product Selection
- Displays 3-6 products (configurable via `max_products_display`)
- Only one product can be selected at a time
- Products are fetched via GraphQL using configurable variant IDs
- Filters out products already in cart and unavailable products

### 2. Progress Bar
- Shows current cart value vs. threshold amount
- Dynamic threshold based on settings
- Displays remaining amount needed to qualify
- Shows qualified status when threshold is met

### 3. Collapsible Interface
- Collapses after product selection
- Shows selected product with "Change Selection" button
- Expands to show all products when changing selection
- Updates button text based on cart state

### 4. Scrollable Display
- Horizontal or vertical scroll options (configurable)
- `max_products_display` controls how many products are visible at once
- All configured products are available, but only the specified number are visible in the viewport
- Example: 6 products configured with `max_products_display: 3` shows 3 products at a time
- Responsive layout adapts to different screen sizes

### 5. Smart Cart Management
- Adds selected product to cart with special attributes
- Handles product replacement when changing selection
- Tracks selected product via checkout attributes
- Prevents duplicate additions

## Configuration

The extension uses the following merchant-configurable settings:

### Product Variants
- `variant_id_1` to `variant_id_6`: Product variant references (up to 6 products)
- Each setting allows merchants to select a product variant to offer

### Thresholds and Values
- `min_cart_value`: Minimum cart value required to show the offer
- `threshold_amount`: Target amount for the progress bar (when customer qualifies)

### Display Settings
- `max_products_display`: Number of products visible at once in the scroll viewport (3-6)
- `scroll_direction`: Direction for scrolling ("horizontal" or "vertical")

### Filtering Options
- `regex_test`: Regex pattern to test cart items (offer only shows if cart contains matching products)
- `excluded_products`: Regex pattern to exclude products from the offer

All settings are optional and have sensible defaults. The extension will work even if merchants don't configure any settings.

## Components

### 1. AbandonedCartOffer (Main Component)
- Handles state management and API calls
- Manages product selection and cart operations
- Controls component visibility and collapse state

### 2. ProductSelector
- Renders product grid with selection interface
- Handles scrollable display
- Manages product selection interaction

### 3. ThresholdProgress
- Displays progress bar with current/target values
- Shows remaining amount and qualification status
- Formats currency values

## Usage

The extension automatically renders after the cart line list in checkout and provides:
- Product selection interface
- Progress tracking
- Smart cart management
- Collapsible UI for better UX

## Translation Support

Includes English and French translations for:
- Offer headings and buttons
- Progress bar messages
- Error messages
- Product selection labels

## File Structure

- `src/Checkout.tsx` - Main component with state management
- `src/ProductSelector.tsx` - Product selection interface
- `src/ProgressBar.tsx` - Progress tracking component
- `src/Types.ts` - TypeScript type definitions
- `src/Config.ts` - Configuration and settings
- `locales/` - Translation files for internationalization
