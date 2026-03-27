(function () {
  "use strict";

  interface TMRPackageProtectionConfig {
    debugMode?: boolean;
    protectionProductId: string;
    protectionVariantId: string;
    standardVariants?: Array<{ id: string; price: string }>;
    calculatedProtectionPrice: number;
    protectionPercentage: number;
    implementationType: 'plus' | 'standard';
    initialCurrency: string;
    defaultEnabled?: boolean;
    targetSelectors?: string;
    insertionMethod?: string;
    ignoreSelectors?: string;
    translations: { [key: string]: string };
    themeIntegration?: {
      cartUpdateMethod?: string;
      cartUpdateName?: string;
      cartUpdateTarget?: string;
      cartUpdatePubSubFunction?: string;
      cartUpdateDetail?: string | object;
    };
    marketsConfig?: Array<{
      iso: string;
      maxOrderValue?: number | string;
    }>;
    currentCountry?: string;
    visualPreviewMode?: boolean;
    tooltipConfig: {
      displayType: string;
      iconOnly?: string;
      customText?: string;
    };
    faviconUrl?: string;
    popupLinks?: {
      fileClaim?: string;
      privacy?: string;
      terms?: string;
    };
  }

  interface CartData {
    items: Array<{
      product_id: number;
      variant_id: number;
      line_price: number;
      original_line_price?: number;
    }>;
    total_price: number;
  }

  interface TMRPackageProtectionGlobal {
    config?: TMRPackageProtectionConfig;
    manager?: PackageProtectionManager;
    init?: () => Promise<PackageProtectionComponent[]>;
    getInstance?: () => PackageProtectionComponent | null;
    getInstances?: () => PackageProtectionComponent[];
    getManager?: () => PackageProtectionManager;
    removeInstance?: () => void;
    destroy?: () => void;
    updatePrice?: () => Promise<void>;
    setProtectionEnabled?: (enabled: boolean) => void;
    getProtectionState?: () => any;
  }

  (window as any).TMRPackageProtection = (window as any).TMRPackageProtection || {};

  const debugLog = (message: string, ...data: any[]): void => {
    if ((window as any).TMRPackageProtection.config?.debugMode) {
      if (data.length > 0) {
        console.debug(message, ...data);
      } else {
        console.debug(message);
      }
    }
  };

  class PackageProtectionUtils {
    static getCacheBustingCartUrl(): string {
      return `/cart.js?_=${Date.now()}`;
    }

    static formatPrice(priceInCents: number): string {
      return (priceInCents / 100).toFixed(2);
    }

    static createPriceDisplay(currency: string, priceInCents: number): string {
      return `${currency}${this.formatPrice(priceInCents)}`;
    }

    static filterProtectionItems(cartData: CartData, config: TMRPackageProtectionConfig): any[] {
      return cartData.items.filter(item => {
        const itemProductId = item.product_id?.toString();
        const itemVariantId = item.variant_id?.toString();

        return itemProductId === config.protectionProductId ||
          itemVariantId === config.protectionVariantId ||
          (config.standardVariants && config.standardVariants.some(variant =>
            variant.id === itemVariantId
          ));
      });
    }

    static calculateCartTotalExcludingProtection(cartData: CartData, config: TMRPackageProtectionConfig): number {
      let total = 0;
      cartData.items.forEach(item => {
        const itemProductId = item.product_id?.toString();
        const itemVariantId = item.variant_id?.toString();

        if (itemProductId === config.protectionProductId ||
          itemVariantId === config.protectionVariantId ||
          (config.standardVariants && config.standardVariants.some(variant =>
            variant.id === itemVariantId
          ))) {
          return;
        }

        total += item.original_line_price || item.line_price || 0;
      });
      return total;
    }

    static findBestStandardVariant(config: TMRPackageProtectionConfig, targetPrice: number | null = null): any {
      const { standardVariants, calculatedProtectionPrice } = config;

      if (!standardVariants?.length) return null;

      const targetPriceValue = targetPrice !== null
        ? targetPrice
        : calculatedProtectionPrice;

      const suitableVariants = standardVariants
        .filter(variant => parseFloat(variant.price) >= targetPriceValue)
        .sort((a, b) => parseFloat(a.price) - parseFloat(b.price));

      return suitableVariants.length > 0
        ? suitableVariants[0]
        : standardVariants.reduce((highest, current) =>
          parseFloat(current.price) > parseFloat(highest.price) ? current : highest
        );
    }

    static loadProtectionState(defaultValue: boolean = false): boolean {
      try {
        const extensionStorage = localStorage.getItem('extensionStorage');
        if (extensionStorage) {
          const extensionData = JSON.parse(extensionStorage);
          const protectionKey = Object.keys(extensionData).find(key =>
            key.endsWith('tmr-package-protection')
          );
          if (protectionKey && extensionData[protectionKey] !== undefined) {
            return extensionData[protectionKey] === 'true' || extensionData[protectionKey] === true;
          }
        }

        const stored = localStorage.getItem('tmr-package-protection');
        let state = defaultValue;
        if (stored !== null) state = JSON.parse(stored);
        return state;
      } catch (error) {
        debugLog('Package Protection: Failed to load protection state:', error);
        return defaultValue;
      }
    }

    static saveProtectionState(enabled: boolean): void {
      try {
        localStorage.setItem('tmr-package-protection', JSON.stringify(enabled));
        const extensionStorage = localStorage.getItem('extensionStorage');
        if (extensionStorage) {
          const extensionData = JSON.parse(extensionStorage);
          const protectionKey = Object.keys(extensionData).find(key =>
            key.endsWith('tmr-package-protection')
          );
          if (protectionKey) {
            extensionData[protectionKey] = enabled.toString();
            localStorage.setItem('extensionStorage', JSON.stringify(extensionData));
          }
        }
      } catch (error) {
        debugLog('Package Protection: Failed to save protection state:', error);
      }
    }

    static getTranslation(config: TMRPackageProtectionConfig, key: string): string {
      const value = config.translations[key];
      if (typeof value !== 'string') return value;
      const txt = document.createElement('textarea');
      txt.innerHTML = value;
      return txt.value;
    }

    static triggerCartUpdate(config: TMRPackageProtectionConfig): void {
      if (!config || !config.themeIntegration) {
        window.location.reload();
        return;
      }

      const { cartUpdateMethod, cartUpdateName, cartUpdateTarget, cartUpdatePubSubFunction, cartUpdateDetail } = config.themeIntegration;

      if (!cartUpdateMethod || cartUpdateMethod === 'refresh') {
        debugLog('Package Protection: Using page refresh method');
        window.location.reload();
        return;
      }

      if (!cartUpdateName || cartUpdateName.trim() === '') {
        debugLog('Package Protection: No event/topic name configured, falling back to page refresh');
        window.location.reload();
        return;
      }

      try {
        let detail: any = {};
        if (cartUpdateDetail) {
          try {
            detail = typeof cartUpdateDetail === 'string'
              ? JSON.parse(cartUpdateDetail)
              : cartUpdateDetail;
          } catch (parseError) {
            debugLog('Package Protection: Invalid JSON in cartUpdateDetail, using empty object:', parseError);
            detail = {};
          }
        }

        const enrichedDetail = {
          source: 'tmr-package-protection',
          timestamp: Date.now(),
          ...detail
        };

        if (cartUpdateMethod === 'event') {
          this.triggerCustomEvent(cartUpdateName.trim(), cartUpdateTarget, enrichedDetail);
        } else if (cartUpdateMethod === 'pubsub') {
          this.triggerPubSub(cartUpdateName.trim(), cartUpdatePubSubFunction, enrichedDetail);
        } else {
          debugLog('Package Protection: Unknown cart update method, falling back to page refresh:', cartUpdateMethod);
          window.location.reload();
        }

      } catch (error) {
        debugLog('Package Protection: Failed to trigger cart update, falling back to page refresh:', error);
        window.location.reload();
      }
    }

    static triggerCustomEvent(eventName: string, targetSelector: string | undefined, detail: any): void {
      const customEvent = new CustomEvent(eventName, {
        detail: detail,
        bubbles: true,
        cancelable: true
      });

      let targetElement: Element | Document = document;
      if (targetSelector && targetSelector.trim() !== '') {
        try {
          const element = document.querySelector(targetSelector.trim());
          if (element) {
            targetElement = element;
          } else {
            debugLog('Package Protection: Target element not found, using document:', targetSelector);
          }
        } catch (selectorError) {
          debugLog('Package Protection: Invalid selector for event target, using document:', selectorError);
        }
      }

      targetElement.dispatchEvent(customEvent);
      debugLog('Package Protection: Dispatched custom event:', eventName, 'on:', targetElement, 'with detail:', detail);
    }

    static triggerPubSub(topicName: string, functionName: string | undefined, payload: any): void {
      const pubSubFunctionName = functionName && functionName.trim() !== '' ? functionName.trim() : 'publish';

      if (typeof (window as any)[pubSubFunctionName] !== 'function') {
        debugLog(`Package Protection: Pub/Sub function '${pubSubFunctionName}' not found on window, falling back to page refresh`);
        window.location.reload();
        return;
      }

      try {
        (window as any)[pubSubFunctionName](topicName, payload);
        debugLog('Package Protection: Called pub/sub function:', pubSubFunctionName, 'with topic:', topicName, 'and payload:', payload);
      } catch (pubSubError) {
        debugLog('Package Protection: Error calling pub/sub function, falling back to page refresh:', pubSubError);
        window.location.reload();
      }
    }

    static async removeProtectionFromCart(cartData: CartData, config: TMRPackageProtectionConfig): Promise<void> {
      const protectionItems = this.filterProtectionItems(cartData, config);

      if (protectionItems.length === 0) return;

      try {
        for (const item of protectionItems) {
          const formData = new FormData();
          formData.append('id', item.variant_id);
          formData.append('quantity', '0');

          await fetch('/cart/change.js', {
            method: 'POST',
            body: formData,
            headers: { 'Accept': 'application/json' }
          });
        }

        this.triggerCartUpdate(config);
      } catch (error) {
        debugLog('Failed to remove protection from cart:', error);
      }
    }

    static async checkAndRemoveOrphanedProtection(config: TMRPackageProtectionConfig): Promise<void> {
      if (!config || config.implementationType !== 'standard') return;

      try {
        const response = await fetch(this.getCacheBustingCartUrl(), {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });

        if (!response.ok) return;

        const cartData = await response.json();
        const protectionItems = this.filterProtectionItems(cartData, config);

        if (protectionItems.length > 0) {
          debugLog('Package Protection: Found protection items in cart after back button, removing them');
          await this.removeProtectionFromCart(cartData, config);
        }
      } catch (error) {
        debugLog('Package Protection: Failed to check for orphaned protection:', error);
      }
    }

    static showPriceLoadingState(): void {
      document.querySelectorAll('[data-tmr-package-protection]').forEach(container => {
        (container as HTMLElement).setAttribute('data-tmr-price-loading', 'true');
      });

      document.querySelectorAll('[data-tmr-package-protection] .tmr-price-wrapper').forEach(el => {
        el.classList.add('tmr-price-loading');
      });

      document.querySelectorAll('[data-tmr-package-protection] .tmr-protection-checkbox').forEach(checkbox => {
        const checkboxEl = checkbox as HTMLInputElement;
        checkboxEl.setAttribute('data-original-checked', checkboxEl.checked.toString());
        checkboxEl.disabled = true;
        checkboxEl.checked = true;
        checkboxEl.classList.add('tmr-checkbox-loading');
      });

      const modalPriceContainer = document.querySelector('#tmr-package-protection-modal .tmr-modal-price-container');
      if (modalPriceContainer) {
        modalPriceContainer.classList.add('tmr-price-loading');
      }

      const modalCheckbox = document.querySelector('#tmr-package-protection-modal .tmr-modal-checkbox') as HTMLInputElement;
      if (modalCheckbox) {
        modalCheckbox.setAttribute('data-original-checked', modalCheckbox.checked.toString());
        modalCheckbox.disabled = true;
        modalCheckbox.checked = true;
        modalCheckbox.classList.add('tmr-checkbox-loading');
      }
    }

    static removePriceLoadingState(): void {
      document.querySelectorAll('[data-tmr-package-protection]').forEach(container => {
        (container as HTMLElement).removeAttribute('data-tmr-price-loading');
      });

      document.querySelectorAll('[data-tmr-package-protection] .tmr-price-wrapper').forEach(el => {
        el.classList.remove('tmr-price-loading');
      });

      document.querySelectorAll('[data-tmr-package-protection] .tmr-protection-checkbox').forEach(checkbox => {
        const checkboxEl = checkbox as HTMLInputElement;
        const originalChecked = checkboxEl.getAttribute('data-original-checked');

        checkboxEl.disabled = false;
        checkboxEl.checked = originalChecked === 'true';
        checkboxEl.classList.remove('tmr-checkbox-loading');
        checkboxEl.removeAttribute('data-original-checked');
      });

      const modalPriceContainer = document.querySelector('#tmr-package-protection-modal .tmr-modal-price-container');
      if (modalPriceContainer) {
        modalPriceContainer.classList.remove('tmr-price-loading');
      }

      const modalCheckbox = document.querySelector('#tmr-package-protection-modal .tmr-modal-checkbox') as HTMLInputElement;
      if (modalCheckbox) {
        const originalChecked = modalCheckbox.getAttribute('data-original-checked');

        modalCheckbox.disabled = false;
        modalCheckbox.checked = originalChecked === 'true';
        modalCheckbox.classList.remove('tmr-checkbox-loading');
        modalCheckbox.removeAttribute('data-original-checked');
      }
    }

    static recalculateProtectionPrice(cartData: CartData, config: TMRPackageProtectionConfig): number {
      const cartTotalExcludingProtection = this.calculateCartTotalExcludingProtection(cartData, config);
      let newProtectionPrice: number;

      if (config.implementationType === 'plus') {
        const protectionPercentage = config.protectionPercentage / 100;
        newProtectionPrice = cartTotalExcludingProtection * protectionPercentage;
      } else {
        const targetPrice = cartTotalExcludingProtection * (config.protectionPercentage / 100);
        const bestVariant = this.findBestStandardVariant(config, targetPrice);
        newProtectionPrice = bestVariant ? parseFloat(bestVariant.price) : 0;
      }

      return newProtectionPrice;
    }

    static insertElementIntoTarget(element: HTMLElement, target: HTMLElement, insertionMethod: string = 'appendChild'): HTMLElement | null {
      if (!element || !target) return null;

      const clone = element.cloneNode(true) as HTMLElement;
      let insertedElement: HTMLElement | null = null;

      try {
        if (insertionMethod === 'appendChild') {
          target.appendChild(clone);
          insertedElement = target.lastElementChild as HTMLElement;
        } else if (insertionMethod === 'insertAfter') {
          target.parentNode?.insertBefore(clone, target.nextSibling);
          insertedElement = target.nextElementSibling as HTMLElement;
        } else if (insertionMethod === 'insertBefore') {
          target.parentNode?.insertBefore(clone, target);
          insertedElement = target.previousElementSibling as HTMLElement;
        } else if (insertionMethod === 'prepend') {
          target.insertBefore(clone, target.firstChild);
          insertedElement = target.firstElementChild as HTMLElement;
        }
      } catch (insertError) {
        debugLog(`Package Protection: Failed to insert element:`, insertError);
        return null;
      }

      return insertedElement;
    }

    static parseTargetSelectors(targetSelectors: string): string[] {
      if (!targetSelectors) return [];
      return targetSelectors.split(',').map(s => s.trim());
    }

    static hasValidTargets(config: TMRPackageProtectionConfig): boolean {
      const loadingElements = this.getAllLoadingElements();
      if (loadingElements.length > 0) {
        return true;
      }

      if (!config || !config.targetSelectors) return false;

      const selectors = this.parseTargetSelectors(config.targetSelectors);
      return selectors.some(selector => {
        try {
          return document.querySelectorAll(selector).length > 0;
        } catch (error) {
          return false;
        }
      });
    }

    static isMarketAllowed(config: TMRPackageProtectionConfig): boolean {
      if (!config || !config.currentCountry) {
        return true;
      }

      if (!config.marketsConfig || !Array.isArray(config.marketsConfig) || config.marketsConfig.length === 0) {
        return true;
      }

      const currentCountry = config.currentCountry;
      const marketConfig = config.marketsConfig.find(market => market.iso === currentCountry);
      return !!marketConfig;
    }

    static isCartValueWithinLimit(cartTotal: number, config: TMRPackageProtectionConfig): boolean {
      if (!config || !config.currentCountry) {
        return true;
      }

      if (!config.marketsConfig || !Array.isArray(config.marketsConfig) || config.marketsConfig.length === 0) {
        return true;
      }

      const currentCountry = config.currentCountry;
      const marketConfig = config.marketsConfig.find(market => market.iso === currentCountry);

      if (!marketConfig) {
        return false;
      }

      const maxOrderValue = marketConfig.maxOrderValue;
      if (!maxOrderValue || maxOrderValue === 0) {
        return true;
      }

      const maxOrderValueNum = typeof maxOrderValue === 'string'
        ? parseFloat(maxOrderValue)
        : maxOrderValue;

      if (maxOrderValueNum <= 0 || isNaN(maxOrderValueNum)) {
        return true;
      }

      const cartTotalInCents = Math.round(cartTotal * 100);
      const maxOrderValueInCents = Math.round(maxOrderValueNum * 100);
      const isWithinLimit = cartTotalInCents <= maxOrderValueInCents;
      return isWithinLimit;
    }

    static shouldRenderProtection(cartData: CartData, config: TMRPackageProtectionConfig): boolean {
      const marketAllowed = this.isMarketAllowed(config);
      if (!marketAllowed) {
        debugLog('Package Protection: Not rendering - market not allowed', {
          currentCountry: config?.currentCountry,
          marketsConfig: config?.marketsConfig
        });
        return false;
      }

      const cartTotalExcludingProtection = this.calculateCartTotalExcludingProtection(cartData, config);
      debugLog('Package Protection: Cart total for validation', {
        cartTotalExcludingProtection,
        cartTotalInTargetCurrency: cartTotalExcludingProtection / 100
      });

      const cartValueWithinLimit = this.isCartValueWithinLimit(cartTotalExcludingProtection / 100, config);
      if (!cartValueWithinLimit) {
        const currentMarketConfig = config?.marketsConfig?.find(market => market.iso === config?.currentCountry);
        debugLog('Package Protection: Not rendering - cart value exceeds limit', {
          cartTotal: cartTotalExcludingProtection / 100,
          maxOrderValue: currentMarketConfig?.maxOrderValue
        });
        return false;
      }

      debugLog('Package Protection: All validation passed, should render', {
        marketAllowed,
        cartValueWithinLimit,
        cartTotal: cartTotalExcludingProtection / 100
      });
      return true;
    }

    static getAllProtectionElements(): NodeListOf<Element> {
      return document.querySelectorAll('[data-tmr-package-protection]');
    }

    static getAllLoadingElements(): NodeListOf<Element> {
      return document.querySelectorAll('[data-tmr-package-protection-loading]');
    }

    static getAllPriceLoadingElements(): NodeListOf<Element> {
      return document.querySelectorAll('[data-tmr-package-protection][data-tmr-price-loading="true"]');
    }

    static isElementInPriceLoadingState(element: Element): boolean {
      return element.hasAttribute('data-tmr-price-loading') && element.getAttribute('data-tmr-price-loading') === 'true';
    }

    static syncCheckboxes(isEnabled: boolean): void {
      const checkboxes = document.querySelectorAll('[data-tmr-package-protection] .tmr-protection-checkbox') as NodeListOf<HTMLInputElement>;
      checkboxes.forEach(checkbox => {
        checkbox.checked = isEnabled;
      });

      const modalCheckbox = document.querySelector('#tmr-package-protection-modal .tmr-modal-checkbox') as HTMLInputElement;
      if (modalCheckbox) modalCheckbox.checked = isEnabled;
    }

    static setupElementEventListeners(element: HTMLElement, handlers: any): void {
      if (!element) {
        return;
      }

      const checkbox = element.querySelector('.tmr-protection-checkbox') as HTMLInputElement;
      const toggleBtn = element.querySelector('.tmr-toggle-btn') as HTMLButtonElement;
      const tooltipBtn = element.querySelector('.tmr-tooltip-btn') as HTMLButtonElement;

      if (checkbox && handlers.onProtectionToggle) {
        checkbox.addEventListener('change', handlers.onProtectionToggle);
        if (handlers.initialCheckboxState !== undefined) {
          checkbox.checked = handlers.initialCheckboxState;
        }
      }

      if (toggleBtn && handlers.onToggle) {
        toggleBtn.addEventListener('click', handlers.onToggle);
      }

      if (tooltipBtn && handlers.onModalOpen) {
        tooltipBtn.addEventListener('click', handlers.onModalOpen);
      }
    }

    static handleToggleExpansion(event: Event, config: TMRPackageProtectionConfig): boolean {
      if (!event) {
        return false;
      }

      event.preventDefault();
      event.stopPropagation();

      let button = event.target as HTMLElement;
      if (!button.classList.contains('tmr-toggle-btn')) {
        button = button.closest('.tmr-toggle-btn') as HTMLElement;
        if (!button) {
          return false;
        }
      }

      const container = button.closest('.tmr-package-protection-container') as HTMLElement;
      if (!container) {
        return false;
      }

      const details = container.querySelector('.tmr-protection-details') as HTMLElement;
      const toggleText = container.querySelector('.tmr-toggle-text') as HTMLElement;

      if (!details || !toggleText) {
        return false;
      }

      const shouldExpand = details.style.display !== 'block';
      details.style.display = shouldExpand ? 'block' : 'none';

      const textKey = shouldExpand ? 'seeLess' : 'seeWhy';
      const arrow = shouldExpand ? '▲' : '▼';
      const translation = this.getTranslation(config, textKey);
      toggleText.innerHTML = `${translation} ${arrow}`;

      return shouldExpand;
    }

    static updateAllPriceDisplays(config: TMRPackageProtectionConfig): void {
      if (!config) return;

      const priceDisplay = this.createPriceDisplay(config.initialCurrency, config.calculatedProtectionPrice);

      const summaryElements = document.querySelectorAll('[data-tmr-package-protection] .tmr-protection-summary');
      summaryElements.forEach(element => {
        const priceElement = element.querySelector('.tmr-price-value') as HTMLElement;
        if (priceElement) {
          priceElement.textContent = priceDisplay;
        } else {
          const summaryTemplate = this.getTranslation(config, 'summary') || 'Protection: {price}';
          const protectionSummary = summaryTemplate.replace('{price}',
            `<span class="tmr-price-wrapper">
              <span class="tmr-price-value">${priceDisplay}</span>
            </span>`);
          element.innerHTML = protectionSummary;
        }
      });

      const manager = (window as any).TMRPackageProtection.getManager();
      if (manager && manager.modal) {
        manager.modal.updatePrice();
      }
    }

    static isCartForm(element: HTMLElement): boolean {
      if (!element || element.tagName !== 'FORM') return false;

      const action = element.getAttribute('action') || '';
      const rootPath = (window as any).Shopify?.routes?.root || '/';
      const expectedCartPath = rootPath.endsWith('/') ? `${rootPath}cart` : `${rootPath}/cart`;

      return action.includes('/cart') ||
        action.startsWith('cart') ||
        action.startsWith('/cart') ||
        action.includes('/cart/') ||
        action === expectedCartPath ||
        action.startsWith(expectedCartPath);
    }

    static findCartForm(element: HTMLElement): HTMLFormElement | null {
      const rootPath = (window as any).Shopify?.routes?.root || '/';
      const expectedCartPath = rootPath.endsWith('/') ? `${rootPath}cart` : `${rootPath}/cart`;

      return element.closest('form[action*="/cart"], form[action^="cart"], form[action*="/cart/"], form[action^="/cart"]') as HTMLFormElement ||
        element.closest(`form[action="${expectedCartPath}"], form[action^="${expectedCartPath}"]`) as HTMLFormElement ||
        Array.from(document.querySelectorAll('form')).find(form => {
          const action = form.getAttribute('action') || '';
          return (action === expectedCartPath || action.startsWith(expectedCartPath)) && form.contains(element);
        }) as HTMLFormElement || null;
    }
  }

  class PackageProtectionModal {
    private config: TMRPackageProtectionConfig;
    private modal: HTMLElement | null = null;
    private previouslyFocusedElement: HTMLElement | null = null;
    private isProtectionEnabled: boolean = false;
    private isPriceLoading: boolean = false;
    private currency: string;

    constructor(config: TMRPackageProtectionConfig) {
      this.config = config;
      this.isProtectionEnabled = false;
      this.isPriceLoading = false;
      this.currency = config.initialCurrency;

      this.handleModalClose = this.handleModalClose.bind(this);
      this.handleKeyDown = this.handleKeyDown.bind(this);
      this.handleModalProtectionToggle = this.handleModalProtectionToggle.bind(this);

      this.createModal();
    }

    createModal(): void {
      if (document.getElementById('tmr-package-protection-modal')) {
        this.modal = document.querySelector('#tmr-package-protection-modal .tmr-protection-modal');
        this.setupModalEventListeners();
        return;
      }

      const priceDisplay = PackageProtectionUtils.createPriceDisplay(this.currency, this.config.calculatedProtectionPrice);

      const featureKeys = ['protection', 'instant', 'claim', 'carbon'];
      const features = featureKeys.map(key => `
        <div class="tmr-feature-item">
          <span class="tmr-feature-bullet">•</span>
          <div class="tmr-feature-content">
            <div class="tmr-feature-title">${PackageProtectionUtils.getTranslation(this.config, `popup${key.charAt(0).toUpperCase() + key.slice(1)}Title`)}</div>
            <div class="tmr-feature-description">${PackageProtectionUtils.getTranslation(this.config, `popup${key.charAt(0).toUpperCase() + key.slice(1)}Desc`)}</div>
          </div>
        </div>
      `).join('');

      const modalContainer = document.createElement('div');
      modalContainer.id = 'tmr-package-protection-modal';
      modalContainer.innerHTML = `
        <div class="tmr-protection-modal" style="display: none;" role="dialog" aria-modal="true" aria-labelledby="tmr-modal-title">
          <div class="tmr-modal-backdrop"></div>
          <div class="tmr-modal-content" tabindex="-1">
            <div class="tmr-modal-header">
              <h2 id="tmr-modal-title" class="tmr-modal-title">
                ${this.isProtectionEnabled ? PackageProtectionUtils.getTranslation(this.config, 'popupTitleSelected') : PackageProtectionUtils.getTranslation(this.config, 'popupTitleUnselected')}
              </h2>
              <button class="tmr-modal-close" aria-label="Close modal" type="button">&times;</button>
            </div>

            <div class="tmr-modal-body">
              <div class="tmr-modal-control">
                <label class="tmr-modal-checkbox-label">
                  <input type="checkbox" class="tmr-modal-checkbox" ${this.isProtectionEnabled ? 'checked' : ''}>
                  <span class="tmr-modal-label-text">${PackageProtectionUtils.getTranslation(this.config, 'label')}</span>
                </label>
                <span class="tmr-modal-price-container${this.isPriceLoading ? ' tmr-price-loading' : ''}">
                  <span class="tmr-price-value">${priceDisplay}</span>
                </span>
              </div>

              <div class="tmr-modal-subtitle">
                <h3>${PackageProtectionUtils.getTranslation(this.config, 'popupSubtitle')}</h3>
              </div>

              <div class="tmr-modal-features">${features}</div>
              <div class="tmr-modal-divider"></div>

              <div class="tmr-modal-disclaimer">
                <p>${PackageProtectionUtils.getTranslation(this.config, 'popupDisclaimer')}</p>
              </div>
              ${this.createModalLinksHTML()}
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(modalContainer);
      this.modal = modalContainer.querySelector('.tmr-protection-modal');
      this.setupModalEventListeners();
    }

    createModalLinksHTML(): string {
      const links = this.config.popupLinks;
      const translations = this.config.translations;

      if (!links || (!links.fileClaim && !links.privacy && !links.terms)) {
        return '';
      }

      const linkItems: string[] = [];

      if (links.fileClaim) {
        linkItems.push(`<a href="${links.fileClaim}" target="_blank" rel="noopener noreferrer">${translations.popupFileClaim}</a>`);
      }

      if (links.privacy) {
        linkItems.push(`<a href="${links.privacy}" target="_blank" rel="noopener noreferrer">${translations.popupPrivacy}</a>`);
      }

      if (links.terms) {
        linkItems.push(`<a href="${links.terms}" target="_blank" rel="noopener noreferrer">${translations.popupTerms}</a>`);
      }

      if (linkItems.length === 0) {
        return '';
      }

      return `<div class="tmr-modal-links">${linkItems.join('')}</div>`;
    }

    setupModalEventListeners(): void {
      if (!this.modal) return;

      const closeBtn = this.modal.querySelector('.tmr-modal-close') as HTMLButtonElement;
      const modalCheckbox = this.modal.querySelector('.tmr-modal-checkbox') as HTMLInputElement;
      const backdrop = this.modal.querySelector('.tmr-modal-backdrop') as HTMLElement;

      closeBtn.addEventListener('click', this.handleModalClose);
      modalCheckbox.addEventListener('change', this.handleModalProtectionToggle);
      backdrop.addEventListener('click', this.handleModalClose);
      this.modal.addEventListener('keydown', this.handleKeyDown);
    }

    updateModalState(isProtectionEnabled: boolean): void {
      this.isProtectionEnabled = isProtectionEnabled;

      if (!this.modal) return;

      const modalCheckbox = this.modal.querySelector('.tmr-modal-checkbox') as HTMLInputElement;
      const modalTitle = this.modal.querySelector('.tmr-modal-title') as HTMLElement;

      modalCheckbox.checked = isProtectionEnabled;
      modalTitle.textContent = isProtectionEnabled ?
        PackageProtectionUtils.getTranslation(this.config, 'popupTitleSelected') :
        PackageProtectionUtils.getTranslation(this.config, 'popupTitleUnselected');
    }

    updatePrice(): void {
      const priceDisplay = PackageProtectionUtils.createPriceDisplay(this.currency, this.config.calculatedProtectionPrice);

      const modalPriceValue = this.modal?.querySelector('.tmr-price-value') as HTMLElement;
      if (modalPriceValue) modalPriceValue.textContent = priceDisplay;
    }

    handleModalProtectionToggle(event: Event): void {
      const target = event.target as HTMLInputElement;
      const isEnabled = target.checked;
      (window as any).TMRPackageProtection.setProtectionEnabled(isEnabled);
    }

    handleModalClose(event: Event): void {
      event.preventDefault();
      this.closeModal();
    }

    handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        this.closeModal();
      } else if (event.key === 'Tab') {
        this.trapFocus(event);
      }
    }

    openModal(): void {
      this.previouslyFocusedElement = document.activeElement as HTMLElement;

      document.body.style.overflow = 'hidden';
      document.body.classList.add('tmr-modal-open');

      const modalContainer = this.modal?.closest('#tmr-package-protection-modal') as HTMLElement;
      if (modalContainer) {
        document.body.appendChild(modalContainer);
      }

      if (this.modal) {
        this.modal.style.display = 'flex';
        this.modal.setAttribute('aria-hidden', 'false');

        const modalCheckbox = this.modal.querySelector('.tmr-modal-checkbox') as HTMLInputElement;
        modalCheckbox.checked = this.isProtectionEnabled;

        requestAnimationFrame(() => {
          const focusable = this.getFocusableElements();
          if (focusable.length > 0) {
            focusable[0].focus();
          }
        });
      }
    }

    closeModal(): void {
      if (this.modal) {
        this.modal.style.display = 'none';
        this.modal.setAttribute('aria-hidden', 'true');
      }

      document.body.style.overflow = '';
      document.body.classList.remove('tmr-modal-open');

      if (this.previouslyFocusedElement) {
        this.previouslyFocusedElement.focus();
        this.previouslyFocusedElement = null;
      }
    }

    trapFocus(event: KeyboardEvent): void {
      const focusableElements = this.getFocusableElements();
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey) {
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }

    getFocusableElements(): HTMLElement[] {
      if (!this.modal) return [];

      const selectors = [
        'button:not([disabled])',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        'a[href]',
        '[tabindex]:not([tabindex="-1"])'
      ];

      return Array.from(this.modal.querySelectorAll(selectors.join(', '))) as HTMLElement[];
    }

    destroy(): void {
      const modalContainer = document.getElementById('tmr-package-protection-modal');
      if (modalContainer) {
        if (this.modal && this.modal.style.display !== 'none') this.closeModal();
        modalContainer.remove();
      }
    }
  }

  class PackageProtectionComponent {
    private config: TMRPackageProtectionConfig;
    public element: HTMLElement | null = null;
    private isExpanded: boolean = false;
    private isProtectionEnabled: boolean;
    private isPriceLoading: boolean = false;
    private currency: string;

    constructor(config: TMRPackageProtectionConfig) {
      this.config = config;
      this.isProtectionEnabled = PackageProtectionUtils.loadProtectionState(config.defaultEnabled || false);
      this.currency = config.initialCurrency;

      this.handleToggle = this.handleToggle.bind(this);
      this.handleModalOpen = this.handleModalOpen.bind(this);
      this.handleProtectionToggle = this.handleProtectionToggle.bind(this);
      this.updatePrice = this.updatePrice.bind(this);
      this.handleStorageChange = this.handleStorageChange.bind(this);

      this.createMainUI();

      window.addEventListener('storage', this.handleStorageChange);
    }

    createMainUI(): void {
      const container = document.createElement('div');
      container.className = 'tmr-package-protection-container';
      container.setAttribute('data-tmr-package-protection', 'true');

      const priceDisplay = PackageProtectionUtils.createPriceDisplay(this.currency, this.config.calculatedProtectionPrice);
      const summaryTemplate = PackageProtectionUtils.getTranslation(this.config, 'summary');
      const protectionSummary = summaryTemplate.replace('{price}',
        `<span class="tmr-price-wrapper${this.isPriceLoading ? ' tmr-price-loading' : ''}">
          <span class="tmr-price-value">${priceDisplay}</span>
        </span>`);

      container.innerHTML = `
        <div class="tmr-protection-main">
          <label class="tmr-protection-checkbox-label">
            <input type="checkbox" class="tmr-protection-checkbox" ${this.isProtectionEnabled ? 'checked' : ''}>
            <span class="tmr-protection-summary">${protectionSummary}</span>
          </label>
          <button class="tmr-toggle-btn" type="button">
            <span class="tmr-toggle-text">${PackageProtectionUtils.getTranslation(this.config, 'seeWhy')} ▼</span>
          </button>
        </div>

        <div class="tmr-protection-details" style="display: none;">
          <div class="tmr-benefits">
            <div class="tmr-benefits-header">${PackageProtectionUtils.getTranslation(this.config, 'benefitsHeader').toUpperCase()}</div>
            <table class="tmr-benefits-table">
              <tr>
                <th>${PackageProtectionUtils.getTranslation(this.config, 'benefits').toUpperCase()}</th>
                <th>${PackageProtectionUtils.getTranslation(this.config, 'withCoverage').toUpperCase()}</th>
                <th>${PackageProtectionUtils.getTranslation(this.config, 'noCoverage').toUpperCase()}</th>
              </tr>
              <tr>
                <td class="tmr-benefit-label">${PackageProtectionUtils.getTranslation(this.config, 'refundReplacement')}</td>
                <td><span class="tmr-icon tmr-icon-check">✓</span></td>
                <td><span class="tmr-icon tmr-icon-cross">✕</span></td>
              </tr>
              <tr>
                <td class="tmr-benefit-label">${PackageProtectionUtils.getTranslation(this.config, 'prioritySupport')}</td>
                <td><span class="tmr-icon tmr-icon-check">✓</span></td>
                <td><span class="tmr-icon tmr-icon-cross">✕</span></td>
              </tr>
              <tr>
                <td class="tmr-benefit-label">
                  ${PackageProtectionUtils.getTranslation(this.config, 'protectedBy')}
                  ${this.createTooltipButton()}
                </td>
                <td><span class="tmr-icon tmr-icon-check">✓</span></td>
                <td><span class="tmr-icon tmr-icon-cross">✕</span></td>
              </tr>
            </table>
          </div>
        </div>
      `;

      const checkbox = container.querySelector('.tmr-protection-checkbox') as HTMLInputElement;
      const toggleBtn = container.querySelector('.tmr-toggle-btn') as HTMLButtonElement;
      const tooltipBtn = container.querySelector('.tmr-tooltip-btn') as HTMLButtonElement;

      checkbox.addEventListener('change', this.handleProtectionToggle);
      toggleBtn.addEventListener('click', this.handleToggle);
      tooltipBtn.addEventListener('click', this.handleModalOpen);

      this.element = container;
    }

    createTooltipButton(): string {
      const { tooltipConfig } = this.config;

      switch (tooltipConfig.displayType) {
        case 'icon_only':
          return `<button class="tmr-tooltip-btn" type="button">
                    <img src="${tooltipConfig.iconOnly}" alt="Tooltip icon" class="tmr-tooltip-icon">
                  </button>`;

        case 'store_name_and_icon':
          return `<button class="tmr-tooltip-btn" type="button">
                    <img src="${this.config.faviconUrl}" alt="Store favicon" class="tmr-tooltip-favicon">
                    <span class="tmr-tooltip-text">${PackageProtectionUtils.getTranslation(this.config, 'tooltipText')}</span>
                  </button>`;

        case 'store_name_only':
          return `<button class="tmr-tooltip-btn" type="button">
                    <span class="tmr-tooltip-text">${PackageProtectionUtils.getTranslation(this.config, 'tooltipText')}</span>
                  </button>`;

        case 'custom_text':
          return `<button class="tmr-tooltip-btn" type="button">
                    <span class="tmr-tooltip-text">${tooltipConfig.customText}</span>
                  </button>`;

        case 'custom_text_and_icon':
          return `<button class="tmr-tooltip-btn" type="button">
                    <img src="${this.config.faviconUrl}" alt="Store favicon" class="tmr-tooltip-favicon">
                    <span class="tmr-tooltip-text">${tooltipConfig.customText}</span>
                  </button>`;

        default:
          return `<button class="tmr-tooltip-btn" type="button">
                    <img src="${this.config.faviconUrl}" alt="Store favicon" class="tmr-tooltip-favicon">
                    <span class="tmr-tooltip-text">${PackageProtectionUtils.getTranslation(this.config, 'tooltipText')}</span>
                  </button>`;
      }
    }

    insertIntoTarget(): boolean {
      if (!this.config.targetSelectors) {
        debugLog('Package Protection: No target selectors configured');
        return false;
      }

      if (!this.element) {
        debugLog('Package Protection: No element to insert');
        return false;
      }

      const selectors = PackageProtectionUtils.parseTargetSelectors(this.config.targetSelectors);
      let successfullyInserted = false;

      for (const selector of selectors) {
        try {
          const targets = document.querySelectorAll(selector);
          if (targets.length === 0) continue;

          targets.forEach(target => {
            if (target.querySelector('[data-tmr-package-protection]')) return;

            const insertedElement = PackageProtectionUtils.insertElementIntoTarget(
              this.element!,
              target as HTMLElement,
              this.config.insertionMethod || 'appendChild'
            );

            if (insertedElement) {
              this.setupEventListeners(insertedElement);
              successfullyInserted = true;
            } else {
              debugLog('Package Protection: Failed to find inserted element');
            }
          });

          if (successfullyInserted) break;

        } catch (error) {
          debugLog(`Package Protection: Invalid selector "${selector}":`, error);
        }
      }

      return successfullyInserted;
    }

    setupEventListeners(element: HTMLElement): void {
      PackageProtectionUtils.setupElementEventListeners(element, {
        onProtectionToggle: this.handleProtectionToggle,
        onToggle: this.handleToggle,
        onModalOpen: this.handleModalOpen,
        initialCheckboxState: this.isProtectionEnabled
      });
    }

    handleProtectionToggle(event: Event): void {
      if (!event || !event.target) {
        return;
      }

      const target = event.target as HTMLInputElement;
      this.isProtectionEnabled = target.checked;

      const manager = (window as any).TMRPackageProtection.getManager();
      if (manager) {
        debugLog('Package Protection: Component updating manager state to:', this.isProtectionEnabled);
        manager.setProtectionEnabled(this.isProtectionEnabled);
      } else {
        debugLog('Package Protection: Manager not available, using fallback');
        PackageProtectionUtils.saveProtectionState(this.isProtectionEnabled);
        this.syncCheckboxes();
      }
    }

    handleToggle(event: Event): void {
      this.isExpanded = PackageProtectionUtils.handleToggleExpansion(event, this.config);
    }

    handleModalOpen(event: Event): void {
      event.preventDefault();
      const manager = (window as any).TMRPackageProtection.getManager();
      if (manager && manager.modal) {
        manager.modal.openModal();
      }
    }

    async updatePrice(): Promise<void> {
      if (this.isPriceLoading) return;
      if (this.config.visualPreviewMode) return;

      try {
        this.isPriceLoading = true;
        PackageProtectionUtils.showPriceLoadingState();

        const response = await fetch(PackageProtectionUtils.getCacheBustingCartUrl(), {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });

        if (!response.ok) throw new Error('Failed to fetch cart data');

        const cartData = await response.json();
        await PackageProtectionUtils.removeProtectionFromCart(cartData, this.config);

        this.recalculatePrice(cartData);
      } catch (error) {
        debugLog('Failed to update protection price:', error);
        this.isPriceLoading = false;
        PackageProtectionUtils.removePriceLoadingState();
      }
    }

    recalculatePrice(cartData: CartData): void {
      const shouldRender = PackageProtectionUtils.shouldRenderProtection(cartData, this.config);

      if (!shouldRender) {
        const manager = (window as any).TMRPackageProtection.getManager();
        if (manager) {
          manager.hideAllInstances();
        }
        this.isPriceLoading = false;
        PackageProtectionUtils.removePriceLoadingState();
        return;
      }

      const manager = (window as any).TMRPackageProtection.getManager();
      if (manager) {
        manager.showAllInstances();
      }

      const newProtectionPrice = PackageProtectionUtils.recalculateProtectionPrice(cartData, this.config);

      if (newProtectionPrice !== this.config.calculatedProtectionPrice) {
        this.config.calculatedProtectionPrice = newProtectionPrice;
        this.updatePriceDisplay();
      } else {
        this.isPriceLoading = false;
        PackageProtectionUtils.removePriceLoadingState();
      }
    }

    updatePriceDisplay(): void {
      PackageProtectionUtils.updateAllPriceDisplays(this.config);
      this.isPriceLoading = false;
      PackageProtectionUtils.removePriceLoadingState();
    }

    syncCheckboxes(): void {
      PackageProtectionUtils.syncCheckboxes(this.isProtectionEnabled);
    }

    setProtectionEnabled(enabled: boolean): void {
      this.isProtectionEnabled = enabled;
    }

    handleStorageChange(event: StorageEvent): void {
      if (event.key === 'tmr-package-protection' && event.newValue !== null) {
        try {
          const newState = JSON.parse(event.newValue);
          if (newState !== this.isProtectionEnabled) {
            this.isProtectionEnabled = newState;
            this.syncCheckboxes();
          }
        } catch (error) {
          debugLog('Failed to parse storage change:', error);
        }
      } else if (event.key === 'extensionStorage' && event.newValue !== null) {
        try {
          const extensionData = JSON.parse(event.newValue);
          const protectionKey = Object.keys(extensionData).find(key =>
            key.endsWith('tmr-package-protection')
          );
          if (protectionKey && extensionData[protectionKey] !== undefined) {
            const newState = extensionData[protectionKey] === 'true' || extensionData[protectionKey] === true;
            if (newState !== this.isProtectionEnabled) {
              this.isProtectionEnabled = newState;
              this.syncCheckboxes();
            }
          }
        } catch (error) {
          debugLog('Failed to parse extensionStorage change:', error);
        }
      }
    }

    isAttachedToDOM(): boolean {
      const elements = document.querySelectorAll('[data-tmr-package-protection]');
      return elements.length > 0 && Array.from(elements).some(el => document.body.contains(el));
    }

    hasValidTargets(): boolean {
      return PackageProtectionUtils.hasValidTargets(this.config);
    }

    destroy(): void {
      window.removeEventListener('storage', this.handleStorageChange);

      if (this.element && this.element.parentNode) this.element.parentNode.removeChild(this.element);

      const instances = PackageProtectionUtils.getAllProtectionElements();
      instances.forEach(instance => {
        if (instance.parentNode) instance.parentNode.removeChild(instance);
      });
    }
  }

  class PackageProtectionManager {
    public instances: PackageProtectionComponent[] = [];
    public modal: PackageProtectionModal | null = null;
    private observer: MutationObserver | null = null;
    private healthCheckInterval: number | null = null;
    public isProtectionEnabled: boolean;
    private isPriceLoading: boolean = false;
    private isMarketRestricted: boolean = false;
    private isInitializing: boolean = false;
    private isHealthChecking: boolean = false;
    private priceUpdateTimeout: number | null = null;
    private componentChangeTimeout: number | null = null;
    private isPerformingDOMOperations: boolean = false;

    constructor() {
      this.isProtectionEnabled = PackageProtectionUtils.loadProtectionState((window as any).TMRPackageProtection.config?.defaultEnabled || false);
    }

    stopObserver(): void {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
    }

    initializeObserver(): void {
      this.observer = new MutationObserver((mutations) => {
        if ((window as any).TMRPackageProtection.config?.visualPreviewMode) return;

        if (this.isPerformingDOMOperations) {
          return;
        }

        mutations.forEach((mutation) => {
          if (mutation.type === 'childList') {
            this.handleComponentChanges(mutation);
            this.handleCartFormChanges(mutation);
          } else if (mutation.type === 'attributes') {
            this.handleCartAttributeChanges(mutation);
          }
        });
      });

      this.observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['value', 'data-quantity', 'data-variant-id', 'data-line', 'data-item', 'class', 'disabled']
      });
    }


    handleComponentChanges(mutation: MutationRecord): void {
      if ((window as any).TMRPackageProtection.config?.visualPreviewMode) return;
      if (this.isMarketRestricted) return;
      if (this.shouldIgnoreMutation(mutation)) return;

      const currentElements = PackageProtectionUtils.getAllProtectionElements();
      const loadingElements = PackageProtectionUtils.getAllLoadingElements();
      const priceLoadingElements = PackageProtectionUtils.getAllPriceLoadingElements();
      const config = (window as any).TMRPackageProtection.config;
      const hasValidTargets = PackageProtectionUtils.hasValidTargets(config);
      const isCartRelatedMutation = this.isCartRelatedMutation(mutation);


      if (priceLoadingElements.length > 0) {
        return;
      }

      if (loadingElements.length > 0) {
        this.handleLoadingElementsDetected();
        return;
      }

      if (isCartRelatedMutation &&
        this.instances.length > 0 &&
        currentElements.length > 0) {
        this.handleCartRelatedChange();
        return;
      }

      if (currentElements.length === 0 && this.instances.length > 0) {
        this.handleComponentRemoval();
        return;
      }

      if (currentElements.length > 0 && this.instances.length === 0) {
        this.handleComponentAddition();
        return;
      }

      if (currentElements.length === 0 &&
        this.instances.length === 0 &&
        hasValidTargets) {
        this.handleComponentAddition();
        return;
      }
    }

    handleLoadingElementsDetected(): void {
      this.debouncedComponentChange(false);
    }

    handleComponentRemoval(): void {
      if (this.isMarketRestricted) return;
      this.debouncedComponentChange(false);
    }

    handleComponentAddition(): void {
      if (this.isMarketRestricted) return;
      this.debouncedComponentChange(false);
    }

    handleCartRelatedChange(): void {
      this.debouncedComponentChange(true);
    }

    isCartRelatedMutation(mutation: MutationRecord): boolean {
      const target = mutation.target as Element;
      if (!target) return false;

      const cartSelectors = [
        'cart-drawer',
        '.cart-drawer',
        '[data-cart]',
        '.cart',
        '.mini-cart',
        '.cart-items',
        '.cart-footer',
        '.cart-drawer__footer'
      ];

      let element: Element | null = target;
      while (element) {
        if (element.tagName) {
          const tagName = element.tagName.toLowerCase();
          const id = element.id;
          const className = element.className;

          if (tagName === 'cart-drawer') return true;

          for (const selector of cartSelectors) {
            if (selector.startsWith('#') && id === selector.substring(1)) return true;
            if (selector.startsWith('.') && className && className.includes(selector.substring(1))) return true;
            if (!selector.startsWith('#') && !selector.startsWith('.') && tagName === selector) return true;
          }
        }

        element = element.parentElement;
      }

      return false;
    }

    debouncedComponentChange(needsUpdatePrice: boolean): void {
      if (this.componentChangeTimeout) {
        clearTimeout(this.componentChangeTimeout);
      }

      this.componentChangeTimeout = window.setTimeout(() => {
        const config = (window as any).TMRPackageProtection.config;
        const hasValidTargets = PackageProtectionUtils.hasValidTargets(config);

        if (hasValidTargets && !this.isInitializing) {
          this.init(needsUpdatePrice);
        }
      }, 150);
    }

    hasValidTargets(): boolean {
      return PackageProtectionUtils.hasValidTargets((window as any).TMRPackageProtection.config);
    }

    async init(needsUpdatePrice: boolean = false): Promise<PackageProtectionComponent[]> {
      if (this.isInitializing) {
        return this.instances;
      }

      const config = (window as any).TMRPackageProtection.config;
      if (!config) {
        return [];
      }

      const loadingElements = PackageProtectionUtils.getAllLoadingElements();
      const currentElements = PackageProtectionUtils.getAllProtectionElements();

      if (needsUpdatePrice &&
        this.instances.length > 0 &&
        currentElements.length > 0 &&
        loadingElements.length === 0 &&
        !config.visualPreviewMode) {
        this.updatePrice();
        return this.instances;
      }

      this.isInitializing = true;
      this.isPerformingDOMOperations = true;

      this.removeAllInstances();
      this.isMarketRestricted = false;

      if (!this.observer) {
        this.initializeObserver();
      }

      this.createModal(config);
      await this.createInstancesWithValidation(config);

      this.isInitializing = false;
      this.isPerformingDOMOperations = false;

      return this.instances;
    }

    createModal(config: TMRPackageProtectionConfig): void {
      if (!this.modal) {
        this.modal = new PackageProtectionModal(config);
        this.modal.updateModalState(this.isProtectionEnabled);
      }
    }

    async createInstancesWithValidation(config: TMRPackageProtectionConfig): Promise<void> {
      let shouldCreateInstances = true;
      const loadingElements = PackageProtectionUtils.getAllLoadingElements();
      let cartData: any = null;

      if (!config.visualPreviewMode) {
        try {
          const response = await fetch(PackageProtectionUtils.getCacheBustingCartUrl(), {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
          });

          if (response.ok) {
            cartData = await response.json();
            shouldCreateInstances = PackageProtectionUtils.shouldRenderProtection(cartData, config);

            const newProtectionPrice = PackageProtectionUtils.recalculateProtectionPrice(cartData, config);
            if (newProtectionPrice !== config.calculatedProtectionPrice) {
              config.calculatedProtectionPrice = newProtectionPrice;
            }
          }
        } catch (error) {
          debugLog('Package Protection: Failed to validate, creating instances anyway:', error);
        }
      }

      if (loadingElements.length > 0) {
        this.replaceLoadingElements(loadingElements, config, shouldCreateInstances);
      }

      if (!config.targetSelectors) {
        return;
      }

      const selectors = PackageProtectionUtils.parseTargetSelectors(config.targetSelectors);

      for (const selector of selectors) {
        try {
          const targets = document.querySelectorAll(selector);
          targets.forEach((target) => {
            if (target.querySelector('[data-tmr-package-protection]')) {
              return;
            }

            const instance = new PackageProtectionComponent(config);
            const success = this.insertInstance(instance, target as HTMLElement, config.insertionMethod || 'appendChild');

            if (success) {
              this.instances.push(instance);

              if (!shouldCreateInstances) {
                const element = target.querySelector('[data-tmr-package-protection]') as HTMLElement;
                if (element) {
                  element.style.display = 'none';
                  element.setAttribute('data-tmr-hidden', 'true');
                }
              }
            } else {
              instance.destroy();
            }
          });

        } catch (error) {
          debugLog(`Package Protection: Invalid selector "${selector}":`, error);
        }
      }
    }

    replaceLoadingElements(loadingElements: NodeListOf<Element>, config: TMRPackageProtectionConfig, shouldCreateInstances: boolean): void {
      loadingElements.forEach((loadingElement, index) => {
        debugLog(`Package Protection: Replacing loading element ${index + 1}`, {
          loadingElement: loadingElement,
          hasParent: !!loadingElement.parentNode,
          config: !!config
        });

        try {
          const instance = new PackageProtectionComponent(config);
          debugLog(`Package Protection: Created instance`, {
            hasElement: !!instance.element,
            elementTag: instance.element?.tagName,
            elementClass: instance.element?.className
          });

          if (instance.element) {
            if (loadingElement.parentNode) {
              loadingElement.parentNode.replaceChild(instance.element, loadingElement);
              debugLog(`Package Protection: DOM replacement completed for element ${index + 1}`);
            } else {
              debugLog(`Package Protection: No parent node for loading element ${index + 1}`);
              return;
            }

            this.instances.push(instance);
            if (this.modal) {
              this.modal.updateModalState(this.isProtectionEnabled);
            }

            if (!shouldCreateInstances) {
              debugLog('Package Protection: Hiding replaced instance due to validation constraints', {
                loadingElementIndex: index
              });
              instance.element.style.display = 'none';
              instance.element.setAttribute('data-tmr-hidden', 'true');
            } else {
              debugLog('Package Protection: Replaced instance visible - validation passed', {
                loadingElementIndex: index
              });
            }

            debugLog(`Package Protection: Successfully replaced loading element ${index + 1}`);
          } else {
            debugLog(`Package Protection: Failed to create instance element for loading element ${index + 1}`, {
              instanceExists: !!instance,
              configExists: !!config
            });
          }
        } catch (error) {
          debugLog(`Package Protection: Error replacing loading element ${index + 1}:`, error);
        }
      });
    }

    createInstances(config: TMRPackageProtectionConfig): Promise<void> {
      return this.createInstancesWithValidation(config);
    }

    insertInstance(instance: PackageProtectionComponent, target: HTMLElement, insertionMethod: string): boolean {
      const insertedElement = PackageProtectionUtils.insertElementIntoTarget(instance.element!, target, insertionMethod);

      if (insertedElement) {
        this.setupInstanceEventListeners(insertedElement);
        return true;
      }

      return false;
    }

    setupInstanceEventListeners(element: HTMLElement): void {
      PackageProtectionUtils.setupElementEventListeners(element, {
        onProtectionToggle: (event: Event) => this.handleGlobalProtectionToggle((event.target as HTMLInputElement).checked),
        onToggle: (event: Event) => this.handleToggle(event, element),
        onModalOpen: (event: Event) => {
          event.preventDefault();
          if (this.modal) {
            this.modal.openModal();
          }
        },
        initialCheckboxState: this.isProtectionEnabled
      });
    }

    handleToggle(event: Event, element: HTMLElement): void {
      PackageProtectionUtils.handleToggleExpansion(event, (window as any).TMRPackageProtection.config);
    }

    handleGlobalProtectionToggle(isEnabled: boolean): void {
      this.setProtectionEnabled(isEnabled);
    }

    setProtectionEnabled(enabled: boolean): void {
      this.isProtectionEnabled = enabled;
      PackageProtectionUtils.saveProtectionState(enabled);

      this.instances.forEach(instance => {
        instance.setProtectionEnabled(enabled);
      });

      this.syncAllCheckboxes();

      if (this.modal) {
        this.modal.updateModalState(enabled);
      }
    }

    syncAllCheckboxes(): void {
      PackageProtectionUtils.syncCheckboxes(this.isProtectionEnabled);
    }

    updateAllPrices(): void {
      PackageProtectionUtils.updateAllPriceDisplays((window as any).TMRPackageProtection.config);
    }

    async updatePrice(): Promise<void> {
      const config = (window as any).TMRPackageProtection.config;
      if (!config || config.visualPreviewMode) return;
      if (this.isMarketRestricted) return;

      if (this.isPriceLoading) return;

      try {
        this.isPriceLoading = true;
        PackageProtectionUtils.showPriceLoadingState();

        const response = await fetch(PackageProtectionUtils.getCacheBustingCartUrl(), {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const cartData = await response.json();
        await PackageProtectionUtils.removeProtectionFromCart(cartData, config);

        this.recalculatePrice(cartData, config);
      } catch (error) {
        debugLog('Failed to update protection price:', error);
        this.isPriceLoading = false;
        PackageProtectionUtils.removePriceLoadingState();
      }
    }

    recalculatePrice(cartData: CartData, config: TMRPackageProtectionConfig): void {
      const shouldRender = PackageProtectionUtils.shouldRenderProtection(cartData, config);

      if (!shouldRender) {
        this.hideAllInstances();
        this.isPriceLoading = false;
        PackageProtectionUtils.removePriceLoadingState();
        return;
      }

      this.showAllInstances();

      const newProtectionPrice = PackageProtectionUtils.recalculateProtectionPrice(cartData, config);

      if (newProtectionPrice !== config.calculatedProtectionPrice) {
        config.calculatedProtectionPrice = newProtectionPrice;
        this.updateAllPrices();
      }

      this.isPriceLoading = false;
      PackageProtectionUtils.removePriceLoadingState();
    }

    getProtectionState(): any {
      const config = (window as any).TMRPackageProtection.config;
      return config ? {
        enabled: this.isProtectionEnabled,
        implementationType: config.implementationType,
        calculatedPrice: config.calculatedProtectionPrice,
        protectionPercentage: config.protectionPercentage
      } : null;
    }

    getInstance(): PackageProtectionComponent | null {
      return this.instances.length > 0 ? this.instances[0] : null;
    }

    getInstances(): PackageProtectionComponent[] {
      return this.instances;
    }

    removeAllInstances(): void {
      this.instances.forEach(instance => {
        if (instance.destroy) instance.destroy();
      });
      this.instances = [];

      const allElements = PackageProtectionUtils.getAllProtectionElements();
      allElements.forEach(element => {
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
      });

    }

    hideAllInstances(): void {
      const allElements = PackageProtectionUtils.getAllProtectionElements();
      allElements.forEach(element => {
        (element as HTMLElement).style.display = 'none';
        element.setAttribute('data-tmr-hidden', 'true');
      });
    }

    showAllInstances(): void {
      const allElements = PackageProtectionUtils.getAllProtectionElements();
      allElements.forEach(element => {
        if (element.getAttribute('data-tmr-hidden') === 'true') {
          (element as HTMLElement).style.display = '';
          element.removeAttribute('data-tmr-hidden');
        }
      });
    }

    destroy(): void {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }

      this.removeAllInstances();
      this.removeAllLoadingElements();

      if (this.modal) {
        this.modal.destroy();
        this.modal = null;
      }
    }

    removeAllLoadingElements(): void {
      const loadingElements = PackageProtectionUtils.getAllLoadingElements();
      loadingElements.forEach(element => {
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
      });
    }

    handleCartFormChanges(mutation: MutationRecord): void {
      if ((window as any).TMRPackageProtection.config?.visualPreviewMode) return;
      if (this.shouldIgnoreMutation(mutation)) return;

      if (this.isCartRelatedMutation(mutation)) return;

      const addedNodes = Array.from(mutation.addedNodes);
      const removedNodes = Array.from(mutation.removedNodes);

      const cartFormsChanged = [...addedNodes, ...removedNodes].some(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;

        if (PackageProtectionUtils.isCartForm(node as HTMLElement)) return true;

        if ((node as Element).querySelectorAll) {
          const cartForms = (node as Element).querySelectorAll('form[action*="/cart"], form[action^="cart"], form[action*="/cart/"], form[action^="/cart"]');
          const rootPath = (window as any).Shopify?.routes?.root || '/';
          const expectedCartPath = rootPath.endsWith('/') ? `${rootPath}cart` : `${rootPath}/cart`;
          const languageCartForms = (node as Element).querySelectorAll(`form[action="${expectedCartPath}"], form[action^="${expectedCartPath}"]`);
          return cartForms.length > 0 || languageCartForms.length > 0;
        }

        return false;
      });

      const mutationsInsideCartForms = this.checkMutationsInsideCartForms(mutation);

      if (cartFormsChanged || mutationsInsideCartForms) {
        this.debouncedPriceUpdate();
      }
    }

    handleCartAttributeChanges(mutation: MutationRecord): void {
      if ((window as any).TMRPackageProtection.config?.visualPreviewMode) return;
      if (this.shouldIgnoreMutation(mutation)) return;

      if (this.isCartRelatedMutation(mutation)) return;

      const target = mutation.target;
      if (!target || target.nodeType !== Node.ELEMENT_NODE) return;

      const cartForm = PackageProtectionUtils.findCartForm(target as HTMLElement);
      if (!cartForm) return;

      const relevantAttributes = ['value', 'data-quantity', 'data-variant-id', 'data-line', 'data-item'];
      if (relevantAttributes.includes(mutation.attributeName!)) {
        this.debouncedPriceUpdate();
      }
    }

    debouncedPriceUpdate(): void {
      if ((window as any).TMRPackageProtection.config?.visualPreviewMode) return;
      if (this.isMarketRestricted) return;
      if (this.isPriceLoading) return;

      if (this.priceUpdateTimeout) {
        clearTimeout(this.priceUpdateTimeout);
      }
      this.priceUpdateTimeout = window.setTimeout(() => {
        if (!this.isPriceLoading && !this.isMarketRestricted) {
          this.updatePrice();
        }
      }, 1000);
    }

    isMutationFromPackageProtectionComponent(mutation: MutationRecord): boolean {
      const target = mutation.target;

      debugLog('🔍 isMutationFromPackageProtectionComponent: Checking', {
        targetTag: (target as Element)?.tagName?.toLowerCase(),
        targetId: (target as Element)?.id
      });

      if (target && target.nodeType === Node.ELEMENT_NODE) {
        const targetElement = target as Element;
        const closestProtection = targetElement.closest('[data-tmr-package-protection]');
        const closestLoading = targetElement.closest('[data-tmr-package-protection-loading]');

        if (closestProtection || closestLoading) {
          debugLog('🚫 isMutationFromPackageProtectionComponent: Target is inside package protection', {
            hasProtectionParent: !!closestProtection,
            hasLoadingParent: !!closestLoading
          });
          return true;
        }
      }

      const allNodes = [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)];

      const hasPackageProtectionNodes = allNodes.some(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;

        const element = node as Element;

        if (element.hasAttribute && (element.hasAttribute('data-tmr-package-protection') ||
          element.hasAttribute('data-tmr-package-protection-loading'))) {
          debugLog('🚫 isMutationFromPackageProtectionComponent: Node is package protection element', {
            nodeTag: element.tagName?.toLowerCase(),
            nodeId: element.id,
            isProtection: element.hasAttribute('data-tmr-package-protection'),
            isLoading: element.hasAttribute('data-tmr-package-protection-loading')
          });
          return true;
        }

        if (element.closest && (element.closest('[data-tmr-package-protection]') ||
          element.closest('[data-tmr-package-protection-loading]'))) {
          debugLog('🚫 isMutationFromPackageProtectionComponent: Node is inside package protection', {
            nodeTag: element.tagName?.toLowerCase(),
            nodeId: element.id
          });
          return true;
        }

        if (element.querySelectorAll) {
          const packageProtectionElements = element.querySelectorAll('[data-tmr-package-protection]');
          const loadingElements = element.querySelectorAll('[data-tmr-package-protection-loading]');

          const isPackageProtectionContainer = element.hasAttribute('data-tmr-package-protection') ||
            element.hasAttribute('data-tmr-package-protection-loading') ||
            element.classList.contains('tmr-package-protection-container') ||
            element.closest('[data-tmr-package-protection]') !== null;

          if ((packageProtectionElements.length > 0 || loadingElements.length > 0) && isPackageProtectionContainer) {
            debugLog('🚫 isMutationFromPackageProtectionComponent: Node is package protection container with elements', {
              nodeTag: element.tagName?.toLowerCase(),
              nodeId: element.id,
              protectionCount: packageProtectionElements.length,
              loadingCount: loadingElements.length,
              isContainer: isPackageProtectionContainer
            });
            return true;
          } else if (packageProtectionElements.length > 0 || loadingElements.length > 0) {
            debugLog('✅ isMutationFromPackageProtectionComponent: Node contains package protection but is not container - ALLOWING', {
              nodeTag: element.tagName?.toLowerCase(),
              nodeId: element.id,
              protectionCount: packageProtectionElements.length,
              loadingCount: loadingElements.length,
              reason: 'Not a package protection container'
            });
          }
        }

        return false;
      });

      if (!hasPackageProtectionNodes) {
        debugLog('✅ isMutationFromPackageProtectionComponent: Not from package protection');
      }

      return hasPackageProtectionNodes;
    }


    shouldIgnoreMutation(mutation: MutationRecord): boolean {
      const target = mutation.target;

      const isFromPackageProtection = this.isMutationFromPackageProtectionComponent(mutation);
      if (isFromPackageProtection) {
        return true;
      }

      if (target && target.nodeType === Node.ELEMENT_NODE) {
        const element = target as Element;

        if (element.closest('#tmr-package-protection-modal')) {
          return true;
        }

        if (element.closest('.modal:not(cart-drawer):not([id*="cart"]):not([class*="cart"])') ||
          element.closest('[data-modal]:not(cart-drawer):not([id*="cart"]):not([class*="cart"])')) {
          return true;
        }

        const isCartDrawer = element.tagName?.toLowerCase() === 'cart-drawer' ||
          element.id === 'cart-drawer' ||
          element.classList.contains('cart-drawer') ||
          element.closest('cart-drawer') !== null;

        if (!isCartDrawer && element.closest('[role="dialog"]')) {
          return true;
        }

        const config = (window as any).TMRPackageProtection.config;
        if (config?.ignoreSelectors) {
          const customSelectors = this.parseIgnoreSelectors(config.ignoreSelectors);
          for (const selector of customSelectors) {
            try {
              if (element.closest(selector)) {
                return true;
              }
            } catch (error) {
            }
          }
        }
      }

      const allNodes = [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)];

      const shouldIgnore = allNodes.some(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;
        const element = node as Element;
        const tagName = element.tagName?.toLowerCase();

        if (tagName === 'script' || tagName === 'style' || tagName === 'link' ||
          element.closest('head') !== null) {
          return true;
        }

        const config = (window as any).TMRPackageProtection.config;
        if (config?.ignoreSelectors) {
          const customSelectors = this.parseIgnoreSelectors(config.ignoreSelectors);
          for (const selector of customSelectors) {
            try {
              if (element.matches(selector) || element.closest(selector)) {
                return true;
              }
            } catch (error) {
            }
          }
        }

        return false;
      });

      return shouldIgnore;
    }

    parseIgnoreSelectors(ignoreSelectors: string): string[] {
      if (!ignoreSelectors || typeof ignoreSelectors !== 'string') {
        return [];
      }

      return ignoreSelectors
        .split(',')
        .map(selector => selector.trim())
        .filter(selector => selector.length > 0);
    }

    checkMutationsInsideCartForms(mutation: MutationRecord): boolean {
      const target = mutation.target;
      if (!target || target.nodeType !== Node.ELEMENT_NODE) return false;

      const cartForm = PackageProtectionUtils.findCartForm(target as HTMLElement);
      if (cartForm) return true;

      const allNodes = [...Array.from(mutation.addedNodes), ...Array.from(mutation.removedNodes)];

      return allNodes.some(node => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;

        const element = node as HTMLElement;
        const parentCartForm = PackageProtectionUtils.findCartForm(element);
        if (parentCartForm) return true;

        if (element.querySelectorAll) {
          const cartRelatedElements = element.querySelectorAll('input, select, button, [data-quantity], [data-variant-id], [data-line]');
          return Array.from(cartRelatedElements).some(element => {
            const elementCartForm = PackageProtectionUtils.findCartForm(element as HTMLElement);
            return !!elementCartForm;
          });
        }

        return false;
      });
    }

    isCartForm(element: HTMLElement): boolean {
      return PackageProtectionUtils.isCartForm(element);
    }
  }

  if ((window as any).TMRPackageProtection.manager) {
    debugLog('Package Protection: Manager already exists, destroying previous instance');
    (window as any).TMRPackageProtection.manager.destroy();
  }

  const manager = new PackageProtectionManager();
  (window as any).TMRPackageProtection.manager = manager;

  const dispatchReadyEvent = (): void => {
    debugLog('Package Protection: System initializing...');
    const event = new CustomEvent('TMRPackageProtectionReady', {
      detail: { manager: manager }
    });
    document.dispatchEvent(event);
  };

  const initializeBackButtonListener = (): void => {
    let isInitialLoad = true;

    window.addEventListener('pageshow', async (event) => {
      if (isInitialLoad) {
        isInitialLoad = false;
        return;
      }

      if (event.persisted) {
        debugLog('Package Protection: Back button detected, checking for orphaned protection');
        const config = (window as any).TMRPackageProtection.config;
        if (config) {
          await PackageProtectionUtils.checkAndRemoveOrphanedProtection(config);
        }
      }
    });
  };

  const initializeCheckoutListener = (): void => {
    document.addEventListener('submit', async (event) => {
      const form = event.target as HTMLFormElement;
      if (!form.action) return;

      const url = new URL(form.action, window.location.origin);
      const pathname = url.pathname;

      const rootPath = (window as any).Shopify?.routes?.root || '/';
      const expectedCartPath = rootPath.endsWith('/') ? `${rootPath}cart` : `${rootPath}/cart`;
      const isCartSubmission = pathname === '/cart' || pathname === expectedCartPath;

      if (isCartSubmission) {
        debugLog('Package Protection: Cart submission detected, protection enabled:', manager.isProtectionEnabled);
        if (!manager.isProtectionEnabled) return;

        const protectionElements = PackageProtectionUtils.getAllProtectionElements();
        const hasHiddenInstances = Array.from(protectionElements).some(element =>
          element.getAttribute('data-tmr-hidden') === 'true' || (element as HTMLElement).style.display === 'none'
        );

        if (hasHiddenInstances) {
          debugLog('Package Protection: Not adding protection - instances are hidden due to validation constraints');
          return;
        }

        event.preventDefault();

        try {
          const config = (window as any).TMRPackageProtection.config;
          if (!config) return;

          const response = await fetch(PackageProtectionUtils.getCacheBustingCartUrl(), {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
          });

          let cartData = null;
          if (response.ok) {
            cartData = await response.json();
            if (!PackageProtectionUtils.shouldRenderProtection(cartData, config)) {
              debugLog('Package Protection: Not adding protection - validation constraints not met');
              form.submit();
              return;
            }
          }

          let variantId: string | undefined;
          if (config.implementationType === 'plus') {
            variantId = config.protectionVariantId;
          } else {
            if (cartData) {
              const cartTotalExcludingProtection = PackageProtectionUtils.calculateCartTotalExcludingProtection(cartData, config);
              const targetPrice = cartTotalExcludingProtection * (config.protectionPercentage / 100);
              variantId = PackageProtectionUtils.findBestStandardVariant(config, targetPrice)?.id;
            } else {
              variantId = PackageProtectionUtils.findBestStandardVariant(config, null)?.id;
            }
          }

          if (!variantId) {
            debugLog('No protection variant available');
            form.submit();
            return;
          }

          const rootPath = (window as any).Shopify?.routes?.root || '/';
          const languagePrefix = rootPath.endsWith('/') ? rootPath.slice(0, -1) : rootPath;
          const addToCartUrl = `${languagePrefix}/cart/add?id=${variantId}&quantity=1&return_to=${languagePrefix}/checkout`;
          window.location.href = addToCartUrl;

        } catch (error) {
          debugLog('Failed to prepare package protection:', error);
          form.submit();
        }
      }
    });
  };

  initializeCheckoutListener();
  initializeBackButtonListener();

  (window as any).TMRPackageProtection.init = () => {
    debugLog('Package Protection: Manual init called');
    return manager.init();
  };
  (window as any).TMRPackageProtection.getInstance = () => manager.getInstance();
  (window as any).TMRPackageProtection.getInstances = () => manager.getInstances();
  (window as any).TMRPackageProtection.getManager = () => manager;
  (window as any).TMRPackageProtection.removeInstance = () => manager.removeAllInstances();
  (window as any).TMRPackageProtection.destroy = () => manager.destroy();

  (window as any).TMRPackageProtection.updatePrice = () => manager.updatePrice();

  (window as any).TMRPackageProtection.setProtectionEnabled = (enabled: boolean) => {
    manager.setProtectionEnabled(enabled);
  };

  (window as any).TMRPackageProtection.getProtectionState = () => manager.getProtectionState();

  if (document.readyState === 'loading') {
    debugLog('Package Protection: Document still loading, waiting for DOMContentLoaded');
    document.addEventListener('DOMContentLoaded', dispatchReadyEvent);
  } else {
    debugLog('Package Protection: Document ready, dispatching event immediately');
    dispatchReadyEvent();
  }
})();
