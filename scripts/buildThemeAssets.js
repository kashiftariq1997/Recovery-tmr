/**
 * Script to compile TypeScript theme source files and minify them for theme extensions
 *
 * Workflow:
 * 1. Compile TypeScript files from theme-src/ to JavaScript using proper tsc
 * 2. Minify the compiled JavaScript
 * 3. Place minified files in extensions/theme-extension/assets/
 * 4. Update corresponding Liquid files to reference minified versions
 *
 * Usage: npm run build-theme-assets
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { minify } from "terser";
import { fileURLToPath } from "url";

// Get the directory name using ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Define paths
const PROJECT_ROOT = path.join(__dirname, "..");
const THEME_SRC_DIR = path.join(PROJECT_ROOT, "theme-src");
const THEME_EXTENSION_DIR = path.join(
  PROJECT_ROOT,
  "extensions",
  "theme-extension",
);
const ASSETS_DIR = path.join(THEME_EXTENSION_DIR, "assets");
const TEMP_JS_DIR = path.join(PROJECT_ROOT, "temp-js");
const SHOPIFY_FILE_SIZE_LIMIT = 10240; // 10KB in bytes

/**
 * Ensure required directories exist
 */
function ensureDirectories() {
  if (!fs.existsSync(THEME_SRC_DIR)) {
    fs.mkdirSync(THEME_SRC_DIR, { recursive: true });
    console.log(`Created theme-src directory: ${THEME_SRC_DIR}`);
  }

  if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
    console.log(`Created assets directory: ${ASSETS_DIR}`);
  }

  if (!fs.existsSync(TEMP_JS_DIR)) {
    fs.mkdirSync(TEMP_JS_DIR, { recursive: true });
  }
}

/**
 * Find all TypeScript files in theme-src directory
 */
function findTypeScriptFiles() {
  try {
    if (!fs.existsSync(THEME_SRC_DIR)) {
      return [];
    }

    const tsFiles = fs
      .readdirSync(THEME_SRC_DIR)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) => !file.endsWith("-constants.ts")) // Exclude app-specific constants files
      .filter((file) => file !== "constants.ts") // Exclude generic constants file
      .filter((file) => !file.startsWith("_")) // Exclude template files
      .map((file) => path.join(THEME_SRC_DIR, file));

    return tsFiles;
  } catch (error) {
    console.error("Error finding TypeScript files:", error);
    return [];
  }
}

/**
 * Inline constants from constants.ts into TypeScript files
 */
function inlineConstants(sourceCode, sourceFilePath) {
  // Check if the file imports constants
  const importMatch = sourceCode.match(
    /import\s*\{\s*([^}]+)\s*\}\s*from\s*['"]\.\/constants['"];?/,
  );

  if (!importMatch) {
    return sourceCode; // No constants import, return as-is
  }

  const importedItems = importMatch[1].split(",").map((item) => item.trim());

  // Read the constants file
  const constantsPath = path.join(THEME_SRC_DIR, "constants.ts");
  if (!fs.existsSync(constantsPath)) {
    console.warn(
      "⚠️  Constants file not found, skipping inlining for:",
      path.basename(sourceFilePath),
    );
    return sourceCode;
  }

  const constantsContent = fs.readFileSync(constantsPath, "utf8");

  // Extract type definitions and constants
  let inlinedCode = sourceCode;

  // Remove the import statement
  inlinedCode = inlinedCode.replace(
    /import\s*\{\s*[^}]+\s*\}\s*from\s*['"]\.\/constants['"];?\s*\n?/,
    "",
  );

  // Extract type definitions
  const typeDefinitions = [];
  if (
    importedItems.includes("APP_CONFIG") ||
    importedItems.includes("APP_UTILS")
  ) {
    // Extract all the type exports we need
    const typeMatches = constantsContent.match(
      /export type (AppConfig|ApiEndpoints|StorageKeys|CssPrefixes|DataAttributes|CustomElements|GlobalObjects|Events|ElementIds) = [^;]+;/g,
    );
    if (typeMatches) {
      typeMatches.forEach((typeMatch) => {
        const typeDef = typeMatch.replace("export ", "");
        typeDefinitions.push(typeDef);
      });
    }
  }

  // Extract APP_CONFIG object
  const appConfigMatch = constantsContent.match(
    /export const APP_CONFIG = ({[\s\S]*?}) as const;/,
  );
  if (appConfigMatch && importedItems.includes("APP_CONFIG")) {
    const appConfigObject = appConfigMatch[1];
    typeDefinitions.push(`const APP_CONFIG = ${appConfigObject} as const;`);
  }

  // Extract APP_UTILS object
  const appUtilsMatch = constantsContent.match(
    /export const APP_UTILS = ({[\s\S]*?}) as const;/,
  );
  if (appUtilsMatch && importedItems.includes("APP_UTILS")) {
    const appUtilsObject = appUtilsMatch[1];
    typeDefinitions.push(`const APP_UTILS = ${appUtilsObject} as const;`);
  }

  // Prepend all definitions to the file
  if (typeDefinitions.length > 0) {
    inlinedCode = `// Inlined constants and types\n${typeDefinitions.join("\n")}\n\n${inlinedCode}`;
  }

  console.log(`  ✅ Inlined constants for ${path.basename(sourceFilePath)}`);
  return inlinedCode;
}

