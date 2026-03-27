/**
 * Promo Banner Timer Carousel
 * Handles multiple banners with automatic transitions and countdown timers
 * Works with inline banner structure matching theme's announcement bar
 * All eligibility checking and rendering happens in JavaScript
 */

interface BannerStylingJSON {
  background_color?: string;
  text_color?: string;
  banner_height?: number;
  font_size_desktop?: number;
  font_size_mobile?: number;
}

interface CTAStylingJSON {
  background_color?: string;
  text_color?: string;
  border_color?: string;
  border_width?: number;
  border_style?: string;
  border_radius?: number;
  padding_vertical?: number;
  padding_horizontal?: number;
  font_weight?: string;
  font_size?: number;
}

interface TimerCardStylingJSON {
  background_color?: string;
  text_color?: string;
  border_radius?: number;
}

interface BannerConfigRaw {
  allowed_markets?: string[];
  allowed_page_types?: string[];
  animation_type?: string;
  banner_styling?: string | BannerStylingJSON;
  countdown_end_date?: string;
  cta_new_tab?: boolean;
  cta_text?: string;
  cta_url?: string;
  cta_styling?: string | CTAStylingJSON;
  customer_tags?: string[];
  customer_targeting_enabled?: boolean;
  customer_target_type?: string;
  device_targeting_enabled?: boolean;
  device_type?: string;
  dismissible?: boolean;
  dismiss_duration?: number;
  end_date?: string;
  main_text?: {
    type: string;
    children: Array<{
      type: string;
      children?: Array<{
        type: string;
        value?: string;
      }>;
      value?: string;
    }>;
  };
  market_targeting_enabled?: boolean;
  page_targeting_enabled?: boolean;
  prefix_text?: string;
  schedule_enabled?: boolean;
  show_delay?: number;
  start_date?: string;
  timer_format?: string;
  timer_preset?: string;
  timer_type?: string;
  timer_card_styling?: string | TimerCardStylingJSON;
}

interface BannerConfig {
  handle: string;
  mainTextHtml: string;
  prefixText: string;
  timerType: "daily" | "fixed" | "none";
  timerFormat: string;
  timerPreset: "simple" | "cards" | "minimal" | "badge";
  countdownEndDate: string;
  timezone: string;
  scheduleEnabled: boolean;
  startDate: string;
  endDate: string;
  pageTargetingEnabled: boolean;
  allowedPageTypes: string[];
  customerTargetingEnabled: boolean;
  customerTargetType: string;
  customerTags: string[];
  marketTargetingEnabled: boolean;
  allowedMarkets: string[];
  deviceType: "all" | "mobile" | "desktop";
  dismissible: boolean;
  dismissDuration: number;
  showDelay: number;
  animationType: "slide" | "fade";
  ctaText: string;
  ctaUrl: string;
  ctaNewTab: boolean;
  backgroundColor: string;
  textColor: string;
  bannerHeight: number;
  fontSize: number;
}

interface BannerSlide {
  element: HTMLElement;
  config: BannerConfig;
  timerInterval: number | null;
  timerElement: HTMLElement | null;
  timerContainer: HTMLElement | null;
}

interface CarouselInstance {
  slides: BannerSlide[];
  carousel: HTMLElement;
  currentIndex: number;
  transitionInterval: number | null;
  isPaused: boolean;
  blockId: string;
  transitionType: "fade" | "slide";
  transitionDirection: "horizontal" | "vertical";
  maxHeight: number;
  carouselWidth?: number;
  resizeObserver?: ResizeObserver;
}

interface AppConfig {
  blockId: string;
  enableSticky: boolean;
  transitionType?: "fade" | "slide";
  transitionDirection?: "horizontal" | "vertical";
  debugMode?: boolean;
  fallbackSettings: {
    backgroundColor: string;
    textColor: string;
    bannerHeight: number;
    fontSize: number;
    padding: number;
  };
  context: {
    currentTemplate: string;
    currentCustomer: { id: string; tags: string[] } | null;
    currentMarket: string;
    currentTime: number;
  };
}

class PromoBannerCarousel {
  private config: AppConfig;
  private carousels: CarouselInstance[] = [];
  private transitionSpeed = 5000;
  private transitionRest = 50;
  private trackingEndpoint: string | null = null;
  private trackedViews: Set<string> = new Set();

  constructor(config: AppConfig) {
    this.config = config;
    this.initTrackingEndpoint();
    this.init();
  }

  private initTrackingEndpoint(): void {
    const scriptTag = document.querySelector("script[data-tracking-endpoint]");
    if (scriptTag) {
      this.trackingEndpoint = scriptTag.getAttribute("data-tracking-endpoint");
    }
  }

  private async getCartData(): Promise<Record<string, unknown> | null> {
    try {
      const response = await fetch("/cart.js");
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      this.debug("Failed to fetch cart data:", error);
    }
    return null;
  }

  private async trackEvent(
    bannerId: string,
    eventType: "VIEW" | "CLICK" | "DISMISS",
  ): Promise<void> {
    if (!this.trackingEndpoint) {
      this.debug("Tracking endpoint not configured");
      return;
    }

    try {
      const cartData = await this.getCartData();
      const url = new URL(this.trackingEndpoint, window.location.origin);

      const body = {
        banner_id: bannerId,
        event_type: eventType,
        market: this.config.context.currentMarket,
        cart_data: cartData,
      };

      await fetch(url.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      this.debug(`Tracked ${eventType} for banner ${bannerId}`);
    } catch (error) {
      this.debug(`Failed to track ${eventType} for banner ${bannerId}:`, error);
    }
  }

  private trackEventKeepalive(
    bannerId: string,
    eventType: "VIEW" | "CLICK" | "DISMISS",
  ): void {
    if (!this.trackingEndpoint) {
      this.debug("Tracking endpoint not configured");
      return;
    }

    try {
      const url = new URL(this.trackingEndpoint, window.location.origin);

      const body = {
        banner_id: bannerId,
        event_type: eventType,
        market: this.config.context.currentMarket,
        cart_data: null,
      };

      fetch(url.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        keepalive: true,
      });

      this.debug(`Tracked ${eventType} for banner ${bannerId} (keepalive)`);
    } catch (error) {
      this.debug(`Failed to track ${eventType} for banner ${bannerId}:`, error);
    }
  }

  private debug(...args: unknown[]): void {
    if (this.config.debugMode) {
      console.debug("[TMRPromoBanner]", ...args);
    }
  }

