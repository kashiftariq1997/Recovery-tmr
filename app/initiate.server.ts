/**
 * Application initialization file
 * Contains initialization code that should run at server startup
 */

import { registerHandlebarsHelpers } from "./templates/helpers";

/**
 * Initialize application-specific components at startup
 */
export function initializeApp() {
  // Register all Handlebars helpers
  registerHandlebarsHelpers();

  // Add other initialization code here
  console.log("Application initialization complete");
}

// Run initialization code
initializeApp();

// Export the initialization function so it can be called explicitly if needed
export default initializeApp;