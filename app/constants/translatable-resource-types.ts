import { TranslatableResourceType } from '../types/codegen/admin/admin.types';

export const TRANSLATABLE_RESOURCE_TYPE_LABELS: Record<TranslatableResourceType, string> = {
  [TranslatableResourceType.Article]: 'Articles',
  [TranslatableResourceType.Blog]: 'Blogs',
  [TranslatableResourceType.Collection]: 'Collections',
  [TranslatableResourceType.DeliveryMethodDefinition]: 'Delivery Method Definitions',
  [TranslatableResourceType.EmailTemplate]: 'Email Templates',
  [TranslatableResourceType.Filter]: 'Filters',
  [TranslatableResourceType.Link]: 'Links',
  [TranslatableResourceType.Menu]: 'Menus',
  [TranslatableResourceType.Metafield]: 'Metafields',
  [TranslatableResourceType.Metaobject]: 'Metaobjects',
  [TranslatableResourceType.OnlineStoreTheme]: 'Online Store Theme',
  [TranslatableResourceType.OnlineStoreThemeAppEmbed]: 'Theme App Embeds',
  [TranslatableResourceType.OnlineStoreThemeJsonTemplate]: 'Theme JSON Templates',
  [TranslatableResourceType.OnlineStoreThemeLocaleContent]: 'Theme Locale Content',
  [TranslatableResourceType.OnlineStoreThemeSectionGroup]: 'Theme Section Groups',
  [TranslatableResourceType.OnlineStoreThemeSettingsCategory]: 'Theme Settings Categories',
  [TranslatableResourceType.OnlineStoreThemeSettingsDataSections]: 'Theme Settings Data Sections',
  [TranslatableResourceType.PackingSlipTemplate]: 'Packing Slip Templates',
  [TranslatableResourceType.Page]: 'Pages',
  [TranslatableResourceType.PaymentGateway]: 'Payment Gateways',
  [TranslatableResourceType.Product]: 'Products',
  [TranslatableResourceType.ProductOption]: 'Product Options',
  [TranslatableResourceType.ProductOptionValue]: 'Product Option Values',
  [TranslatableResourceType.SellingPlan]: 'Selling Plans',
  [TranslatableResourceType.SellingPlanGroup]: 'Selling Plan Groups',
  [TranslatableResourceType.Shop]: 'Shop',
  [TranslatableResourceType.ShopPolicy]: 'Shop Policies',
};

// Backend-controlled: Resource types that are fully tested and supported for translation
export const SUPPORTED_RESOURCE_TYPES: TranslatableResourceType[] = [
  TranslatableResourceType.Product,
  TranslatableResourceType.Menu,
  TranslatableResourceType.Link,
  TranslatableResourceType.OnlineStoreTheme,
  TranslatableResourceType.OnlineStoreThemeSectionGroup,
  TranslatableResourceType.OnlineStoreThemeSettingsCategory,
  TranslatableResourceType.OnlineStoreThemeSettingsDataSections,
  TranslatableResourceType.OnlineStoreThemeAppEmbed,
  TranslatableResourceType.OnlineStoreThemeJsonTemplate,
  TranslatableResourceType.OnlineStoreThemeLocaleContent,
  TranslatableResourceType.ProductOption,
  TranslatableResourceType.ProductOptionValue,
  TranslatableResourceType.Shop,
  TranslatableResourceType.ShopPolicy,
  TranslatableResourceType.Filter,
  TranslatableResourceType.Collection,
  TranslatableResourceType.Metaobject,
  TranslatableResourceType.Page,
  TranslatableResourceType.Article,
  TranslatableResourceType.Blog,
];

// Backend-controlled: Resource types that are planned but not yet implemented
export const PLANNED_RESOURCE_TYPES: TranslatableResourceType[] = [
  TranslatableResourceType.SellingPlan,
  TranslatableResourceType.SellingPlanGroup,
];

// Backend-controlled: Resource types that are complex and require special handling
export const ADVANCED_RESOURCE_TYPES: TranslatableResourceType[] = [
  TranslatableResourceType.DeliveryMethodDefinition,
  TranslatableResourceType.EmailTemplate,
  TranslatableResourceType.PackingSlipTemplate,
  TranslatableResourceType.PaymentGateway,
  TranslatableResourceType.Metafield,
];