/**
 * Preprocess and compile TypeScript files individually to inline constants
 */
function preprocessAndCompileFiles() {
  try {
    console.log(
      "🔄 Preprocessing and compiling TypeScript files individually...",
    );

    const tsFiles = findTypeScriptFiles();

    if (tsFiles.length === 0) {
      return true;
    }

    // Process each TypeScript file individually
    for (const tsFile of tsFiles) {
      const fileName = path.basename(tsFile, ".ts");
      console.log(`\nProcessing ${fileName}.ts...`);

      // Read and inline constants
      const sourceCode = fs.readFileSync(tsFile, "utf8");
      const inlinedCode = inlineConstants(sourceCode, tsFile);

      // Create individual temp file
      const tempFilePath = path.join(TEMP_JS_DIR, `${fileName}.ts`);
      fs.writeFileSync(tempFilePath, inlinedCode, "utf8");

      // Compile this individual file
      const buildTsConfig = {
        compilerOptions: {
          target: "ES2018",
          module: "ES2020",
          lib: ["ES2018", "DOM", "DOM.Iterable"],
          moduleResolution: "node",
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          strict: true,
          noImplicitAny: true,
          strictNullChecks: true,
          strictFunctionTypes: true,
          strictBindCallApply: true,
          strictPropertyInitialization: true,
          noImplicitReturns: true,
          noImplicitThis: true,
          alwaysStrict: true,
          noUnusedLocals: false,
          noUnusedParameters: false,
          exactOptionalPropertyTypes: true,
          noImplicitOverride: true,
          noPropertyAccessFromIndexSignature: false,
          noUncheckedIndexedAccess: false,
          declaration: false,
          declarationMap: false,
          sourceMap: false,
          removeComments: true,
          noEmit: false,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
          experimentalDecorators: false,
          emitDecoratorMetadata: false,
          composite: false,
          incremental: false,
          isolatedModules: true,
          outDir: "./temp-js",
          rootDir: "./temp-js",
        },
        include: [`temp-js/${fileName}.ts`],
        exclude: ["node_modules"],
      };

      const buildTsConfigPath = path.join(
        PROJECT_ROOT,
        `tsconfig.${fileName}.json`,
      );
      fs.writeFileSync(
        buildTsConfigPath,
        JSON.stringify(buildTsConfig, null, 2),
      );

      // Compile this individual file
      try {
        execSync(`npx tsc --project ${buildTsConfigPath}`, {
          cwd: PROJECT_ROOT,
          stdio: "pipe",
        });
        console.log(`  ✅ Compiled ${fileName}.ts successfully`);
      } catch (tscError) {
        console.error(`❌ TypeScript compilation failed for ${fileName}.ts`);
        throw tscError;
      }

      // Clean up temp files
      fs.unlinkSync(tempFilePath);
      fs.unlinkSync(buildTsConfigPath);
    }

    console.log("✅ All files processed successfully");
    return true;
  } catch (error) {
    console.error("❌ Processing failed:", error.message);
    return false;
  }
}

/**
 * Compile TypeScript files to JavaScript using proper tsc
 */
