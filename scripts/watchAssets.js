/**
 * Script to watch for changes to TypeScript files in theme-src folder
 * and automatically build theme assets when they change.
 *
 * Usage: npm run watch-theme-assets
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

// Get the directory name using ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Define base path for theme source files
const THEME_SRC_DIR = path.join(__dirname, '../theme-src');

/**
 * Function to watch TypeScript files in theme-src folder
 */
async function watchTypeScriptFiles() {
  if (!fs.existsSync(THEME_SRC_DIR)) {
    console.log(`Theme source directory does not exist: ${THEME_SRC_DIR}`);
    console.log('Create TypeScript files in theme-src/ to start watching.');
    return;
  }

  // Check if there are any TypeScript files
  const tsFiles = fs.readdirSync(THEME_SRC_DIR)
    .filter(file => file.endsWith('.ts'));

  if (tsFiles.length === 0) {
    console.log('No TypeScript files found in theme-src directory.');
    console.log('Create .ts files to start watching.');
    return;
  }

  console.log(`🔍 Watching ${tsFiles.length} TypeScript file(s) in theme-src/...`);
  tsFiles.forEach(file => {
    console.log(`  - ${file}`);
  });

  // Set up file watcher
  const watcher = fs.watch(
    THEME_SRC_DIR,
    { persistent: true },
    (eventType, filename) => {
      if (eventType === 'change' && filename && filename.endsWith('.ts')) {
        console.log(`\n🔄 File ${filename} has been changed. Building theme assets...`);

        // Run theme asset build
        exec('npm run build-theme-assets', (error, stdout, stderr) => {
          if (error) {
            console.error(`❌ Error building theme assets: ${error}`);
            return;
          }

          if (stderr) {
            console.error(`⚠️  Warning: ${stderr}`);
          }

          console.log(stdout);
          console.log(`✅ Theme asset build completed for ${filename}`);
          console.log('👀 Continuing to watch for changes...\n');
        });
      }
    }
  );

  console.log('\n👀 Watching for changes... Press Ctrl+C to stop.\n');

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Stopping file watcher...');
    watcher.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.log('\n🛑 Stopping file watcher...');
    watcher.close();
    process.exit(0);
  });
}

/**
 * Main function
 */
async function main() {
  try {
    console.log('🚀 Starting TypeScript file watcher for theme assets...\n');
    await watchTypeScriptFiles();
  } catch (error) {
    console.error('❌ Error starting file watcher:', error);
    process.exit(1);
  }
}

main();