// All unsupported resource types (combination of planned and advanced)
export const UNSUPPORTED_RESOURCE_TYPES: TranslatableResourceType[] = [
  ...PLANNED_RESOURCE_TYPES,
  ...ADVANCED_RESOURCE_TYPES,
];

// Common resource types (same as supported types)
export const COMMON_RESOURCE_TYPES: TranslatableResourceType[] = SUPPORTED_RESOURCE_TYPES;

// Helper function to check if a resource type is supported
export const isResourceTypeSupported = (resourceType: TranslatableResourceType): boolean => {
  return SUPPORTED_RESOURCE_TYPES.includes(resourceType);
};

// Helper function to get the status category of a resource type
export const getResourceTypeStatus = (resourceType: TranslatableResourceType): 'supported' | 'planned' | 'advanced' => {
  if (SUPPORTED_RESOURCE_TYPES.includes(resourceType)) {
    return 'supported';
  }
  if (PLANNED_RESOURCE_TYPES.includes(resourceType)) {
    return 'planned';
  }
  if (ADVANCED_RESOURCE_TYPES.includes(resourceType)) {
    return 'advanced';
  }
  return 'advanced'; // Default fallback
};

// Helper function to get UI hint text for unsupported resource types
export const getResourceTypeHint = (resourceType: TranslatableResourceType): string => {
  const status = getResourceTypeStatus(resourceType);

  switch (status) {
    case 'supported':
      return '';
    case 'planned':
      return 'Coming Soon';
    case 'advanced':
      // Specific hints for advanced types
      switch (resourceType) {
        case TranslatableResourceType.Metafield:
          return 'Requires Custom Configuration';
        case TranslatableResourceType.DeliveryMethodDefinition:
          return 'Complex Integration Required';
        case TranslatableResourceType.EmailTemplate:
        case TranslatableResourceType.PackingSlipTemplate:
          return 'Template Translation Coming Soon';
        case TranslatableResourceType.PaymentGateway:
          return 'Provider-Specific Implementation Needed';
        default:
          return 'Advanced Configuration Required';
      }
    default:
      return 'Not Available';
  }
};

// Helper function to get all available resource types (for admin/debugging)
export const getAllResourceTypes = (): TranslatableResourceType[] => {
  return [...SUPPORTED_RESOURCE_TYPES, ...UNSUPPORTED_RESOURCE_TYPES];
};

// Metafield configuration - specify which namespaces and keys to consider for translation
export const TRANSLATABLE_METAFIELD_CONFIG = {
  // Metafields are currently disabled for translation
} as const;

// Metaobject configuration - specify which metaobject types to consider for translation
export const TRANSLATABLE_METAOBJECT_TYPES = [
  'romantic_surprise',
  'global_add_on_upsell',
] as const;

// Metaobject types that should be completely excluded from translation
export const EXCLUDED_METAOBJECT_TYPES = [
  'abandoned_checkout_config',
  'package_protection_config',
] as const;

// Field-specific configuration for metaobject types
export const METAOBJECT_FIELD_CONFIG = {
  romantic_surprise: {
    translatable_fields: [
      'heading',
      'sub_heading',
      'description',
      'modal_content'
    ]
  },
  global_add_on_upsell: {
    translatable_fields: [
      'heading',
      'sub_heading',
      'description',
      'modal_content'
    ]
  }
} as const;

// Context object for additional filtering parameters
export interface ContentTranslationContext {
  resourceId?: string;
  metaobjectType?: string;
  fieldName?: string;
  // Add more context properties here as needed in the future
  // ownerType?: string;
  // namespace?: string;
  // etc.
}