function compileTypeScript(sourceDir = THEME_SRC_DIR) {
  try {
    console.log("🔄 Compiling TypeScript files with tsc...");

    const themeTsConfigPath = path.join(THEME_SRC_DIR, "tsconfig.json");

    // Check if theme-src/tsconfig.json exists
    if (!fs.existsSync(themeTsConfigPath)) {
      throw new Error(
        `TypeScript configuration not found at: ${themeTsConfigPath}`,
      );
    }

    // Create build-specific tsconfig that extends the theme tsconfig
    const buildTsConfig = {
      extends: "./theme-src/tsconfig.json",
      compilerOptions: {
        // Override settings for build
        outDir: "./temp-js",
        rootDir:
          sourceDir === THEME_SRC_DIR ? "./theme-src" : "./temp-preprocess",
        sourceMap: false, // Disable source maps for production build
        removeComments: true, // Remove comments for smaller output
        noEmit: false, // Enable emit for build
      },
      include: [
        sourceDir === THEME_SRC_DIR ? "theme-src/**/*" : "temp-preprocess/**/*",
      ],
      exclude: ["node_modules", "dist", "extensions", "temp-js"].concat(
        sourceDir === THEME_SRC_DIR ? ["temp-preprocess"] : [],
      ),
    };

    const buildTsConfigPath = path.join(PROJECT_ROOT, "tsconfig.build.json");
    fs.writeFileSync(buildTsConfigPath, JSON.stringify(buildTsConfig, null, 2));

    // Compile TypeScript with proper error handling
    try {
      execSync(`npx tsc --project ${buildTsConfigPath}`, {
        cwd: PROJECT_ROOT,
        stdio: "inherit",
      });
    } catch (tscError) {
      console.error(
        "❌ TypeScript compilation failed. Please fix the TypeScript errors above.",
      );
      throw tscError;
    }

    // Clean up temporary build tsconfig
    fs.unlinkSync(buildTsConfigPath);

    console.log("✅ TypeScript compilation completed successfully");
    return true;
  } catch (error) {
    console.error("❌ TypeScript compilation failed:", error.message);
    return false;
  }
}

/**
 * Minify JavaScript using Terser with optimized settings
 */
async function minifyJavaScript(code) {
  try {
    const result = await minify(code, {
      compress: {
        // Aggressive compression for production
        arguments: true,
        booleans_as_integers: false,
        drop_console: false, // Keep console logs for debugging
        drop_debugger: true,
        ecma: 2018,
        hoist_funs: false,
        hoist_props: true,
        hoist_vars: false,
        inline: 3,
        loops: true,
        negate_iife: true,
        properties: true,
        reduce_funcs: true,
        reduce_vars: true,
        switches: true,
        toplevel: false,
        typeofs: true,
        unsafe: false,
        unsafe_arrows: false,
        unsafe_comps: false,
        unsafe_Function: false,
        unsafe_math: false,
        unsafe_symbols: false,
        unsafe_methods: false,
        unsafe_proto: false,
        unsafe_regexp: false,
        unsafe_undefined: false,
        unused: true,
        pure_funcs: [],
        pure_getters: "strict",
        keep_fargs: true,
        keep_fnames: true, // Keep function names for debugging
        keep_infinity: false,
      },
      mangle: {
        // Mangle names for smaller file size
        toplevel: false,
        eval: false,
        keep_fnames: true, // Keep function names for debugging
        reserved: ["window", "document", "console", "customElements"], // Preserve global objects
      },
      format: {
        // Output formatting
        comments: false,
        ecma: 2018,
        indent_level: 0,
        indent_start: 0,
        inline_script: false,
        keep_numbers: false,
        max_line_len: false,
        preamble: null,
        preserve_annotations: false,
        quote_keys: false,
        quote_style: 0,
        semicolons: true,
        shebang: true,
        webkit: false,
        wrap_iife: false,
        wrap_func_args: true,
      },
      ecma: 2018,
      keep_classnames: false,
      keep_fnames: false,
      ie8: false,
      module: false,
      nameCache: null,
      safari10: false,
      toplevel: false,
    });

    return result.code || code;
  } catch (error) {
    console.error("Error minifying with Terser:", error);
    // Fallback to basic minification
    return code
      .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "") // Remove comments
      .replace(/\s+/g, " ") // Collapse whitespace
      .trim();
  }
}

/**
 * Atomically write file content, only if content has changed
 * This prevents file watchers from triggering unnecessary updates
 */
