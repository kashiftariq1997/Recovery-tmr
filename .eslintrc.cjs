module.exports = {
  extends: [
    "@remix-run/eslint-config",
    "@remix-run/eslint-config/node",
    "prettier",
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  plugins: ["@typescript-eslint"],
  parser: "@typescript-eslint/parser",
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
    ecmaFeatures: {
      jsx: true
    }
  },
  rules: {
    "react/prop-types": "off", // Use TypeScript for prop validation
    "@typescript-eslint/explicit-function-return-type": "off",
    "@typescript-eslint/explicit-module-boundary-types": "off",
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": ["warn", {
      "argsIgnorePattern": "^_",
      "varsIgnorePattern": "^_"
    }],
    "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    "prefer-const": "warn",
    "no-var": "error",
  },
  settings: {
    react: {
      version: "detect"
    }
  },
  ignorePatterns: [
    "node_modules/",
    "build/",
    "public/build/",
    ".cache/",
    "*.d.ts",
    "extensions/*/assets/*.min.js",
    "extensions/*/assets/*.js",
    "extensions/*/dist/**",
    "scripts/*.js",
    "temp/",
    "public/assets/**",
    "**/*.min.js"
  ],
  env: {
    browser: true,
    node: true,
    es6: true
  }
}