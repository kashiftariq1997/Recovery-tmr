import { Card, TextField, Button, Banner, BlockStack, Text, ButtonGroup, Select, Checkbox } from "@shopify/polaris";
import { useState, useCallback, useEffect } from "react";
import { ShopSettings } from "../types/Utils";

export interface CustomField {
  type: 'text' | 'password' | 'select' | 'checkbox';
  options?: Array<{ label: string; value: string }>;
  requiredIndicator?: boolean;
  value?: string | boolean;
  placeholder?: string;
  helpText?: string;
  label: string;
  key: string;
}

interface ShopSettingsCardProps {
  /**
   * Initial settings to display in the form
   */
  initialSettings?: ShopSettings;

  /**
   * Callback when settings are saved
   */
  onSave: (settings: ShopSettings) => Promise<void>;

  /**
   * Callback when settings change (before saving)
   */
  onChange?: (settings: ShopSettings) => void;

  /**
   * Whether the component is in loading state
   */
  isLoading?: boolean;

  /**
   * A list of setting keys that are mandatory
   */
  mandatorySettings?: Array<string>;

  /**
   * Optional title for the card
   */
  title?: string;

  /**
   * Whether to show a success banner after saving
   */
  showSuccess?: boolean;

  /**
   * Custom fields to display instead of the default ones
   */
  customFields?: CustomField[];
}

/**
 * Helper function to get a nested value from an object using a dot-notation path
 * @param obj - The object to get the value from
 * @param path - The path to the value, e.g. "klaviyo.apiKey"
 * @returns The value at the path, or undefined if not found
 */
function getNestedValue(obj: any, path: string): any {
  if (!obj) return undefined;
  const parts = path.split('.');
  let current = obj;

  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }

  return current;
}

/**
 * A reusable component for managing shop settings
 * Displays form fields for each setting in the ShopSettings type
 * Shows warning banners for mandatory settings that are missing
 * Supports edit mode toggle for better user experience
 */
