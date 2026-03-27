// TypeScript interfaces
interface TemplateConfig {
  template: string;
  global?: boolean;
  surfaces?: string[];
  products?: string[];
  collections?: string[];
  start_time?: string;
  end_time?: string;
  time_to_live?: string;
}

interface PersistingTemplatesConfig {
  currentTemplate?: string;
  currentPage: string;
  persistingTemplates: TemplateConfig[];
  isDevTheme: boolean;
}

interface StorageInterface {
  get: (key: string) => string | null;
  remove: (key: string) => void;
}

interface TMRPersistingTemplates {
  config: PersistingTemplatesConfig;
  storage: StorageInterface;
  storageKey: string;
  isValidTemplate: (template: string) => boolean;
}

function createDevelopmentUI(): void {
  const tmrGlobal = (window as any).tmrPersistingTemplates as TMRPersistingTemplates;

  if (!tmrGlobal || !tmrGlobal.config) {
    console.error('[TMR Persisting Templates] Cannot create development UI: tmrPersistingTemplates global not available');
    return;
  }

  const panel = document.createElement('div');
  panel.id = 'tmr-persisting-dev-panel';
  panel.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 20px;
    width: 320px;
    background: #ffffff;
    border: 1px solid #e1e5e9;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    font-size: 14px;
    z-index: 999999;
    max-height: 500px;
    overflow-y: auto;
    transition: opacity 0.3s ease;
  `;

  const header = document.createElement('div');
  header.style.cssText = `
    background: #6366f1;
    color: white;
    padding: 12px 16px;
    border-radius: 7px 7px 0 0;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
  `;
  header.innerHTML = `
    <span>🌹 TMR Templates</span>
    <button id="tmr-toggle-panel" style="background: none; border: none; color: white; cursor: pointer; font-size: 16px;">−</button>
  `;

  const content = document.createElement('div');
  content.id = 'tmr-panel-content';
  content.style.cssText = `
    padding: 16px;
    line-height: 1.5;
  `;

  const statusSection = document.createElement('div');
  statusSection.style.marginBottom = '16px';

  const currentTemplateInfo = tmrGlobal.config.currentTemplate
    ? `<span style="color: #059669; font-weight: 500;">${tmrGlobal.config.currentTemplate}</span>`
    : '<span style="color: #dc2626;">None</span>';

  const currentUrlTemplate = new URLSearchParams(window.location.search).get('view');
  const urlTemplateInfo = currentUrlTemplate
    ? `<span style="color: #f59e0b; font-weight: 500;">${currentUrlTemplate}</span>`
    : '<span style="color: #6b7280;">None</span>';

  const savedTemplate = tmrGlobal.storage.get(tmrGlobal.storageKey);
  const savedTemplateInfo = savedTemplate
    ? `<span style="color: #7c3aed; font-weight: 500;">${savedTemplate}</span>`
    : '<span style="color: #6b7280;">None</span>';

  let applicableTemplate: string | null = null;
  if (tmrGlobal.config.currentTemplate && tmrGlobal.isValidTemplate(tmrGlobal.config.currentTemplate)) {
    applicableTemplate = tmrGlobal.config.currentTemplate;
  } else if (savedTemplate && tmrGlobal.isValidTemplate(savedTemplate)) {
    const templateConfig = tmrGlobal.config.persistingTemplates.find(function (c: TemplateConfig) {
      return c.template === savedTemplate;
    });

    if (templateConfig) {
      if (templateConfig.global === true) {
        applicableTemplate = savedTemplate;
      } else if (templateConfig.surfaces && templateConfig.surfaces.includes(tmrGlobal.config.currentPage)) {
        applicableTemplate = savedTemplate;
      }
    }
  }

  const applicableTemplateInfo = applicableTemplate
    ? `<span style="color: #059669; font-weight: 500;">${applicableTemplate}</span>`
    : '<span style="color: #6b7280;">None (no valid template for this page)</span>';

  statusSection.innerHTML = `
    <div style="margin-bottom: 12px;">
      <strong style="color: #374151;">Current Status:</strong>
    </div>
    <div style="background: #f9fafb; padding: 12px; border-radius: 6px; margin-bottom: 12px;">
      <div style="margin-bottom: 8px;">
        <strong>Page:</strong> ${tmrGlobal.config.currentPage}
      </div>
      <div style="margin-bottom: 8px;">
        <strong>Active Template:</strong> ${currentTemplateInfo}
      </div>
      <div style="margin-bottom: 8px;">
        <strong>URL Template:</strong> ${urlTemplateInfo}
      </div>
      <div style="margin-bottom: 8px;">
        <strong>Saved Template:</strong> ${savedTemplateInfo}
      </div>
      <div>
        <strong>Applicable Template:</strong> ${applicableTemplateInfo}
      </div>
    </div>
  `;

  const campaignsSection = document.createElement('div');
  campaignsSection.style.marginBottom = '16px';

  let campaignsHtml = '<div style="margin-bottom: 12px;"><strong style="color: #374151;">Active Templates:</strong></div>';

  if (tmrGlobal.config.persistingTemplates.length === 0) {
    campaignsHtml += '<div style="color: #6b7280; font-style: italic;">No active persisting templates</div>';
  } else {
    campaignsHtml += '<div style="background: #f9fafb; padding: 12px; border-radius: 6px; max-height: 150px; overflow-y: auto;">';
    tmrGlobal.config.persistingTemplates.forEach(function (templateConfig: TemplateConfig, index: number) {
      const isGlobal = templateConfig.global === true;
      let surfaceInfo = '';

      if (isGlobal) {
        surfaceInfo = '<span style="color: #059669; font-weight: 500;">Global</span>';
      } else {
        surfaceInfo = templateConfig.surfaces ? templateConfig.surfaces.join(', ') : 'All';
      }

      let targetingInfo = '';
      if (templateConfig.products && templateConfig.products.length > 0) {
        targetingInfo += `<div style="font-size: 11px; color: #9333ea;">Products: ${templateConfig.products.length} specific</div>`;
      }
      if (templateConfig.collections && templateConfig.collections.length > 0) {
        targetingInfo += `<div style="font-size: 11px; color: #9333ea;">Collections: ${templateConfig.collections.length} specific</div>`;
      }

      let timingInfo = '';
      if (templateConfig.start_time || templateConfig.end_time || templateConfig.time_to_live) {
        timingInfo = '<div style="font-size: 11px; color: #dc2626;">';
        if (templateConfig.start_time) {
          const startDate = new Date(templateConfig.start_time).toLocaleDateString();
          timingInfo += `Start: ${startDate}`;
        }
        if (templateConfig.end_time) {
          const endDate = new Date(templateConfig.end_time).toLocaleDateString();
          timingInfo += templateConfig.start_time ? ` | End: ${endDate}` : `End: ${endDate}`;
        }
        if (templateConfig.time_to_live) {
          timingInfo += (templateConfig.start_time || templateConfig.end_time) ? ` | TTL: ${templateConfig.time_to_live}` : `TTL: ${templateConfig.time_to_live}`;
        }
        timingInfo += '</div>';
      }

      campaignsHtml += `
        <div style="margin-bottom: 8px; padding: 8px; background: white; border-radius: 4px; border-left: 3px solid #6366f1; cursor: pointer; transition: background-color 0.2s ease;" 
             onclick="window.location.href='/?view=${encodeURIComponent(templateConfig.template)}'" 
             onmouseover="this.style.backgroundColor='#f3f4f6'" 
             onmouseout="this.style.backgroundColor='white'">
          <div style="font-weight: 500; color: #374151;">${templateConfig.template}</div>
          <div style="font-size: 12px; color: #6b7280; margin-bottom: 4px;">Target: ${surfaceInfo}</div>
          ${targetingInfo}
          ${timingInfo}
          <div style="font-size: 11px; color: #6366f1; margin-top: 4px;">Click to apply template</div>
        </div>
      `;
    });
    campaignsHtml += '</div>';
  }

  campaignsSection.innerHTML = campaignsHtml;

  const actionsSection = document.createElement('div');
  actionsSection.innerHTML = `
    <div style="margin-bottom: 12px;">
      <strong style="color: #374151;">Actions:</strong>
    </div>
    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
      <button id="tmr-clear-template" style="
        background: #dc2626;
        color: white;
        border: none;
        padding: 8px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
      ">Clear Saved Template</button>
      <button id="tmr-go-home-clean" style="
        background: #059669;
        color: white;
        border: none;
        padding: 8px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
      ">Go Home (No Template)</button>
    </div>
  `;

  panel.appendChild(header);
  content.appendChild(statusSection);
  content.appendChild(campaignsSection);
  content.appendChild(actionsSection);
  panel.appendChild(content);

  document.body.appendChild(panel);

  let isCollapsed = false;
  const toggleButton = document.getElementById('tmr-toggle-panel') as HTMLButtonElement;
  toggleButton.addEventListener('click', function () {
    isCollapsed = !isCollapsed;
    content.style.display = isCollapsed ? 'none' : 'block';
    this.textContent = isCollapsed ? '+' : '−';
    panel.style.width = isCollapsed ? 'auto' : '320px';
  });

  const clearButton = document.getElementById('tmr-clear-template') as HTMLButtonElement;
  clearButton.addEventListener('click', function () {
    tmrGlobal.storage.remove(tmrGlobal.storageKey);
    tmrGlobal.storage.remove('tmr_persisting_template_timestamp');

    const savedSpan = statusSection.querySelector('div:last-child span:last-child') as HTMLElement;
    if (savedSpan) {
      savedSpan.innerHTML = '<span style="color: #6b7280;">None</span>';
    }

    this.textContent = 'Cleared!';
    this.style.background = '#059669';
    setTimeout(() => {
      this.textContent = 'Clear Saved Template';
      this.style.background = '#dc2626';
    }, 1500);
  });

  const homeButton = document.getElementById('tmr-go-home-clean') as HTMLButtonElement;
  homeButton.addEventListener('click', function () {
    window.location.href = '/';
  });

  setTimeout(function () {
    if (panel && panel.parentNode) {
      panel.style.opacity = '0.8';
    }
  }, 5000);

  panel.addEventListener('mouseenter', function () {
    this.style.opacity = '1';
  });

  panel.addEventListener('mouseleave', function () {
    this.style.opacity = '0.8';
  });
}

/**
 * Initialize development UI if conditions are met
 * Note: This script is only loaded when tmrPersistingTemplates global is properly initialized
 */
const tmrGlobal = (window as any).tmrPersistingTemplates as TMRPersistingTemplates;
if (tmrGlobal && tmrGlobal.config) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createDevelopmentUI);
  } else {
    createDevelopmentUI();
  }
} else {
  // This should rarely happen since the script is only loaded when global is available
  console.error('[TMR Persisting Templates] Unexpected error: tmrPersistingTemplates global not found despite conditional loading');
}