  private init(): void {
    this.debug("Initializing with config:", this.config);

    this.setupBlockPositioning();

    const carousel = document.querySelector<HTMLElement>(
      `.tmr-promo-banner__carousel[data-block-id="${this.config.blockId}"]`,
    );
    if (!carousel) {
      this.debug("Carousel not found for blockId:", this.config.blockId);
      return;
    }

    this.debug("Carousel found:", carousel);

    const slideElements = carousel.querySelectorAll<HTMLElement>(
      ".tmr-promo-banner-slide",
    );
    this.debug("Found slide elements:", slideElements.length);

    if (slideElements.length === 0) {
      this.debug("No slide elements found");
      const wrapper = carousel.closest(".tmr-promo-banner-wrapper");
      if (wrapper) {
        wrapper.remove();
      }
      return;
    }

    const eligibleSlides = this.filterEligibleSlides(slideElements);
    this.debug("Eligible slides after filtering:", eligibleSlides.length);

    if (eligibleSlides.length === 0) {
      this.debug("No eligible slides, removing banner");
      const wrapper = carousel.closest(".tmr-promo-banner-wrapper");
      if (wrapper) {
        wrapper.remove();
      }
      return;
    }

    this.debug("Initializing carousel with", eligibleSlides.length, "slides");
    this.initializeCarousel(carousel, eligibleSlides);

    eligibleSlides.forEach((slide) => {
      this.trackView(slide.config.handle);
    });
  }

  private filterEligibleSlides(
    slideElements: NodeListOf<HTMLElement>,
  ): BannerSlide[] {
    const eligible: BannerSlide[] = [];

    slideElements.forEach((element, index) => {
      this.debug(`Processing slide ${index + 1}:`, element.dataset.bannerId);
      const config = this.parseSlideConfig(element);
      this.debug(`Parsed config for ${config.handle}:`, config);

      const isEligible = this.isEligible(config);
      this.debug(`Slide ${config.handle} eligible:`, isEligible);

      if (isEligible) {
        const timerContainer = element.querySelector<HTMLElement>(
          ".tmr-promo-banner-slide__timer",
        );
        eligible.push({
          element,
          config,
          timerInterval: null,
          timerElement:
            timerContainer?.querySelector<HTMLElement>(
              ".tmr-promo-banner-slide__timer-value",
            ) || null,
          timerContainer,
        });
      } else {
        element.remove();
      }
    });

    return eligible;
  }

  private parseSlideConfig(element: HTMLElement): BannerConfig {
    const configJson = element.dataset.config;
    this.debug("Parsing config JSON:", configJson?.substring(0, 200));

    if (!configJson) {
      console.error(
        "[TMRPromoBanner] Missing banner config data in element:",
        element,
      );
      throw new Error("Missing banner config data");
    }

    const raw: BannerConfigRaw = JSON.parse(configJson);
    const handle = element.dataset.bannerId || "";
    const mainTextHtml = element.dataset.mainTextHtml || "";

    this.debug("Parsed raw config:", raw);
    this.debug("Main text HTML:", mainTextHtml?.substring(0, 100));

    const timerPreset =
      (raw.timer_preset as BannerConfig["timerPreset"]) || "simple";
    const elementTimerPreset = element.dataset
      .timerPreset as BannerConfig["timerPreset"];
    const finalTimerPreset = elementTimerPreset || timerPreset;

    const bannerStyling: BannerStylingJSON =
      typeof raw.banner_styling === "string"
        ? JSON.parse(raw.banner_styling)
        : raw.banner_styling || {};

    const timezone = element.dataset.timezone || "America/Los_Angeles";

    return {
      handle,
      mainTextHtml,
      prefixText: raw.prefix_text || "",
      timerType: (raw.timer_type as BannerConfig["timerType"]) || "daily",
      timerFormat: raw.timer_format || "HH:MM:SS",
      timerPreset: finalTimerPreset,
      countdownEndDate: raw.countdown_end_date || "",
      timezone,
      scheduleEnabled: raw.schedule_enabled || false,
      startDate: raw.start_date || "",
      endDate: raw.end_date || "",
      pageTargetingEnabled: raw.page_targeting_enabled || false,
      allowedPageTypes: raw.allowed_page_types || [],
      customerTargetingEnabled: raw.customer_targeting_enabled || false,
      customerTargetType: raw.customer_target_type || "all",
      customerTags: raw.customer_tags || [],
      marketTargetingEnabled: raw.market_targeting_enabled || false,
      allowedMarkets: raw.allowed_markets || [],
      deviceType: (raw.device_type as BannerConfig["deviceType"]) || "all",
      dismissible: raw.dismissible || false,
      dismissDuration: raw.dismiss_duration || 86400,
      showDelay: raw.show_delay || 0,
      animationType:
        (raw.animation_type as BannerConfig["animationType"]) || "slide",
      ctaText: raw.cta_text || "",
      ctaUrl: raw.cta_url || "",
      ctaNewTab: raw.cta_new_tab || false,
      backgroundColor: bannerStyling.background_color || "",
      textColor: bannerStyling.text_color || "",
      bannerHeight: bannerStyling.banner_height || 50,
      fontSize: bannerStyling.font_size_desktop || 16,
    };
  }