function atomicWriteFile(filePath, content, encoding = "utf8") {
  try {
    // Check if file exists and content is the same
    if (fs.existsSync(filePath)) {
      const existingContent = fs.readFileSync(filePath, encoding);
      if (existingContent === content) {
        // Content unchanged, skip write to avoid triggering watchers
        return false;
      }
    }

    // Write to temporary file first
    const tempFilePath = `${filePath}.tmp`;
    fs.writeFileSync(tempFilePath, content, encoding);

    // Atomically replace the target file
    // Use copyFileSync + unlinkSync as fallback if renameSync fails
    try {
      fs.renameSync(tempFilePath, filePath);
    } catch (renameError) {
      // If rename fails (e.g., file is locked), try copy + unlink
      fs.copyFileSync(tempFilePath, filePath);
      fs.unlinkSync(tempFilePath);
    }

    return true;
  } catch (error) {
    // Clean up temp file if it exists
    const tempFilePath = `${filePath}.tmp`;
    if (fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // Ignore cleanup errors
      }
    }
    throw error;
  }
}

/**
 * Find corresponding liquid file for a JS file
 */
function findLiquidFile(jsFileName) {
  const baseFileName = path.basename(jsFileName, ".js");

  // Look for liquid files in blocks directory
  const blocksDir = path.join(THEME_EXTENSION_DIR, "blocks");
  if (fs.existsSync(blocksDir)) {
    const liquidFile = path.join(blocksDir, `${baseFileName}.liquid`);
    if (fs.existsSync(liquidFile)) {
      return liquidFile;
    }
  }

  // Look for liquid files in snippets directory
  const snippetsDir = path.join(THEME_EXTENSION_DIR, "snippets");
  if (fs.existsSync(snippetsDir)) {
    const liquidFile = path.join(snippetsDir, `${baseFileName}.liquid`);
    if (fs.existsSync(liquidFile)) {
      return liquidFile;
    }
  }

  return null;
}

/**
 * Update liquid file to use minified JS
 */
function updateLiquidFile(liquidFilePath, jsFileName) {
  try {
    if (!fs.existsSync(liquidFilePath)) {
      return false;
    }

    const content = fs.readFileSync(liquidFilePath, "utf8");
    const baseName = path.basename(jsFileName, ".js");

    // Check for various patterns where JS files might be referenced
    const patterns = [
      // "javascript": "filename.js" pattern
      new RegExp(`"javascript":\\s*"${baseName}\\.js"`, "g"),
      // asset_url filter pattern
      new RegExp(`'${baseName}\\.js'\\s*\\|\\s*asset_url`, "g"),
      new RegExp(`"${baseName}\\.js"\\s*\\|\\s*asset_url`, "g"),
      // src attribute pattern
      new RegExp(`src="[^"]*${baseName}\\.js"`, "g"),
    ];

    let updatedContent = content;
    let hasUpdates = false;

    patterns.forEach((pattern) => {
      if (pattern.test(content)) {
        if (pattern.source.includes('"javascript"')) {
          updatedContent = updatedContent.replace(
            pattern,
            `"javascript": "${baseName}.min.js"`,
          );
        } else if (pattern.source.includes("asset_url")) {
          updatedContent = updatedContent.replace(
            new RegExp(`'${baseName}\\.js'`, "g"),
            `'${baseName}.min.js'`,
          );
          updatedContent = updatedContent.replace(
            new RegExp(`"${baseName}\\.js"`, "g"),
            `"${baseName}.min.js"`,
          );
        } else if (pattern.source.includes("src=")) {
          updatedContent = updatedContent.replace(
            new RegExp(`${baseName}\\.js`, "g"),
            `${baseName}.min.js`,
          );
        }
        hasUpdates = true;
      }
    });

    if (hasUpdates) {
      // Use atomic write to prevent file watcher issues
      atomicWriteFile(liquidFilePath, updatedContent, "utf8");
      return true;
    }

    return false;
  } catch (error) {
    console.error(`Error updating liquid file ${liquidFilePath}:`, error);
    return false;
  }
}

/**
 * Process compiled JavaScript files
 */