export function ShopSettingsCard({
  initialSettings = {},
  onSave,
  onChange,
  isLoading = false,
  mandatorySettings = [],
  title = "Shop Settings",
  showSuccess = false,
  customFields,
}: ShopSettingsCardProps) {
  const [settings, setSettings] = useState<ShopSettings>(initialSettings || {});
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccessfully, setSavedSuccessfully] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Sync internal state with initialSettings when they change
  useEffect(() => {
    if (initialSettings) {
      setSettings(initialSettings);
      // Reset success state when initial settings change
      setSavedSuccessfully(false);
    }
  }, [initialSettings]);

  const handleSettingChange = useCallback((path: string) => {
    return (value: string) => {
      setSettings(prev => {
        // Handle nested settings using a more flexible approach
        const pathParts = path.split('.');

        if (pathParts.length === 1) {
          // Handle top-level keys
          const newSettings = {
            ...prev,
            [path]: value
          };

          // Call onChange callback if provided
          if (onChange) {
            onChange(newSettings);
          }

          return newSettings;
        }

        // Handle nested paths by creating a deep clone and updating the nested value
        const newSettings = { ...prev };
        let current = newSettings;

        // Navigate to the parent of the target property
        for (let i = 0; i < pathParts.length - 1; i++) {
          const key = pathParts[i];
          if (!current[key as keyof typeof current]) {
            (current as any)[key] = {};
          } else {
            (current as any)[key] = { ...(current as any)[key] };
          }
          current = (current as any)[key];
        }

        // Set the final value
        const finalKey = pathParts[pathParts.length - 1];
        (current as any)[finalKey] = value;

        // Call onChange callback if provided
        if (onChange) {
          onChange(newSettings);
        }

        return newSettings;
      });

      // Reset success message when user makes changes
      if (savedSuccessfully) {
        setSavedSuccessfully(false);
      }
    };
  }, [savedSuccessfully, onChange]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await onSave(settings);
      setSavedSuccessfully(true);
      setIsEditing(false); // Exit edit mode after successful save
    } catch (error) {
      console.error("Failed to save settings:", error);
    } finally {
      setIsSaving(false);
    }
  }, [settings, onSave]);

  const handleEdit = useCallback(() => {
    setIsEditing(true);
    setSavedSuccessfully(false);
  }, []);

  const handleCancel = useCallback(() => {
    // Reset to initial settings when cancelling
    setSettings(initialSettings || {});
    setIsEditing(false);
    setSavedSuccessfully(false);
    // Call onChange to sync with parent state
    if (onChange && initialSettings) {
      onChange(initialSettings);
    }
  }, [initialSettings, onChange]);

  // Check for missing mandatory settings
  const missingMandatorySettings = mandatorySettings.filter(
    key => {
      if (key.includes('.')) {
        const [parent, child] = key.split('.');
        return !settings || !settings[parent as keyof ShopSettings] ||
          !(settings[parent as keyof ShopSettings] as any)[child];
      }
      return !settings || !settings[key as keyof ShopSettings];
    }
  );

  return (
    <Card>
      <BlockStack gap="400">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text as="h2" variant="headingMd">{title}</Text>
          {!isEditing && (customFields || (initialSettings && Object.keys(initialSettings).length > 0)) && (
            <Button onClick={handleEdit}>
              Edit Settings
            </Button>
          )}
        </div>

        {missingMandatorySettings.length > 0 && (
          <Banner
            title="Required settings missing"
            tone="critical"
          >
            <p>
              The following settings are required for the app to function properly:
              {" "}
              {missingMandatorySettings.join(", ")}
            </p>
          </Banner>
        )}

        {savedSuccessfully && showSuccess && (
          <Banner title="Settings saved successfully" tone="success" />
        )}

        <BlockStack gap="300">
          {customFields ? (
            // Render custom fields if provided
            customFields.map((field: CustomField) => {
              if (field.type === 'select' && field.options) {
                // Get the current value from the settings object using the field key
                const value = getNestedValue(settings, field.key) || "";

                return (
                  <Select
                    key={field.key}
                    label={field.label}
                    options={field.options}
                    value={value}
                    onChange={(value) => handleSettingChange(field.key)(value)}
                    disabled={!isEditing}
                    helpText={field.helpText}
                    requiredIndicator={field.requiredIndicator || mandatorySettings?.includes(field.key)}
                    error={isEditing && mandatorySettings?.includes(field.key) && !value
                      ? "This field is required"
                      : undefined
                    }
                  />
                );
              } else if (field.type === 'checkbox') {
                // Get the current value from the settings object using the field key
                const value = getNestedValue(settings, field.key) || false;

                return (
                  <Checkbox
                    key={field.key}
                    label={field.label}
                    checked={Boolean(value)}
                    onChange={(checked) => handleSettingChange(field.key)(String(checked))}
                    disabled={!isEditing}
                    helpText={field.helpText}
                  />
                );
              } else {
                // Get the current value from the settings object using the field key
                const value = getNestedValue(settings, field.key) || "";

                // For password fields in read-only mode, show a masked display
                if (field.type === 'password' && !isEditing) {
                  return (
                    <TextField
                      key={field.key}
                      label={field.label}
                      value={value ? '••••••••••••••••••••••••••••••••' : ''}
                      autoComplete="off"
                      disabled={true}
                      type="text"
                      helpText={field.helpText}
                      requiredIndicator={field.requiredIndicator || mandatorySettings?.includes(field.key)}
                    />
                  );
                }

                return (
                  <TextField
                    key={field.key}
                    label={field.label}
                    value={value}
                    onChange={handleSettingChange(field.key)}
                    autoComplete="off"
                    disabled={!isEditing}
                    type={field.type === 'password' ? 'password' : 'text'}
                    placeholder={field.placeholder}
                    error={isEditing && mandatorySettings?.includes(field.key) && !value
                      ? "This field is required"
                      : undefined
                    }
                    helpText={field.helpText}
                    requiredIndicator={field.requiredIndicator || mandatorySettings?.includes(field.key)}
                  />
                );
              }
            })
          ) : (
            // No default fields - user must provide customFields
            <Text variant="bodyMd" as="p" tone="subdued">
              No settings configured. Please provide customFields to display settings.
            </Text>
          )}

          {isEditing ? (
            <ButtonGroup>
              <Button
                tone="success"
                loading={isLoading || isSaving}
                onClick={handleSave}
                disabled={isLoading || isSaving}
              >
                Save Settings
              </Button>
              <Button
                onClick={handleCancel}
                disabled={isLoading || isSaving}
              >
                Cancel
              </Button>
            </ButtonGroup>
          ) : null}
        </BlockStack>
      </BlockStack>
    </Card>
  );
}