  private isEligible(config: BannerConfig): boolean {
    this.debug(`Checking eligibility for ${config.handle}`);

    if (this.isDismissed(config.handle, config.dismissDuration)) {
      this.debug(`Banner ${config.handle} is dismissed`);
      return false;
    }

    if (!this.shouldShowOnDevice(config.deviceType)) {
      this.debug(
        `Banner ${config.handle} filtered by device type:`,
        config.deviceType,
      );
      return false;
    }

    if (config.scheduleEnabled) {
      const timezone = config.timezone || "America/Los_Angeles";
      const nowInTz = this.getDateInTimezone(new Date(), timezone);
      const nowTimestamp = Math.floor(nowInTz.getTime() / 1000);

      const start = config.startDate
        ? Math.floor(new Date(config.startDate).getTime() / 1000)
        : 0;
      const end = config.endDate
        ? Math.floor(new Date(config.endDate).getTime() / 1000)
        : 0;

      this.debug(
        `Schedule check (${timezone}) - now: ${nowTimestamp}, start: ${start}, end: ${end}`,
      );

      if (start > 0 && nowTimestamp < start) {
        this.debug(`Banner ${config.handle} not started yet`);
        return false;
      }
      if (end > 0 && nowTimestamp > end) {
        this.debug(`Banner ${config.handle} has ended`);
        return false;
      }
    }

    if (config.pageTargetingEnabled) {
      this.debug(
        `Page targeting - current: ${this.config.context.currentTemplate}, allowed:`,
        config.allowedPageTypes,
      );
      if (
        !config.allowedPageTypes.includes(this.config.context.currentTemplate)
      ) {
        this.debug(`Banner ${config.handle} filtered by page type`);
        return false;
      }
    }

    if (config.customerTargetingEnabled) {
      const customer = this.config.context.currentCustomer;
      this.debug(
        `Customer targeting - type: ${config.customerTargetType}, customer:`,
        customer,
      );
      switch (config.customerTargetType) {
        case "logged_in":
          if (!customer) {
            this.debug(`Banner ${config.handle} requires logged in customer`);
            return false;
          }
          break;
        case "logged_out":
          if (customer) {
            this.debug(`Banner ${config.handle} requires logged out customer`);
            return false;
          }
          break;
        case "tags": {
          if (!customer) {
            this.debug(`Banner ${config.handle} requires customer for tags`);
            return false;
          }
          const hasTag = config.customerTags.some((tag) =>
            customer.tags.includes(tag),
          );
          if (!hasTag) {
            this.debug(
              `Banner ${config.handle} filtered by customer tags - required:`,
              config.customerTags,
              "customer has:",
              customer.tags,
            );
            return false;
          }
          break;
        }
      }
    }

    if (config.marketTargetingEnabled) {
      this.debug(
        `Market targeting - current: ${this.config.context.currentMarket}, allowed:`,
        config.allowedMarkets,
      );
      if (!config.allowedMarkets.includes(this.config.context.currentMarket)) {
        this.debug(`Banner ${config.handle} filtered by market`);
        return false;
      }
    }

    this.debug(`Banner ${config.handle} is eligible!`);
    return true;
  }

  private shouldShowOnDevice(deviceTarget: string): boolean {
    if (deviceTarget === "all") return true;

    const isMobile = window.innerWidth < 750;
    if (deviceTarget === "mobile" && isMobile) return true;
    if (deviceTarget === "desktop" && !isMobile) return true;

    return false;
  }

  private isDismissed(bannerId: string, dismissDuration: number): boolean {
    const storageKey = `tmr-banner-dismissed-${bannerId}`;
    const dismissedData = localStorage.getItem(storageKey);
    if (!dismissedData) return false;

    const dismissedTime = parseInt(dismissedData, 10);
    const now = Date.now();
    const dismissDurationMs = dismissDuration * 1000;

    if (now - dismissedTime > dismissDurationMs) {
      localStorage.removeItem(storageKey);
      return false;
    }

    return true;
  }

  private initializeCarousel(
    carousel: HTMLElement,
    slides: BannerSlide[],
  ): void {
    this.debug("Initializing carousel with", slides.length, "slides");

    const transitionType = (carousel.dataset.transitionType || "fade") as
      | "fade"
      | "slide";
    const transitionDirection = (carousel.dataset.transitionDirection ||
      "horizontal") as "horizontal" | "vertical";

    slides.forEach((slide) => {
      this.setupSlideStyles(slide);
      this.setupSlide(slide);
    });

    const carouselInstance: CarouselInstance = {
      slides,
      carousel,
      currentIndex: 0,
      transitionInterval: null,
      isPaused: false,
      blockId: this.config.blockId,
      transitionType,
      transitionDirection,
      maxHeight: 0,
    };

    this.carousels.push(carouselInstance);

    this.measureAndSetupCarousel(carouselInstance);
  }

  private measureAndSetupCarousel(carouselInstance: CarouselInstance): void {
    const { carousel, slides, transitionType, transitionDirection } =
      carouselInstance;
    const banner = carousel.closest(".tmr-promo-banner") as HTMLElement;

    if (banner) {
      banner.style.transform = "translateY(-100%)";
    }

    carousel.style.display = transitionType === "slide" ? "grid" : "flex";

    if (transitionType === "fade") {
      const maxHeight = this.measureMaxHeight(slides);
      carouselInstance.maxHeight = maxHeight;
      this.debug("Max height measured for fade:", maxHeight);

      const wrapper = carousel.closest(
        ".tmr-promo-banner-wrapper",
      ) as HTMLElement;

      if (maxHeight > 0) {
        slides.forEach((slide) => {
          slide.element.style.position = "absolute";
          slide.element.style.top = "0";
          slide.element.style.left = "0";
          slide.element.style.width = "100%";
          slide.element.style.height = `${maxHeight}px`;
          slide.element.style.minHeight = `${maxHeight}px`;
          slide.element.style.maxHeight = `${maxHeight}px`;
          slide.element.style.display = "flex";
        });

        if (banner) {
          banner.style.height = `${maxHeight}px`;
          banner.style.minHeight = `${maxHeight}px`;
          banner.style.maxHeight = `${maxHeight}px`;
        }
        if (wrapper) {
          wrapper.style.height = `${maxHeight}px`;
          wrapper.style.minHeight = `${maxHeight}px`;
          wrapper.style.maxHeight = `${maxHeight}px`;
        }
      }

      slides.forEach((slide, index) => {
        slide.element.style.opacity = index === 0 ? "1" : "0";
        slide.element.style.pointerEvents = index === 0 ? "auto" : "none";
        slide.element.style.zIndex = index === 0 ? "2" : "1";
        if (index === 0) {
          slide.element.classList.add("is-selected");
        } else {
          slide.element.classList.remove("is-selected");
        }
      });
    } else {
      if (transitionDirection === "vertical") {
        const maxHeight = this.measureMaxHeight(slides);
        carouselInstance.maxHeight = maxHeight;
        this.debug("Max height measured for vertical slide:", maxHeight);
      } else {
        carouselInstance.maxHeight = 0;
        this.debug("Horizontal slide - letting grid determine height");
      }
      this.setupScrollCarousel(carouselInstance);
      carouselInstance.currentIndex = 0;
      this.updateScrollVisibility(carouselInstance);
    }

    if (banner) {
      banner.style.transition = "transform 0.4s ease-out";
      banner.style.transform = "translateY(0)";
    }

    setTimeout(() => {
      if (banner) {
        banner.style.transition = "";
      }

      if (slides.length > 1) {
        this.startCarousel(carouselInstance);
      } else {
        this.showCarousel(carouselInstance);
      }

      this.setupCloseButtons(carouselInstance);
      this.setupPauseOnHover(carouselInstance);
    }, 400);
  }