// Helper function to check if a content key should be translated for a given resource type
export const isContentKeyTranslatable = (
  resourceType: TranslatableResourceType,
  key: string,
  context?: ContentTranslationContext
): boolean => {
  // Handle-based resources that should not have their handles translated
  const handleBasedResources = [
    TranslatableResourceType.Product,
    TranslatableResourceType.Collection,
    TranslatableResourceType.Blog,
    TranslatableResourceType.Article,
    TranslatableResourceType.Page,
  ];

  if (handleBasedResources.includes(resourceType) && key === 'handle') {
    return false;
  }

  // Resource-specific rules
  switch (resourceType) {
    case TranslatableResourceType.Product:
      // Don't translate product type - it's a classification/category identifier
      if (key === 'product_type') {
        return false;
      }
      break;

    case TranslatableResourceType.Page:
    case TranslatableResourceType.Article:
    case TranslatableResourceType.Blog:
      // Don't translate template suffixes - they're technical identifiers
      if (key === 'template_suffix') {
        return false;
      }
      // Don't translate author information for articles - it's a person's name
      if (resourceType === TranslatableResourceType.Article && key === 'author') {
        return false;
      }
      break;

    case TranslatableResourceType.OnlineStoreTheme:
    case TranslatableResourceType.OnlineStoreThemeSectionGroup:
    case TranslatableResourceType.OnlineStoreThemeSettingsCategory:
    case TranslatableResourceType.OnlineStoreThemeSettingsDataSections:
    case TranslatableResourceType.OnlineStoreThemeAppEmbed:
    case TranslatableResourceType.OnlineStoreThemeJsonTemplate:
    case TranslatableResourceType.OnlineStoreThemeLocaleContent:
      // For theme resources, we want to translate user-facing content
      // but avoid translating purely technical identifiers

      // Skip obvious technical keys that should never be translated
      const strictTechnicalKeys = ['id', 'handle', 'key', 'type', 'template'];
      if (strictTechnicalKeys.some(techKey => key.toLowerCase() === techKey.toLowerCase())) {
        return false;
      }

      // Skip keys that are clearly technical patterns
      if (key.match(/^(css|js|scss|liquid|json)_/i)) {
        return false;
      }

      // Skip pure technical identifiers (all caps, underscores, short)
      if (key.match(/^[A-Z_]+$/) && key.length < 15) {
        return false;
      }

      // Allow everything else - theme content is generally user-facing
      return true;

    case TranslatableResourceType.Metafield:
      // For metafields, check if the namespace.key combination is configured for translation
      if (key.includes('.')) {
        const [namespace, metafieldKey] = key.split('.', 2);
        const namespaceKey = `${namespace}.${metafieldKey}`;
        return namespaceKey in TRANSLATABLE_METAFIELD_CONFIG;
      } else {
        // If key format is unexpected, don't translate by default
        return false;
      }

    case TranslatableResourceType.Metaobject:
      // For metaobjects, check if the type is in our configured list
      if (context?.metaobjectType) {
        // Check if the type is explicitly excluded
        if ((EXCLUDED_METAOBJECT_TYPES as readonly string[]).includes(context.metaobjectType)) {
          return false;
        }

        // Check if the type is in our translatable list
        if (!(TRANSLATABLE_METAOBJECT_TYPES as readonly string[]).includes(context.metaobjectType)) {
          return false;
        }

        // For types with field-specific configuration, check if this field is allowed
        const fieldConfig = METAOBJECT_FIELD_CONFIG[context.metaobjectType as keyof typeof METAOBJECT_FIELD_CONFIG];
        if (fieldConfig && fieldConfig.translatable_fields) {
          return (fieldConfig.translatable_fields as readonly string[]).includes(key);
        }

        // Type is translatable and no field restrictions
        return true;
      } else {
        // No type information available
        const hasTypeFilter = TRANSLATABLE_METAOBJECT_TYPES.length > 0;
        if (hasTypeFilter) {
          // Type filter is configured but we don't have type info
          console.warn(`Metaobject type filtering is configured but type information is not available for ${context?.resourceId}. Skipping translation to be safe.`);
          return false; // Conservative approach: don't translate if we can't verify type
        }
        // No type filter configured, allow all metaobject content
        return true;
      }
  }

  // Add more resource-specific rules here as needed
  return true;
};

// Helper functions for metafield and metaobject translation checking
export const isMetafieldTranslatable = (namespace: string, key: string): boolean => {
  const namespaceKey = `${namespace}.${key}`;
  return isContentKeyTranslatable(TranslatableResourceType.Metafield, namespaceKey);
};

export const isMetaobjectTypeTranslatable = (type: string): boolean => {
  return isContentKeyTranslatable(TranslatableResourceType.Metaobject, '', { metaobjectType: type });
};