async function processCompiledFiles() {
  try {
    const jsFiles = fs
      .readdirSync(TEMP_JS_DIR)
      .filter((file) => file.endsWith(".js"))
      .map((file) => path.join(TEMP_JS_DIR, file));

    if (jsFiles.length === 0) {
      console.log("No compiled JavaScript files found");
      return;
    }

    console.log(
      `\n🔄 Processing ${jsFiles.length} compiled JavaScript file(s)...`,
    );

    for (const jsFile of jsFiles) {
      const fileName = path.basename(jsFile);
      const baseFileName = path.basename(jsFile, ".js");
      const minFileName = `${baseFileName}.min.js`;
      const minFilePath = path.join(ASSETS_DIR, minFileName);

      console.log(`\nProcessing ${fileName}...`);

      // Read the compiled JavaScript
      const sourceCode = fs.readFileSync(jsFile, "utf8");
      console.log(
        `  Compiled size: ${sourceCode.length} bytes (${(sourceCode.length / 1024).toFixed(2)}KB)`,
      );

      // Minify the code
      const minifiedCode = await minifyJavaScript(sourceCode);
      console.log(
        `  Minified size: ${minifiedCode.length} bytes (${(minifiedCode.length / 1024).toFixed(2)}KB)`,
      );

      const sizeReduction = (
        (1 - minifiedCode.length / sourceCode.length) *
        100
      ).toFixed(2);
      console.log(`  Size reduction: ${sizeReduction}%`);

      // Use atomic write to prevent file watcher issues
      // Only writes if content has changed
      const wasWritten = atomicWriteFile(minFilePath, minifiedCode, "utf8");
      if (!wasWritten) {
        console.log(`  ⏭️  Skipped writing ${minFileName} (content unchanged)`);
      }

      // Find and update corresponding liquid file
      const liquidFile = findLiquidFile(jsFile);
      if (liquidFile && updateLiquidFile(liquidFile, fileName)) {
        console.log(
          `  Updated ${path.basename(liquidFile)} to use minified JS`,
        );
      }

      // Check if minified file is still over Shopify's limit
      if (minifiedCode.length > SHOPIFY_FILE_SIZE_LIMIT) {
        console.warn(
          `  ⚠️  WARNING: ${minFileName} is still over Shopify's 10KB limit!`,
        );
      } else {
        console.log(`  ✅ ${minFileName} is under Shopify's 10KB limit`);
      }
    }
  } catch (error) {
    console.error("Error processing compiled files:", error);
  }
}

/**
 * Clean up temporary files
 */
function cleanup() {
  try {
    if (fs.existsSync(TEMP_JS_DIR)) {
      fs.rmSync(TEMP_JS_DIR, { recursive: true, force: true });
    }

    const preprocessDir = path.join(PROJECT_ROOT, "temp-preprocess");
    if (fs.existsSync(preprocessDir)) {
      fs.rmSync(preprocessDir, { recursive: true, force: true });
    }

    // Clean up any individual tsconfig files
    const files = fs.readdirSync(PROJECT_ROOT);
    files.forEach((file) => {
      if (
        file.startsWith("tsconfig.") &&
        file.endsWith(".json") &&
        file !== "tsconfig.json"
      ) {
        const filePath = path.join(PROJECT_ROOT, file);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    });
  } catch (error) {
    console.error("Error during cleanup:", error);
  }
}

/**
 * Main function
 */
async function main() {
  try {
    console.log("🚀 Building theme assets from TypeScript sources...\n");

    // Ensure directories exist
    ensureDirectories();

    // Find TypeScript files
    const tsFiles = findTypeScriptFiles();

    if (tsFiles.length === 0) {
      console.log("No TypeScript files found in theme-src directory.");
      console.log(`Create .ts files in: ${THEME_SRC_DIR}`);
      return;
    }

    console.log(`Found ${tsFiles.length} TypeScript file(s):`);
    tsFiles.forEach((file) => {
      console.log(`  - ${path.basename(file)}`);
    });

    const startTime = Date.now();

    // Step 1: Preprocess and compile TypeScript files individually
    if (!preprocessAndCompileFiles()) {
      cleanup();
      process.exit(1);
    }

    // Step 2: Process and minify compiled JavaScript
    await processCompiledFiles();

    // Step 3: Cleanup
    cleanup();

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\n✅ Theme asset build completed in ${duration}s!`);
  } catch (error) {
    console.error("❌ Build failed:", error);
    cleanup();
    process.exit(1);
  }
}

main();