  private measureMaxHeight(slides: BannerSlide[]): number {
    let maxHeight = 0;
    const banner = slides[0]?.element.closest(
      ".tmr-promo-banner",
    ) as HTMLElement;
    const wrapper = slides[0]?.element.closest(
      ".tmr-promo-banner-wrapper",
    ) as HTMLElement;
    const carousel = slides[0]?.element.closest(
      ".tmr-promo-banner__carousel",
    ) as HTMLElement;

    const originalBannerHeight = banner?.style.height || "";
    const originalBannerMinHeight = banner?.style.minHeight || "";
    const originalBannerMaxHeight = banner?.style.maxHeight || "";
    const originalWrapperHeight = wrapper?.style.height || "";
    const originalWrapperMinHeight = wrapper?.style.minHeight || "";
    const originalWrapperMaxHeight = wrapper?.style.maxHeight || "";
    const originalCarouselGridTemplateRows =
      carousel?.style.gridTemplateRows || "";
    const originalCarouselDisplay = carousel?.style.display || "";

    if (banner) {
      banner.style.height = "auto";
      banner.style.minHeight = "auto";
      banner.style.maxHeight = "none";
    }
    if (wrapper) {
      wrapper.style.height = "auto";
      wrapper.style.minHeight = "auto";
      wrapper.style.maxHeight = "none";
    }
    if (carousel) {
      carousel.style.gridTemplateRows = "none";
      carousel.style.display = "flex";
      carousel.style.flexDirection = "column";
    }

    slides.forEach((slide) => {
      const element = slide.element;
      const originalDisplay = element.style.display;
      const originalPosition = element.style.position;
      const originalVisibility = element.style.visibility;
      const originalOpacity = element.style.opacity;
      const originalHeight = element.style.height;
      const originalMinHeight = element.style.minHeight;
      const originalMaxHeight = element.style.maxHeight;

      element.style.display = "flex";
      element.style.position = "static";
      element.style.visibility = "visible";
      element.style.opacity = "1";
      element.style.width = "100%";
      element.style.height = "auto";
      element.style.minHeight = "auto";
      element.style.maxHeight = "none";

      const height = element.offsetHeight || element.scrollHeight;
      if (height > maxHeight) {
        maxHeight = height;
      }

      element.style.display = originalDisplay;
      element.style.position = originalPosition;
      element.style.visibility = originalVisibility;
      element.style.opacity = originalOpacity;
      element.style.height = originalHeight;
      element.style.minHeight = originalMinHeight;
      element.style.maxHeight = originalMaxHeight;
    });

    if (banner) {
      banner.style.height = originalBannerHeight;
      banner.style.minHeight = originalBannerMinHeight;
      banner.style.maxHeight = originalBannerMaxHeight;
    }
    if (wrapper) {
      wrapper.style.height = originalWrapperHeight;
      wrapper.style.minHeight = originalWrapperMinHeight;
      wrapper.style.maxHeight = originalWrapperMaxHeight;
    }
    if (carousel) {
      carousel.style.gridTemplateRows = originalCarouselGridTemplateRows;
      carousel.style.display = originalCarouselDisplay;
    }

    return maxHeight;
  }

  private setupScrollCarousel(carouselInstance: CarouselInstance): void {
    const { carousel, slides, transitionDirection, maxHeight } =
      carouselInstance;

    const banner = carousel.closest(".tmr-promo-banner") as HTMLElement;
    const wrapper = carousel.closest(
      ".tmr-promo-banner-wrapper",
    ) as HTMLElement;

    this.debug(
      "setupScrollCarousel - direction:",
      transitionDirection,
      "maxHeight:",
      maxHeight,
    );

    carousel.style.display = "grid";
    if (transitionDirection === "vertical") {
      carousel.style.gridAutoFlow = "row";
      carousel.style.width = "100%";
      if (maxHeight > 0) {
        carousel.style.gridTemplateRows = `repeat(${slides.length}, ${maxHeight}px)`;
        if (banner) {
          banner.style.height = `${maxHeight}px`;
          banner.style.overflow = "hidden";
        }
        if (wrapper) {
          wrapper.style.height = `${maxHeight}px`;
          wrapper.style.overflow = "hidden";
        }
      }
    } else {
      const carouselWidth =
        banner?.offsetWidth ||
        carousel.parentElement?.offsetWidth ||
        window.innerWidth;
      carouselInstance.carouselWidth = carouselWidth;
      if (carouselWidth > 0) {
        carousel.style.gridAutoFlow = "column";
        carousel.style.gridTemplateColumns = `repeat(${slides.length}, ${carouselWidth}px)`;
        if (banner) {
          banner.style.width = "100%";
          banner.style.overflow = "hidden";
        }
        if (wrapper) {
          wrapper.style.overflow = "hidden";
        }
      }
    }

    if (transitionDirection === "vertical") {
      carousel.style.transform = "translateY(0)";
    } else {
      carousel.style.transform = "translateX(0)";
    }
    carousel.style.transformOrigin = "top left";
    this.debug("Initial transform set to:", carousel.style.transform);
  }

