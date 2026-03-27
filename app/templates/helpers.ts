import Handlebars from "handlebars";

/**
 * Registers all Handlebars helpers used throughout the application.
 * This function should be called early in the app bootstrap process.
 */
export function registerHandlebarsHelpers() {
  // Raw helper - allows passing through content without Handlebars processing
  Handlebars.registerHelper('raw', function (options) {
    return options.fn();
  });

  // Equality comparison helper
  Handlebars.registerHelper('eq', function (a, b) {
    return a === b;
  });

  // Add any future helpers here
}