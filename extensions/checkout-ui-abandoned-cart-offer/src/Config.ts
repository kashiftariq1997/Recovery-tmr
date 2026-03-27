export const config = {
  default_image_url: 'https://cdn.shopify.com/s/files/1/0533/2089/files/placeholder-images-image_medium.png?format=webp&v=1530129081',
  error_display_duration: 3000,
  defaultSettings: {
    max_products_display: 3,
    scroll_direction: 'horizontal' as const,
    card_width: 260,
    peek_amount: 80,
    max_title_length: 40,
    scroll_height: 300,
    enable_debug_logs: true,
    app_domain: 'https://fun-participated-nowhere-queries.trycloudflare.com' // Development placeholder - production uses useSettings()
  }
} as const;