  private setupSlideStyles(slide: BannerSlide): void {
    const element = slide.element;
    const bannerStylingJson = element.dataset.bannerStyling || "{}";
    const ctaStylingJson = element.dataset.ctaStyling || "{}";
    const timerCardStylingJson = element.dataset.timerCardStyling || "{}";
    const fallbackBg = element.dataset.fallbackBackgroundColor || "#000000";
    const fallbackText = element.dataset.fallbackTextColor || "#ffffff";
    const fallbackFontSizeDesktop = parseInt(
      element.dataset.fallbackFontSizeDesktop || "16",
      10,
    );
    const fallbackFontSizeMobile = parseInt(
      element.dataset.fallbackFontSizeMobile || "14",
      10,
    );
    const fallbackPadding = parseInt(
      element.dataset.fallbackPadding || "10",
      10,
    );

    let bannerStyling: BannerStylingJSON = {};
    let ctaStyling: CTAStylingJSON = {};
    let timerCardStyling: TimerCardStylingJSON = {};

    try {
      bannerStyling = JSON.parse(bannerStylingJson);
    } catch (e) {
      this.debug("Failed to parse banner_styling JSON:", e);
    }

    try {
      ctaStyling = JSON.parse(ctaStylingJson);
    } catch (e) {
      this.debug("Failed to parse cta_styling JSON:", e);
    }

    try {
      timerCardStyling = JSON.parse(timerCardStylingJson);
    } catch (e) {
      this.debug("Failed to parse timer_card_styling JSON:", e);
    }

    const bannerBg = bannerStyling.background_color || fallbackBg;
    const bannerText = bannerStyling.text_color || fallbackText;
    const bannerFontSizeDesktop =
      bannerStyling.font_size_desktop || fallbackFontSizeDesktop;
    const bannerFontSizeMobile =
      bannerStyling.font_size_mobile || fallbackFontSizeMobile;

    const ctaBg = ctaStyling.background_color || "currentColor";
    const ctaText = ctaStyling.text_color || bannerBg;
    const ctaBorderColor = ctaStyling.border_color || "transparent";
    const ctaBorderWidth = ctaStyling.border_width || 0;
    const ctaBorderStyle = ctaStyling.border_style || "solid";
    const ctaBorderRadius = ctaStyling.border_radius || 3;
    const ctaPaddingVertical = ctaStyling.padding_vertical || 6;
    const ctaPaddingHorizontal = ctaStyling.padding_horizontal || 12;
    const ctaFontWeight = ctaStyling.font_weight || "600";
    const ctaFontSize = ctaStyling.font_size || "inherit";

    const timerCardBg =
      timerCardStyling.background_color || "rgba(255, 255, 255, 0.15)";
    const timerCardText = timerCardStyling.text_color || "inherit";
    const timerCardRadius = timerCardStyling.border_radius || 4;

    element.style.setProperty("--banner-bg-color", bannerBg);
    element.style.setProperty("--banner-text-color", bannerText);
    element.style.setProperty(
      "--banner-font-size-desktop",
      `${bannerFontSizeDesktop}px`,
    );
    element.style.setProperty(
      "--banner-font-size-mobile",
      `${bannerFontSizeMobile}px`,
    );
    element.style.setProperty("--banner-padding", `${fallbackPadding}px`);
    element.style.setProperty("--cta-bg-color", ctaBg);
    element.style.setProperty("--cta-text-color", ctaText);
    element.style.setProperty("--cta-border-color", ctaBorderColor);
    element.style.setProperty("--cta-border-width", `${ctaBorderWidth}px`);
    element.style.setProperty("--cta-border-style", ctaBorderStyle);
    element.style.setProperty("--cta-border-radius", `${ctaBorderRadius}px`);
    element.style.setProperty(
      "--cta-padding-vertical",
      `${ctaPaddingVertical}px`,
    );
    element.style.setProperty(
      "--cta-padding-horizontal",
      `${ctaPaddingHorizontal}px`,
    );
    element.style.setProperty("--cta-font-weight", ctaFontWeight);
    element.style.setProperty("--cta-font-size", `${ctaFontSize}px`);
    element.style.setProperty("--timer-card-bg-color", timerCardBg);
    element.style.setProperty("--timer-card-text-color", timerCardText);
    element.style.setProperty(
      "--timer-card-border-radius",
      `${timerCardRadius}px`,
    );
  }

  private setupSlide(slide: BannerSlide): void {
    if (slide.config.timerType !== "none" && slide.timerContainer) {
      if (slide.config.timerPreset === "cards") {
        this.setupCardsTimer(slide);
      }
      this.startTimer(slide);
    }
  }

  private setupCardsTimer(slide: BannerSlide): void {
    if (!slide.timerContainer) return;

    const timerValue = slide.timerContainer.querySelector<HTMLElement>(
      ".tmr-promo-banner-slide__timer-value",
    );
    if (timerValue) {
      timerValue.className = "tmr-promo-banner-slide__timer-value";
    }
  }

  private setupCloseButtons(carouselInstance: CarouselInstance): void {
    carouselInstance.slides.forEach((slide) => {
      if (slide.config.dismissible) {
        const closeButton = slide.element.querySelector<HTMLElement>(
          ".tmr-promo-banner-slide__close",
        );
        if (closeButton) {
          closeButton.addEventListener("click", () => {
            this.trackEvent(slide.config.handle, "DISMISS");
            this.dismissSlide(slide, carouselInstance);
          });
        }
      }

      const ctaButton = slide.element.querySelector<HTMLElement>(
        ".tmr-promo-banner-slide__cta",
      );
      if (ctaButton) {
        ctaButton.addEventListener("click", () => {
          this.trackEventKeepalive(slide.config.handle, "CLICK");
        });
      }

      const contentText = slide.element.querySelector<HTMLElement>(
        ".tmr-promo-banner-slide__text",
      );
      if (contentText) {
        contentText.addEventListener("click", (event) => {
          const target = event.target as HTMLElement;
          const anchor = target.tagName === "A" ? target : target.closest("a");
          if (anchor) {
            this.trackEventKeepalive(slide.config.handle, "CLICK");
          }
        });
      }
    });
  }

  private trackView(bannerId: string): void {
    if (this.trackedViews.has(bannerId)) {
      return;
    }
    this.trackedViews.add(bannerId);
    this.trackEvent(bannerId, "VIEW");
  }

  private setupPauseOnHover(carouselInstance: CarouselInstance): void {
    carouselInstance.carousel.addEventListener("mouseenter", () => {
      carouselInstance.isPaused = true;
    });

    carouselInstance.carousel.addEventListener("mouseleave", () => {
      carouselInstance.isPaused = false;
    });

    if (carouselInstance.transitionType === "slide") {
      this.setupResizeObserver(carouselInstance);
    }
  }

