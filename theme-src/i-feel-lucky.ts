/**
 * I Feel Lucky Button Component
 * Author: Brahim Benzarti
 */

// TypeScript interfaces
interface SubmissionData {
  timestamp: string;
  productId: string;
  expiryTimestamp: number;
  expiryReadable: string;
}

type ProvinceData = [string, string]; // [code, name]

if (!customElements.get('i-feel-lucky-button')) {
  customElements.define('i-feel-lucky-button', class IFeelLuckyButton extends HTMLElement {
    private productId: string | undefined;
    private variantId: string | undefined;
    private productFormId: string | undefined;
    private modalId: string | undefined;
    private observer: IntersectionObserver | null = null;
    private exitObserver: IntersectionObserver | null = null;
    private hasAnimated: boolean = false;
    private localStorageKey: string;
    private hasSubmitted: boolean;
    private button: HTMLElement | null = null;
    private handleClick: ((event: Event) => void) | null = null;

    constructor() {
      super();
      this.productId = this.dataset.productId;
      this.variantId = this.dataset.variantId;
      this.productFormId = this.dataset.productFormId;
      this.modalId = this.dataset.modalId;
      this.localStorageKey = `i-feel-lucky-submitted-${this.productId}`;
      this.hasSubmitted = this.checkLocalStorage();

      // Bind methods
      this.handleIntersection = this.handleIntersection.bind(this);
      this.triggerAnimation = this.triggerAnimation.bind(this);
      this.setupEventListeners = this.setupEventListeners.bind(this);
      this.handleFormSubmit = this.handleFormSubmit.bind(this);
      this.handleCloseModal = this.handleCloseModal.bind(this);
      this.handleCountryChange = this.handleCountryChange.bind(this);
      this.handleMarketingConsentChange = this.handleMarketingConsentChange.bind(this);
      this.handleSmsConsentChange = this.handleSmsConsentChange.bind(this);
    }

    // =============================================
    // LIFECYCLE METHODS
    // =============================================

    connectedCallback(): void {
      if (!this.isConnected) return;

      this.button = this.querySelector('.lucky-button') || this.querySelector('.i-feel-lucky-button');
      if (!this.button) {
        console.warn('I Feel Lucky Button: Button element not found.');
        return;
      }

      const animationEffect = this.dataset.animationEffect;
      if (animationEffect && animationEffect !== 'none') {
        this.button.classList.add(animationEffect);
      }

      this.setupIntersectionObserver();
      this.setupEventListeners();

      if (this.hasSubmitted) {
        this.updateButtonToSubmittedState();
      }

      this.logDebugInfo();
    }

    disconnectedCallback(): void {
      this.cleanupObservers();
      this.removeEventListeners();
    }

    // =============================================
    // LOCALSTORAGE METHODS
    // =============================================

    checkLocalStorage(): boolean {
      try {
        const submissionData = localStorage.getItem(this.localStorageKey);
        if (!submissionData) return false;

        const submission: SubmissionData = JSON.parse(submissionData);

        if (this.hasSubmissionExpired(submission)) {
          localStorage.removeItem(this.localStorageKey);
          return false;
        }

        return true;
      } catch (error) {
        console.error('Error accessing localStorage:', error);
        return false;
      }
    }

    hasSubmissionExpired(submission: SubmissionData): boolean {
      if (!submission || !submission.expiryTimestamp) return true;

      const now = new Date().getTime();
      return now > submission.expiryTimestamp;
    }

    saveToLocalStorage(): void {
      try {
        const expiryTimestamp = this.getMidnightLATimestamp();

        const submission: SubmissionData = {
          timestamp: new Date().toISOString(),
          productId: this.productId || '',
          expiryTimestamp: expiryTimestamp,
          expiryReadable: this.getHumanReadableExpiry(expiryTimestamp)
        };

        localStorage.setItem(this.localStorageKey, JSON.stringify(submission));
      } catch (error) {
        console.error('Error saving to localStorage:', error);
      }
    }

    getExpirationInfo(): string | null {
      try {
        const submissionData = localStorage.getItem(this.localStorageKey);
        if (submissionData) {
          const submission: SubmissionData = JSON.parse(submissionData);
          if (submission && submission.expiryTimestamp) {
            return submission.expiryReadable || this.getHumanReadableExpiry(submission.expiryTimestamp);
          }
        }
      } catch (error) {
        console.error('Error retrieving expiration info:', error);
      }
      return null;
    }

    // =============================================
    // DATE/TIME UTILITY METHODS
    // =============================================

    getMidnightLATimestamp(): number {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      const isDST = this.isCurrentlyDST(new Date());
      const laOffset = isDST ? 7 : 8;
      date.setUTCHours(laOffset, 0, 0, 0);
      return date.getTime();
    }

    isCurrentlyDST(date: Date): boolean {
      const month = date.getMonth();
      return month > 2 && month < 11;
    }

    getHumanReadableExpiry(timestamp: number): string {
      try {
        return new Date(timestamp).toLocaleString('en-US', {
          timeZone: 'America/Los_Angeles',
          dateStyle: 'short',
          timeStyle: 'short'
        });
      } catch (e) {
        return new Date(timestamp).toString();
      }
    }

    // =============================================
    // BUTTON UI METHODS
    // =============================================

    addSubmittedIndicator(): void {
      if (!this.button || this.button.querySelector('.submitted-indicator')) return;

      const submittedIndicator = document.createElement('span');
      submittedIndicator.className = 'submitted-indicator';
      submittedIndicator.textContent = '✓';
      submittedIndicator.title = 'You have already submitted this form';
      this.button.appendChild(submittedIndicator);
    }

    updateButtonToSubmittedState(): void {
      if (!this.button) return;

      this.button.classList.add('previously-submitted');
      (this.button as HTMLButtonElement).disabled = true;
      this.button.setAttribute('aria-disabled', 'true');
      this.addSubmittedIndicator();
    }

    triggerAnimation(): void {
      if (!this.button || this.button.classList.contains('animate')) return;

      this.button.classList.add('animate');

      setTimeout(() => {
        if (this.button) {
          this.button.classList.remove('animate');
        }
      }, 2000);
    }

    // =============================================
    // INTERSECTION OBSERVER METHODS
    // =============================================

    setupIntersectionObserver(): void {
      this.cleanupObservers();

      this.observer = new IntersectionObserver(this.handleIntersection, {
        root: null,
        threshold: 0.5,
        rootMargin: '0px'
      });

      this.observer.observe(this);
    }

    cleanupObservers(): void {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }

      if (this.exitObserver) {
        this.exitObserver.disconnect();
        this.exitObserver = null;
      }
    }

    handleIntersection(entries: IntersectionObserverEntry[]): void {
      const entry = entries[0];
      if (!entry) return;

      if (entry.isIntersecting) {
        this.triggerAnimation();
        this.setupExitObserver();
      }
    }

    setupExitObserver(): void {
      if (this.observer) {
        this.observer.disconnect();
      }

      this.exitObserver = new IntersectionObserver((entries) => {
        if (!entries[0].isIntersecting) {
          this.hasAnimated = false;
          if (this.exitObserver) {
            this.exitObserver.disconnect();
          }
          this.setupIntersectionObserver();
        }
      }, {
        threshold: 0.1
      });

      this.exitObserver.observe(this);
    }

    // =============================================
    // DOM ELEMENT GETTERS
    // =============================================

    getModalElement(): HTMLElement | null {
      return this.modalId ? document.getElementById(this.modalId) : null;
    }

    getFormElement(): HTMLFormElement | null {
      return this.modalId ? document.getElementById(`i-feel-lucky-form-${this.modalId}`) as HTMLFormElement : null;
    }

    // =============================================
    // EVENT HANDLING METHODS
    // =============================================

    setupEventListeners(): void {
      // Add click handler for the button
      if (this.button) {
        this.handleClick = (event: Event) => {
          // Original JS doesn't have any debug logs here
        };
        this.button.addEventListener('click', this.handleClick);
      }

      // Setup modal event listeners
      this.setupModalListeners();

      // Setup form submission handler
      this.setupFormListener();

      // Initialize province field state based on initial country selection
      this.initializeProvinceField();
    }

    setupModalListeners(): void {
      const modal = this.getModalElement();
      if (!modal) return;

      // Setup close buttons
      const closeButtons = modal.querySelectorAll('.modal__close-button, .close-button, [data-action="close"]');
      closeButtons.forEach(button => {
        button.addEventListener('click', this.handleCloseModal);
      });

      // Setup back-to-shopping button in success state
      const successState = modal.querySelector('.i-feel-lucky-success-state');
      if (successState) {
        const backButton = successState.querySelector('.back-to-shopping');
        if (backButton) {
          backButton.addEventListener('click', this.handleCloseModal);
        }
      }
    }

    setupFormListener(): void {
      const form = this.getFormElement();
      if (form) {
        form.addEventListener('submit', this.handleFormSubmit);

        // Setup country change listener
        const countrySelect = form.querySelector('[name="properties[country]"]') as HTMLSelectElement;
        if (countrySelect) {
          countrySelect.addEventListener('change', this.handleCountryChange);
        }

        // Setup marketing consent checkbox listener for submit button toggle
        const marketingConsentCheckbox = form.querySelector('[name="properties[marketing_consent]"]') as HTMLInputElement;
        const smsConsentCheckbox = form.querySelector('[name="properties[sms_consent]"]') as HTMLInputElement;

        if (marketingConsentCheckbox) {
          marketingConsentCheckbox.addEventListener('change', this.handleMarketingConsentChange);
        }

        if (smsConsentCheckbox) {
          smsConsentCheckbox.addEventListener('change', this.handleSmsConsentChange);
        }

        // Set initial submit button state based on enabled checkboxes
        this.updateSubmitButtonStateInitial(form, marketingConsentCheckbox, smsConsentCheckbox);
      } else if (this.modalId) {
        // Wait for the DOM to be updated and try again
        setTimeout(() => {
          const retryForm = this.getFormElement();
          if (retryForm) {
            retryForm.addEventListener('submit', this.handleFormSubmit);

            // Setup country change listener
            const countrySelect = retryForm.querySelector('[name="properties[country]"]') as HTMLSelectElement;
            if (countrySelect) {
              countrySelect.addEventListener('change', this.handleCountryChange);
            }

            // Setup marketing consent checkbox listeners for submit button toggle
            const marketingConsentCheckbox = retryForm.querySelector('[name="properties[marketing_consent]"]') as HTMLInputElement;
            const smsConsentCheckbox = retryForm.querySelector('[name="properties[sms_consent]"]') as HTMLInputElement;

            if (marketingConsentCheckbox) {
              marketingConsentCheckbox.addEventListener('change', this.handleMarketingConsentChange);
            }

            if (smsConsentCheckbox) {
              smsConsentCheckbox.addEventListener('change', this.handleSmsConsentChange);
            }

            // Set initial submit button state based on enabled checkboxes
            this.updateSubmitButtonStateInitial(retryForm, marketingConsentCheckbox, smsConsentCheckbox);
          }
        }, 500);
      }
    }

    removeEventListeners(): void {
      // Remove button click listener
      if (this.button && this.handleClick) {
        this.button.removeEventListener('click', this.handleClick);
      }

      // Remove modal event listeners
      this.removeModalListeners();

      // Remove form submit listener
      this.removeFormListener();
    }

    removeModalListeners(): void {
      const modal = this.getModalElement();
      if (!modal) return;

      // Remove close button listeners
      const closeButtons = modal.querySelectorAll('.modal__close-button, .close-button, [data-action="close"]');
      closeButtons.forEach(button => {
        button.removeEventListener('click', this.handleCloseModal);
      });

      // Remove back to shopping button listener
      const successState = modal.querySelector('.i-feel-lucky-success-state');
      if (successState) {
        const backButton = successState.querySelector('.back-to-shopping');
        if (backButton) {
          backButton.removeEventListener('click', this.handleCloseModal);
        }
      }
    }

    removeFormListener(): void {
      const form = this.getFormElement();
      if (form) {
        form.removeEventListener('submit', this.handleFormSubmit);

        // Remove country change listener
        const countrySelect = form.querySelector('[name="properties[country]"]') as HTMLSelectElement;
        if (countrySelect) {
          countrySelect.removeEventListener('change', this.handleCountryChange);
        }

        // Remove marketing consent checkbox listeners
        const marketingConsentCheckbox = form.querySelector('[name="properties[marketing_consent]"]') as HTMLInputElement;
        const smsConsentCheckbox = form.querySelector('[name="properties[sms_consent]"]') as HTMLInputElement;

        if (marketingConsentCheckbox) {
          marketingConsentCheckbox.removeEventListener('change', this.handleMarketingConsentChange);
        }

        if (smsConsentCheckbox) {
          smsConsentCheckbox.removeEventListener('change', this.handleSmsConsentChange);
        }
      }
    }

    handleCloseModal(event?: Event): void {
      if (event) {
        event.preventDefault();
      }

      if (!this.modalId) return;
      const modal = document.getElementById(this.modalId);
      if (!modal) return;

      // Dispatch the custom event that will properly close the modal
      modal.dispatchEvent(new CustomEvent("dialog:force-close", {
        bubbles: true,
        cancelable: true,
        composed: true
      }));

      // Fallback close mechanisms in case the event doesn't work
      modal.classList.remove('active', 'open', 'show');
      modal.setAttribute('aria-hidden', 'true');
    }

    // =============================================
    // COUNTRY/PROVINCE HANDLING
    // =============================================

    initializeProvinceField(): void {
      const form = this.getFormElement();
      if (!form) return;

      const countrySelect = form.querySelector('[name="properties[country]"]') as HTMLSelectElement;
      if (!countrySelect) return;

      const provinceField = form.querySelector('[name="properties[province]"]') as HTMLSelectElement;
      if (!provinceField) return;

      const provinceFieldWrapper = provinceField.closest('.form-field') as HTMLElement;
      if (!provinceFieldWrapper) return;

      // Check current country selection
      const selectedOption = countrySelect.options[countrySelect.selectedIndex];

      // Only process if a country is actually selected (not the empty option)
      if (!selectedOption || !selectedOption.value) {
        // No country selected - hide the province field
        this.hideProvinceField(provinceFieldWrapper);
        return;
      }

      const provincesData = selectedOption.getAttribute('data-provinces');

      if (!provincesData || provincesData === '[]') {
        // No provinces data - hide the province field
        this.hideProvinceField(provinceFieldWrapper);
      } else {
        try {
          const provinces: ProvinceData[] = JSON.parse(provincesData);
          if (provinces.length === 0) {
            // Empty provinces array - hide the field
            this.hideProvinceField(provinceFieldWrapper);
          } else {
            // Has provinces - show the field and populate options
            provinceFieldWrapper.style.display = '';
            // Ensure it's a select dropdown with proper options
            this.ensureProvinceSelect(provinceField, provinces, true);
          }
        } catch (error) {
          console.error('Error parsing provinces data:', error);
          this.hideProvinceField(provinceFieldWrapper);
        }
      }
    }

    handleCountryChange(event: Event): void {
      const countrySelect = event.target as HTMLSelectElement;
      const selectedOption = countrySelect.options[countrySelect.selectedIndex];
      const provincesData = selectedOption.getAttribute('data-provinces');

      // Find the province field container
      const form = countrySelect.closest('form');
      if (!form) return;

      const provinceField = form.querySelector('[name="properties[province]"]') as HTMLSelectElement;
      if (!provinceField) return;

      const provinceFieldWrapper = provinceField.closest('.form-field') as HTMLElement;
      if (!provinceFieldWrapper) return;

      // Check if this is a change from initial empty state to a country
      // We track the previous country value using a data attribute
      const previousCountry = countrySelect.getAttribute('data-previous-country') || '';
      const currentCountry = countrySelect.value;
      const isInitialSelection = previousCountry === '';

      // Update the previous country value for next change
      countrySelect.setAttribute('data-previous-country', currentCountry);

      // Handle province field based on data availability
      if (!provincesData || provincesData === '[]') {
        // No provinces data - hide the province field entirely
        this.hideProvinceField(provinceFieldWrapper);
      } else {
        // Has provinces data - show and populate the select dropdown
        let provinces: ProvinceData[] = [];
        try {
          provinces = JSON.parse(provincesData);
        } catch (error) {
          console.error('Error parsing provinces data:', error);
          this.hideProvinceField(provinceFieldWrapper);
          return;
        }

        if (provinces.length === 0) {
          // Empty provinces array - hide the field
          this.hideProvinceField(provinceFieldWrapper);
        } else {
          // Has provinces - show and populate the select dropdown
          this.showProvinceField(provinceFieldWrapper, provinceField, provinces, isInitialSelection);
        }
      }
    }

    hideProvinceField(provinceFieldWrapper: HTMLElement): void {
      if (!provinceFieldWrapper) return;

      // Hide the field wrapper
      provinceFieldWrapper.style.display = 'none';

      // Clear the field value and remove required attribute
      const provinceField = provinceFieldWrapper.querySelector('[name="properties[province]"]') as HTMLSelectElement;
      if (provinceField) {
        provinceField.value = '';
        provinceField.removeAttribute('required');
      }
    }

    showProvinceField(provinceFieldWrapper: HTMLElement, currentField: HTMLSelectElement, provinces: ProvinceData[], isInitialSelection: boolean = false): void {
      if (!provinceFieldWrapper || !currentField) return;

      // Show the field wrapper
      provinceFieldWrapper.style.display = '';

      // Ensure it's a select element with proper options
      this.ensureProvinceSelect(currentField, provinces, isInitialSelection);
    }

    ensureProvinceSelect(currentField: HTMLSelectElement, provinces: ProvinceData[], isInitialSelection: boolean = false): void {
      if (!currentField) return;

      // If it's already a select with the same options, handle clearing appropriately
      if (currentField.tagName === 'SELECT') {
        const existingOptions = Array.from(currentField.options).map(opt => opt.value);
        const newOptions = provinces.map(province => province[0]);

        // Compare arrays to see if they're the same
        if (existingOptions.length === newOptions.length + 1 && // +1 for empty option
          newOptions.every(value => existingOptions.includes(value))) {
          // Only clear the selection if this is NOT an initial selection
          if (!isInitialSelection) {
            currentField.selectedIndex = 0; // Select the empty option
          }
          // Re-add required attribute
          currentField.setAttribute('required', '');
          return;
        }
      }

      // Get current field attributes
      const fieldName = currentField.getAttribute('name');
      const fieldId = currentField.getAttribute('id');
      const autocomplete = currentField.getAttribute('autocomplete');

      // Preserve current value if this is an initial selection
      const currentValue = isInitialSelection ? (currentField.value || '') : '';

      // Create new select element
      const select = document.createElement('select');
      select.name = fieldName || '';
      select.id = fieldId || '';
      select.className = currentField.className;
      select.setAttribute('autocomplete', autocomplete || 'address-level1');
      select.setAttribute('required', '');

      // Add empty option
      const emptyOption = document.createElement('option');
      emptyOption.value = '---';
      emptyOption.textContent = '---';
      select.appendChild(emptyOption);

      // Add province options
      provinces.forEach(([code, name]) => {
        const option = document.createElement('option');
        option.value = code;
        option.textContent = name;
        select.appendChild(option);
      });

      // Set the selected value (either preserved from initial selection or empty)
      select.value = currentValue;

      // If no valid selection was made, ensure empty option is selected
      if (!select.value) {
        select.selectedIndex = 0;
      }

      // Replace the field
      if (currentField.parentNode) {
        currentField.parentNode.replaceChild(select, currentField);
      }
    }

    handleMarketingConsentChange(event: Event): void {
      const checkbox = event.target as HTMLInputElement;
      const form = checkbox.closest('form');
      if (form) {
        this.updateSubmitButtonStateFromBothCheckboxes(form);
      }
    }

    handleSmsConsentChange(event: Event): void {
      const checkbox = event.target as HTMLInputElement;
      const form = checkbox.closest('form');
      if (form) {
        this.updateSubmitButtonStateFromBothCheckboxes(form);
      }
    }

    updateSubmitButtonStateFromBothCheckboxes(form: HTMLElement): void {
      const marketingConsentCheckbox = form.querySelector('[name="properties[marketing_consent]"]') as HTMLInputElement;
      const smsConsentCheckbox = form.querySelector('[name="properties[sms_consent]"]') as HTMLInputElement;

      // Check which checkboxes are enabled
      const emailEnabled = marketingConsentCheckbox?.getAttribute('data-marketing-enabled') === 'true';
      const smsEnabled = smsConsentCheckbox?.getAttribute('data-marketing-enabled') === 'true';

      // Determine if all enabled checkboxes are checked
      let allRequiredChecked = true;

      if (emailEnabled && (!marketingConsentCheckbox || !marketingConsentCheckbox.checked)) {
        allRequiredChecked = false;
      }

      if (smsEnabled && (!smsConsentCheckbox || !smsConsentCheckbox.checked)) {
        allRequiredChecked = false;
      }

      this.updateSubmitButtonState(form, allRequiredChecked);
    }

    updateSubmitButtonStateInitial(form: HTMLElement, marketingCheckbox: HTMLInputElement | null, smsCheckbox: HTMLInputElement | null): void {
      // Check which checkboxes are enabled
      const emailEnabled = marketingCheckbox?.getAttribute('data-marketing-enabled') === 'true';
      const smsEnabled = smsCheckbox?.getAttribute('data-marketing-enabled') === 'true';

      // Determine if all enabled checkboxes are checked
      let allRequiredChecked = true;

      if (emailEnabled && (!marketingCheckbox || !marketingCheckbox.checked)) {
        allRequiredChecked = false;
      }

      if (smsEnabled && (!smsCheckbox || !smsCheckbox.checked)) {
        allRequiredChecked = false;
      }

      this.updateSubmitButtonState(form, allRequiredChecked);
    }

    updateSubmitButtonState(form: HTMLElement, isChecked: boolean): void {
      const submitButton = form.querySelector('button[type="submit"], input[type="submit"], .submit-button') as HTMLButtonElement;
      if (submitButton) {
        submitButton.disabled = !isChecked;

        // Update visual state
        if (isChecked) {
          submitButton.classList.remove('disabled');
        } else {
          submitButton.classList.add('disabled');
        }
      }
    }

    // =============================================
    // FORM SUBMISSION & ERROR HANDLING
    // =============================================

    handleFormSubmit(event: Event): void {
      event.preventDefault();

      const form = event.target as HTMLFormElement;

      // Validate marketing consent checkboxes only if they are present and enabled
      const marketingConsentCheckbox = form.querySelector('input[name="properties[marketing_consent]"]') as HTMLInputElement;
      const smsConsentCheckbox = form.querySelector('input[name="properties[sms_consent]"]') as HTMLInputElement;

      const validationErrors = [];

      // Only validate if checkbox exists and has data-marketing-enabled="true"
      if (marketingConsentCheckbox) {
        const isEnabled = marketingConsentCheckbox.getAttribute('data-marketing-enabled') === 'true';
        if (isEnabled && !marketingConsentCheckbox.checked) {
          validationErrors.push({
            field: 'properties[marketing_consent]',
            messages: ['marketing_consent_required']
          });
        }
      }

      // Only validate if checkbox exists and has data-marketing-enabled="true"
      if (smsConsentCheckbox) {
        const isEnabled = smsConsentCheckbox.getAttribute('data-marketing-enabled') === 'true';
        if (isEnabled && !smsConsentCheckbox.checked) {
          validationErrors.push({
            field: 'properties[sms_consent]',
            messages: ['sms_consent_required']
          });
        }
      }

      if (validationErrors.length > 0) {
        this.displayValidationErrors(form, validationErrors);
        this.scrollFormToTop(form);
        return;
      }

      const originalFormData = new FormData(form);

      // Create a direct form submission
      // All field names are already snake_cased in the HTML form
      const formData = new FormData();

      // Define required fields in organized groups for better maintenance
      const productFields = ['product_id', 'variant_id'];
      const requiredPropertyFields = ['properties[name]', 'properties[email]', 'properties[phone]', 'properties[address]', 'properties[city]', 'properties[province]', 'properties[zip]', 'properties[country]', 'properties[delivery_date]'];
      const optionalPropertyFields = ['properties[customer_id]', 'properties[address2]', 'properties[gift_message]', 'properties[occasion]'];

      // Helper function to check if value is valid (not null, undefined, empty string, or "---")
      const isValidValue = (value: FormDataEntryValue | null): boolean => {
        return value !== null && value !== undefined && value !== '' && value !== '---';
      };

      // Copy product fields (only if they have valid values)
      productFields.forEach(field => {
        const value = originalFormData.get(field);
        if (isValidValue(value)) {
          formData.append(field, value as string);
        }
      });

      // Copy required property fields (only if they have valid values)
      requiredPropertyFields.forEach(field => {
        const value = originalFormData.get(field);
        if (isValidValue(value)) {
          formData.append(field, value as string);
        }
      });

      // Copy optional fields (only if they have valid values)
      optionalPropertyFields.forEach(field => {
        const value = originalFormData.get(field);
        if (isValidValue(value)) {
          formData.append(field, value as string);
        }
      });

      // Handle checkbox fields specially - they need to be processed differently
      // because unchecked checkboxes don't appear in FormData
      // Only include the checkbox value if the checkbox is present (enabled in settings)
      if (marketingConsentCheckbox) {
        // For checkboxes, we want to send the boolean value based on checked state
        formData.append('properties[marketing_consent]', marketingConsentCheckbox.checked ? 'true' : 'false');
      }

      if (smsConsentCheckbox) {
        // For checkboxes, we want to send the boolean value based on checked state
        formData.append('properties[sms_consent]', smsConsentCheckbox.checked ? 'true' : 'false');
      }

      // Show loading state
      const submitButton = form.querySelector('button[type="submit"]') as HTMLButtonElement;
      const originalButtonText = submitButton.innerText;
      submitButton.disabled = true;
      submitButton.innerText = "Processing...";

      // Send to API endpoint as FormData
      fetch('/a/tmr/api/i-feel-lucky', {
        method: 'POST',
        body: formData
      })
        .then(response => {
          // Parse JSON response regardless of status code
          return response.json().catch(error => {
            console.error('Error parsing JSON response:', error);
            return { operation: 'failure', message: 'invalid_response' };
          });
        })
        .then(data => {
          // Clear any existing error messages first
          this.clearValidationErrors(form);

          if (data.operation === 'success') {
            // Save to local storage that this form was submitted successfully
            this.saveToLocalStorage();
            this.hasSubmitted = true;

            // Update button UI to submitted state
            this.updateButtonToSubmittedState();

            // Show success state
            const modal = document.getElementById(this.modalId || '');
            const formState = modal?.querySelector('.i-feel-lucky-form-state');
            const successState = modal?.querySelector('.i-feel-lucky-success-state');

            if (formState && successState) {
              formState.classList.remove('active');
              successState.classList.add('active');

              // Add auto-close functionality after a delay
              setTimeout(() => {
                // Check if modal is still open before closing
                if (modal && (modal.classList.contains('active') || modal.classList.contains('open') || modal.classList.contains('show'))) {
                  this.handleCloseModal();
                }
              }, 5000); // Auto close after 5 seconds
            }
          } else if (data.operation === 'failure' && data.message === 'validation') {
            // Handle validation errors
            console.error('Validation Error:', data);
            submitButton.disabled = false;
            submitButton.innerText = originalButtonText;

            // Display field-specific errors
            if (data.form && data.form.errors) {
              this.displayValidationErrors(form, data.form.errors);
              // Scroll form to the top to show errors
              this.scrollFormToTop(form);
            } else {
              // Log general validation error
              console.error(this.getTranslation('i-feel-lucky.modal.form.input.general_error'));
            }
          } else {
            // Show general error with appropriate message
            console.error('API Error:', data);
            submitButton.disabled = false;
            submitButton.innerText = originalButtonText;

            // Map common error messages to translation keys
            const errorMessageMap: { [key: string]: string } = {
              'invalid_request': 'i-feel-lucky.modal.form.input.invalid_request',
              'server_error': 'i-feel-lucky.modal.form.input.server_error',
              'invalid_response': 'i-feel-lucky.modal.form.input.invalid_response'
            };

            const errorKey = errorMessageMap[data.message] || 'i-feel-lucky.modal.form.input.general_error';
            console.error(this.getTranslation(errorKey));

            // Scroll form to the top
            this.scrollFormToTop(form);
          }
        }).catch(error => {
          console.error('Error submitting form:', error);
          submitButton.disabled = false;
          submitButton.innerText = originalButtonText;
          // Log network error
          console.error(this.getTranslation('i-feel-lucky.modal.form.input.network_error'));
          // Scroll form to the top
          this.scrollFormToTop(form);
        });
    }

    displayValidationErrors(form: HTMLFormElement, errors: Array<{ field: string; messages: string[] }>): void {
      errors.forEach(error => {
        const fieldName = error.field;
        const messages = error.messages || [];

        // Handle different error field formats:
        // - properties.fieldname (from backend)
        // - properties[fieldname] (from form)
        let formFieldName: string;
        if (fieldName.includes('.')) {
          // Convert properties.fieldname -> properties[fieldname]
          const parts = fieldName.split('.');
          if (parts.length === 2 && parts[0] === 'properties') {
            formFieldName = `properties[${parts[1]}]`;
          } else {
            formFieldName = fieldName; // Use as is if not properties.fieldname
          }
        } else {
          formFieldName = fieldName;
        }

        // Special handling for date input which might need different selector
        if (formFieldName === 'properties[delivery_date]') {
          const dateInput = form.querySelector(`[name="${formFieldName}"]`) ||
            form.querySelector(`input[type="date"][name="${formFieldName}"]`);
          if (dateInput) {
            // Use the date input element found
            this.displayFieldError(dateInput as HTMLElement, messages);
            return;
          }
        }

        // Find the form field
        const field = form.querySelector(`[name="${formFieldName}"]`) as HTMLElement;
        if (!field) {
          console.warn(`Field not found: ${formFieldName}`);
          return;
        }

        this.displayFieldError(field, messages);
      });
    }

    displayFieldError(field: HTMLElement, messages: string[]): void {
      // Find the field container (parent or grandparent with form-field class)
      const fieldContainer = field.closest('.form-field') || field.parentElement;
      if (!fieldContainer) {
        console.warn(`Field container not found for ${(field as any).name || 'unknown field'}`);
        return;
      }

      // Create or update error message
      let errorElement = fieldContainer.querySelector('.field-error') as HTMLElement;
      if (!errorElement) {
        errorElement = document.createElement('div');
        errorElement.className = 'field-error';
        fieldContainer.appendChild(errorElement);
      }

      // Get translations from the embedded JSON in the liquid file
      const translatedMessages = messages.map(code => {
        // Get translation directly from the translations JSON object in the liquid file
        return this.getTranslation(code);
      });

      // Add the error messages to the field
      errorElement.innerHTML = translatedMessages.join('<br>');
      field.classList.add('field-with-error');
    }

    getTranslation(key: string): string {
      // If not a valid key, return as is
      if (!key) {
        return key;
      }

      let translated = key;

      try {
        // First priority: Get translations from the embedded JSON in the liquid file
        const translationsElementId = `i-feel-lucky-translations-${this.modalId}`;
        const translationsElement = document.getElementById(translationsElementId);

        if (translationsElement) {
          try {
            const translationsData = JSON.parse(translationsElement.textContent || '');
            if (translationsData && translationsData.translations) {
              // Use the error code directly as the key in the translations object
              if (translationsData.translations[key]) {
                translated = translationsData.translations[key];
              }
            }
          } catch (jsonError) {
            console.error('Error parsing translations JSON:', jsonError);
          }
        }

        // Second priority: Try Shopify translations if not found in embedded JSON
        if (translated === key && key.startsWith('i-feel-lucky.')) {
          const shopifyWindow = window as any;
          if (shopifyWindow.Shopify && shopifyWindow.Shopify.translations && shopifyWindow.Shopify.translations[key]) {
            translated = shopifyWindow.Shopify.translations[key];
          }

          // Third priority: Fall back to theme translations
          if (translated === key && shopifyWindow.theme && shopifyWindow.theme.translations) {
            if (shopifyWindow.theme.translations[key]) {
              translated = shopifyWindow.theme.translations[key];
            }
          }
        }
      } catch (e) {
        console.error('Translation error:', e);
      }

      return translated;
    }

    clearValidationErrors(form: HTMLFormElement): void {
      // Remove all error messages
      const errorMessages = form.querySelectorAll('.field-error');
      errorMessages.forEach(el => el.remove());

      // Remove error styles from fields
      const errorFields = form.querySelectorAll('.field-with-error');
      errorFields.forEach(field => field.classList.remove('field-with-error'));
    }

    scrollFormToTop(form: HTMLFormElement): void {
      // Find the parent modal or container that has scrolling
      const scrollContainer = form.closest('.modal__content') || form.parentElement;

      if (scrollContainer) {
        // Use smooth scrolling when available
        if ('scrollBehavior' in document.documentElement.style) {
          (scrollContainer as any).scrollTo({
            top: 0,
            behavior: 'smooth'
          });
        } else {
          // Fallback for browsers that don't support smooth scrolling
          (scrollContainer as any).scrollTop = 0;
        }
      }
    }

    // =============================================
    // DEBUGGING & LOGGING
    // =============================================

    logDebugInfo(): void {
      // Removed all debug logging as requested
    }
  });
}