  private setupResizeObserver(carouselInstance: CarouselInstance): void {
    const banner = carouselInstance.carousel.closest(
      ".tmr-promo-banner",
    ) as HTMLElement;
    if (!banner) return;

    const handleResize = () => {
      this.debug(
        "Resize handler called - direction:",
        carouselInstance.transitionDirection,
        "type:",
        carouselInstance.transitionType,
      );
      if (carouselInstance.transitionDirection === "horizontal") {
        const newWidth =
          banner.offsetWidth ||
          carouselInstance.carousel.parentElement?.offsetWidth ||
          window.innerWidth;
        if (newWidth > 0 && newWidth !== carouselInstance.carouselWidth) {
          this.debug(
            "Resize detected - newWidth:",
            newWidth,
            "oldWidth:",
            carouselInstance.carouselWidth,
          );
          carouselInstance.carouselWidth = newWidth;
          carouselInstance.carousel.style.gridTemplateColumns = `repeat(${carouselInstance.slides.length}, ${newWidth}px)`;
          this.updateScrollVisibility(carouselInstance);
        }
      } else {
        if (carouselInstance.transitionDirection === "vertical") {
          this.debug("Vertical resize - measuring new height...");
          const newMaxHeight = this.measureMaxHeight(carouselInstance.slides);
          this.debug(
            "Measured newMaxHeight:",
            newMaxHeight,
            "current maxHeight:",
            carouselInstance.maxHeight,
          );
          if (newMaxHeight > 0) {
            const heightChanged = newMaxHeight !== carouselInstance.maxHeight;
            this.debug("Height changed:", heightChanged);
            carouselInstance.maxHeight = newMaxHeight;
            carouselInstance.carousel.style.gridTemplateRows = `repeat(${carouselInstance.slides.length}, ${newMaxHeight}px)`;
            const wrapper = carouselInstance.carousel.closest(
              ".tmr-promo-banner-wrapper",
            ) as HTMLElement;
            if (banner) {
              banner.style.height = `${newMaxHeight}px`;
              banner.style.minHeight = `${newMaxHeight}px`;
              banner.style.maxHeight = `${newMaxHeight}px`;
            }
            if (wrapper) {
              wrapper.style.height = `${newMaxHeight}px`;
              wrapper.style.minHeight = `${newMaxHeight}px`;
              wrapper.style.maxHeight = `${newMaxHeight}px`;

              if (wrapper.dataset.sticky === "true") {
                this.updateAllStickyBannerHeights();
              }
            }
            if (heightChanged) {
              this.updateScrollVisibility(carouselInstance);
            }
          }
        } else {
          this.debug("Horizontal slide - grid handles height automatically");
          const wrapper = carouselInstance.carousel.closest(
            ".tmr-promo-banner-wrapper",
          ) as HTMLElement;
          if (wrapper && wrapper.dataset.sticky === "true") {
            this.updateAllStickyBannerHeights();
          }
        }
      }
    };

    carouselInstance.resizeObserver = new ResizeObserver(() => {
      handleResize();
    });

    carouselInstance.resizeObserver.observe(banner);
    this.resizeHandlers.set(carouselInstance, handleResize);
    window.addEventListener("resize", handleResize);
    this.debug("ResizeObserver set up for banner");
  }

  private showCarousel(carouselInstance: CarouselInstance): void {
    const maxDelay = Math.max(
      ...carouselInstance.slides.map((slide) => slide.config.showDelay),
    );

    setTimeout(() => {
      if (carouselInstance.transitionType === "fade") {
        carouselInstance.slides.forEach((slide) => {
          slide.element.style.display = "flex";
        });
      }
      this.updateSlideVisibility(carouselInstance);
    }, maxDelay * 1000);
  }

  private startCarousel(carouselInstance: CarouselInstance): void {
    this.showCarousel(carouselInstance);

    if (carouselInstance.slides.length <= 1) return;

    const transitionDuration =
      (this.transitionSpeed *
        carouselInstance.slides.length *
        (100 - this.transitionRest)) /
      100;

    carouselInstance.transitionInterval = window.setInterval(() => {
      if (!carouselInstance.isPaused) {
        this.nextSlide(carouselInstance);
      }
    }, transitionDuration);
  }

  private nextSlide(carouselInstance: CarouselInstance): void {
    carouselInstance.currentIndex =
      (carouselInstance.currentIndex + 1) % carouselInstance.slides.length;
    this.updateSlideVisibility(carouselInstance);
  }

  private updateSlideVisibility(carouselInstance: CarouselInstance): void {
    if (carouselInstance.transitionType === "slide") {
      this.updateScrollVisibility(carouselInstance);
    } else {
      this.updateSlideVisibilityDefault(carouselInstance);
    }
  }

  private updateSlideVisibilityDefault(
    carouselInstance: CarouselInstance,
  ): void {
    carouselInstance.slides.forEach((slide, index) => {
      const isSelected = index === carouselInstance.currentIndex;
      slide.element.classList.toggle("is-selected", isSelected);
      if (isSelected) {
        slide.element.style.position = "absolute";
        slide.element.style.top = "0";
        slide.element.style.left = "0";
        slide.element.style.width = "100%";
        if (carouselInstance.maxHeight > 0) {
          slide.element.style.height = `${carouselInstance.maxHeight}px`;
          slide.element.style.minHeight = `${carouselInstance.maxHeight}px`;
          slide.element.style.maxHeight = `${carouselInstance.maxHeight}px`;
        }
        slide.element.style.opacity = "1";
        slide.element.style.pointerEvents = "auto";
        slide.element.style.zIndex = "2";
      } else {
        slide.element.style.position = "absolute";
        slide.element.style.top = "0";
        slide.element.style.left = "0";
        slide.element.style.width = "100%";
        if (carouselInstance.maxHeight > 0) {
          slide.element.style.height = `${carouselInstance.maxHeight}px`;
          slide.element.style.minHeight = `${carouselInstance.maxHeight}px`;
          slide.element.style.maxHeight = `${carouselInstance.maxHeight}px`;
        }
        slide.element.style.opacity = "0";
        slide.element.style.pointerEvents = "none";
        slide.element.style.zIndex = "1";
      }
    });
  }

  private updateScrollVisibility(carouselInstance: CarouselInstance): void {
    const isVertical = carouselInstance.transitionDirection === "vertical";

    this.debug(
      "updateScrollVisibility - currentIndex:",
      carouselInstance.currentIndex,
      "isVertical:",
      isVertical,
    );

    if (isVertical) {
      if (carouselInstance.maxHeight > 0) {
        const offset =
          -carouselInstance.currentIndex * carouselInstance.maxHeight;
        carouselInstance.carousel.style.transform = `translateY(${offset}px)`;
        carouselInstance.carousel.style.transformOrigin = "top left";
        this.debug(
          "Vertical transform - offset:",
          offset,
          "maxHeight:",
          carouselInstance.maxHeight,
        );
      }
    } else {
      const banner = carouselInstance.carousel.closest(
        ".tmr-promo-banner",
      ) as HTMLElement;
      const carouselWidth =
        carouselInstance.carouselWidth ||
        banner?.offsetWidth ||
        carouselInstance.carousel.parentElement?.offsetWidth ||
        window.innerWidth;

      if (carouselWidth > 0) {
        const offset = -carouselInstance.currentIndex * carouselWidth;
        carouselInstance.carousel.style.transform = `translateX(${offset}px)`;
        carouselInstance.carousel.style.transformOrigin = "top left";
        this.debug(
          "Horizontal transform - offset:",
          offset,
          "carouselWidth:",
          carouselWidth,
        );
      }
    }

    carouselInstance.slides.forEach((slide, index) => {
      if (index === carouselInstance.currentIndex) {
        slide.element.classList.add("is-selected");
      } else {
        slide.element.classList.remove("is-selected");
      }
    });
  }

  private dismissSlide(
    slide: BannerSlide,
    carouselInstance: CarouselInstance,
  ): void {
    const storageKey = `tmr-banner-dismissed-${slide.config.handle}`;
    localStorage.setItem(storageKey, Date.now().toString());

    if (slide.timerInterval) {
      clearInterval(slide.timerInterval);
    }

    const index = carouselInstance.slides.indexOf(slide);
    if (index === -1) return;

    carouselInstance.slides.splice(index, 1);
    slide.element.remove();

    if (carouselInstance.slides.length === 0) {
      const wrapper = carouselInstance.carousel.closest(
        ".tmr-promo-banner-wrapper",
      );
      if (wrapper) {
        wrapper.remove();
      }
      const carouselIndex = this.carousels.indexOf(carouselInstance);
      if (carouselIndex > -1) {
        this.carousels.splice(carouselIndex, 1);
      }
      return;
    }

    if (carouselInstance.currentIndex >= carouselInstance.slides.length) {
      carouselInstance.currentIndex = carouselInstance.slides.length - 1;
    }

    this.updateSlideVisibility(carouselInstance);

    if (
      carouselInstance.slides.length === 1 &&
      carouselInstance.transitionInterval
    ) {
      clearInterval(carouselInstance.transitionInterval);
      carouselInstance.transitionInterval = null;
    }
  }

  private getDateInTimezone(date: Date, timezone: string): Date {
    const dateStr = date.toLocaleString("en-US", { timeZone: timezone });
    return new Date(dateStr);
  }

  private getEndOfDayInTimezone(timezone: string): Date {
    const now = new Date();
    const nowInTz = this.getDateInTimezone(now, timezone);

    const endOfDayInTz = new Date(nowInTz);
    endOfDayInTz.setHours(23, 59, 59, 999);

    const offsetMs = now.getTime() - nowInTz.getTime();
    return new Date(endOfDayInTz.getTime() + offsetMs);
  }

  private startTimer(slide: BannerSlide): void {
    if (slide.config.timerType === "none" || !slide.timerContainer) return;

    const timezone = slide.config.timezone || "America/Los_Angeles";

    const updateTimer = () => {
      const now = new Date();
      let targetDate: Date;

      if (slide.config.timerType === "daily") {
        targetDate = this.getEndOfDayInTimezone(timezone);

        if (now >= targetDate) {
          targetDate = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000);
        }
      } else {
        targetDate = new Date(slide.config.countdownEndDate);
      }

      const diff = targetDate.getTime() - now.getTime();

      if (diff <= 0) {
        if (slide.config.timerType === "daily") {
          setTimeout(() => this.startTimer(slide), 1000);
        } else {
          this.renderTimer(slide, 0, 0, 0, 0);
          if (slide.timerInterval) {
            clearInterval(slide.timerInterval);
          }
        }
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      const days = Math.floor(hours / 24);

      this.renderTimer(slide, days, hours % 24, minutes, seconds);
    };

    updateTimer();
    slide.timerInterval = window.setInterval(updateTimer, 1000);
  }

  private renderTimer(
    slide: BannerSlide,
    days: number,
    hours: number,
    minutes: number,
    seconds: number,
  ): void {
    if (!slide.timerContainer) return;

    const timerValue = slide.timerContainer.querySelector<HTMLElement>(
      ".tmr-promo-banner-slide__timer-value",
    );
    if (!timerValue) return;

    if (slide.config.timerPreset === "cards") {
      this.renderCardsTimer(
        timerValue,
        slide.config.timerFormat,
        days,
        hours,
        minutes,
        seconds,
      );
    } else {
      let displayText = "";

      switch (slide.config.timerFormat) {
        case "DD:HH:MM:SS": {
          displayText = `${this.pad(days, 2)}:${this.pad(hours, 2)}:${this.pad(minutes, 2)}:${this.pad(seconds, 2)}`;
          break;
        }
        case "HH:MM:SS": {
          displayText = `${this.pad(hours, 2)}:${this.pad(minutes, 2)}:${this.pad(seconds, 2)}`;
          break;
        }
        case "MM:SS": {
          const totalMinutes = days * 24 * 60 + hours * 60 + minutes;
          displayText = `${this.pad(totalMinutes, 2)}:${this.pad(seconds, 2)}`;
          break;
        }
        case "readable":
          if (days > 0) {
            displayText = `${days}d ${hours}h ${minutes}m`;
          } else if (hours > 0) {
            displayText = `${hours}h ${minutes}m ${seconds}s`;
          } else {
            displayText = `${minutes}m ${seconds}s`;
          }
          break;
        default:
          displayText = `${this.pad(hours, 2)}:${this.pad(minutes, 2)}:${this.pad(seconds, 2)}`;
      }

      timerValue.textContent = displayText;
    }
  }

  private renderCardsTimer(
    container: HTMLElement,
    format: string,
    days: number,
    hours: number,
    minutes: number,
    seconds: number,
  ): void {
    const parts: Array<{ value: number; label: string }> = [];

    if (format === "DD:HH:MM:SS" || days > 0) {
      parts.push({ value: days, label: "DAYS" });
      parts.push({ value: hours, label: "HRS" });
      parts.push({ value: minutes, label: "MINS" });
      parts.push({ value: seconds, label: "SECS" });
    } else if (format === "HH:MM:SS") {
      parts.push({ value: hours, label: "HRS" });
      parts.push({ value: minutes, label: "MINS" });
      parts.push({ value: seconds, label: "SECS" });
    } else if (format === "MM:SS") {
      const totalMinutes = days * 24 * 60 + hours * 60 + minutes;
      parts.push({ value: totalMinutes, label: "MINS" });
      parts.push({ value: seconds, label: "SECS" });
    } else {
      parts.push({ value: hours, label: "HRS" });
      parts.push({ value: minutes, label: "MINS" });
      parts.push({ value: seconds, label: "SECS" });
    }

    let html = "";
    parts.forEach((part, index) => {
      if (index > 0) {
        html +=
          '<span class="tmr-promo-banner-slide__timer-separator">:</span>';
      }
      html += `
        <span class="tmr-promo-banner-slide__timer-card-wrapper">
          <span class="tmr-promo-banner-slide__timer-card">
            <span class="tmr-promo-banner-slide__timer-card-value">${this.pad(part.value, 2)}</span>
          </span>
          <span class="tmr-promo-banner-slide__timer-card-label">${part.label}</span>
        </span>
      `;
    });

    container.innerHTML = html;
  }

  private setupBlockPositioning(): void {
    this.moveBlockToTop();

    setTimeout(() => {
      this.moveBlockToTop();
    }, 100);
  }

  private moveBlockToTop(): void {
    const wrapperElement = document.querySelector<HTMLElement>(
      `.tmr-promo-banner-wrapper[data-block-id="${this.config.blockId}"]`,
    );
    if (!wrapperElement) {
      this.debug("Banner wrapper element not found for moving");
      return;
    }

    const body = document.body;
    if (!body) {
      this.debug("Body element not found");
      return;
    }

    let elementToMove: HTMLElement | null = wrapperElement;

    while (elementToMove && elementToMove.parentNode !== body) {
      const parent = elementToMove.parentNode as HTMLElement;
      if (
        parent &&
        parent.classList &&
        (parent.classList.contains("shopify-block") ||
          parent.classList.contains("shopify-section"))
      ) {
        elementToMove = parent;
        break;
      }
      elementToMove = parent;
    }

    if (!elementToMove || elementToMove.parentNode !== body) {
      this.debug(
        "Could not find parent element in body, element:",
        elementToMove,
      );
      return;
    }

    if (elementToMove === wrapperElement) {
      this.debug("Wrapper is direct child of body");
    } else {
      this.debug(
        "Moving parent container:",
        elementToMove.className || elementToMove.tagName,
      );
    }

    const header = document.querySelector<HTMLElement>(
      ".shopify-section--header",
    );
    const isSticky = this.config.enableSticky;

    this.debug("Sticky mode:", isSticky, "Header found:", !!header);
    this.debug("Element to move parent:", elementToMove.parentNode?.nodeName);
    this.debug(
      "Element to move:",
      elementToMove.className || elementToMove.tagName,
    );

    if (isSticky) {
      if (!header) {
        this.debug("Header not found, cannot insert banner inside");
        return;
      }

      if (elementToMove.parentNode === header) {
        this.debug("Banner already inside header (sticky mode)");
        this.setupStickyBanner(wrapperElement);
        return;
      }

      this.debug(
        "Moving element into header. Current parent:",
        elementToMove.parentNode?.nodeName,
      );
      header.insertBefore(elementToMove, header.firstChild);

      if (elementToMove.parentNode === header) {
        this.debug("Banner successfully moved inside header (sticky mode)");
        this.setupStickyBanner(wrapperElement);
      } else {
        this.debug(
          "ERROR: Banner failed to move inside header. Current parent:",
          elementToMove.parentNode?.nodeName,
        );
      }
    } else {
      if (header && header.parentNode === body) {
        if (elementToMove.nextSibling === header) {
          this.debug(
            "Banner already positioned before header (non-sticky mode)",
          );
          return;
        }
        body.insertBefore(elementToMove, header);
        this.debug("Banner moved before header (non-sticky mode)");
      } else {
        if (body.firstChild === elementToMove) {
          this.debug("Banner already at first position");
          return;
        }
        body.insertBefore(elementToMove, body.firstChild);
        this.debug("Banner moved to first position in body");
      }
    }
  }

  private updateAllStickyBannerHeights(): void {
    const allBannerHeights: number[] = [];
    document
      .querySelectorAll<HTMLElement>(
        ".tmr-promo-banner-wrapper[data-sticky='true']",
      )
      .forEach((banner) => {
        const height = banner.offsetHeight;
        if (height > 0) {
          allBannerHeights.push(height);
          this.debug(`Sticky banner height: ${height}px`);
        }
      });

    const maxHeight = Math.max(...allBannerHeights, 0);
    if (maxHeight > 0) {
      document.documentElement.style.setProperty(
        "--promo-banner-height",
        `${maxHeight.toFixed(2)}px`,
      );
      this.debug("Max sticky banner height updated to:", maxHeight);
    } else {
      this.debug("No sticky banner heights found");
    }
  }

  private setupStickyBanner(wrapperElement: HTMLElement): void {
    const updateBannerHeight = () => {
      this.updateAllStickyBannerHeights();
    };

    setTimeout(() => {
      updateBannerHeight();
    }, 100);

    if (typeof ResizeObserver !== "undefined") {
      const resizeObserver = new ResizeObserver(() => {
        updateBannerHeight();
      });
      resizeObserver.observe(wrapperElement);
    }

    window.addEventListener("resize", updateBannerHeight, { passive: true });
  }

  private pad(num: number, size: number): string {
    return num.toString().padStart(size, "0");
  }

  private resizeHandlers: Map<CarouselInstance, () => void> = new Map();

  public destroy(): void {
    this.carousels.forEach((carouselInstance) => {
      if (carouselInstance.transitionInterval) {
        clearInterval(carouselInstance.transitionInterval);
      }

      if (carouselInstance.resizeObserver) {
        carouselInstance.resizeObserver.disconnect();
      }

      const resizeHandler = this.resizeHandlers.get(carouselInstance);
      if (resizeHandler) {
        window.removeEventListener("resize", resizeHandler);
        this.resizeHandlers.delete(carouselInstance);
      }

      carouselInstance.slides.forEach((slide) => {
        if (slide.timerInterval) {
          clearInterval(slide.timerInterval);
        }
      });
    });

    this.carousels = [];
  }
}

(function () {
  "use strict";

  interface WindowWithTMRPromoBanner extends Window {
    TMRPromoBanner: {
      config?: AppConfig;
      init?: () => void;
    };
  }

  function init(): void {
    const win = window as unknown as WindowWithTMRPromoBanner;
    const config = win.TMRPromoBanner?.config;

    if (config?.debugMode) {
      console.debug("[TMRPromoBanner] Init function called");
      console.debug("[TMRPromoBanner] Config from window:", config);
    }

    if (!config) {
      if (win.TMRPromoBanner?.config?.debugMode) {
        console.debug(
          "[TMRPromoBanner] No config found, aborting initialization",
        );
      }
      return;
    }

    if (config.debugMode) {
      console.debug("[TMRPromoBanner] Creating PromoBannerCarousel instance");
    }
    new PromoBannerCarousel(config);
  }

  const win = window as unknown as WindowWithTMRPromoBanner;
  win.TMRPromoBanner = win.TMRPromoBanner || {};
  win.TMRPromoBanner.init = init;

  if (win.TMRPromoBanner?.config?.debugMode) {
    console.debug(
      "[TMRPromoBanner] Script loaded, readyState:",
      document.readyState,
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (win.TMRPromoBanner?.config?.debugMode) {
        console.debug(
          "[TMRPromoBanner] DOMContentLoaded fired, dispatching TMRPromoBannerReady",
        );
      }
      document.dispatchEvent(new Event("TMRPromoBannerReady"));
    });
  } else {
    if (win.TMRPromoBanner?.config?.debugMode) {
      console.debug(
        "[TMRPromoBanner] Document already loaded, dispatching TMRPromoBannerReady immediately",
      );
    }
    document.dispatchEvent(new Event("TMRPromoBannerReady"));
  }
})();
