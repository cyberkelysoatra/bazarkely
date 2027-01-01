import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Get bump type from command line (patch, minor, major)
const bumpType = process.argv[2] || 'patch';

// Read current version from appVersion.ts
const appVersionPath = join(__dirname, '../src/constants/appVersion.ts');
let content = readFileSync(appVersionPath, 'utf8');

// Extract current version
const versionMatch = content.match(/APP_VERSION = '(\d+)\.(\d+)\.(\d+)'/);
if (!versionMatch) {
  console.error('Could not find APP_VERSION in appVersion.ts');
  process.exit(1);
}

let [, major, minor, patch] = versionMatch.map(Number);

// Increment version
switch (bumpType) {
  case 'major':
    major++;
    minor = 0;
    patch = 0;
    break;
  case 'minor':
    minor++;
    patch = 0;
    break;
  case 'patch':
  default:
    patch++;
    break;
}

const newVersion = `${major}.${minor}.${patch}`;
const today = new Date().toISOString().split('T')[0];

// Update APP_VERSION
content = content.replace(/APP_VERSION = '[^']+'/, `APP_VERSION = '${newVersion}'`);

// Update APP_BUILD_DATE
content = content.replace(/APP_BUILD_DATE = '[^']+'/, `APP_BUILD_DATE = '${today}'`);

// Write back
writeFileSync(appVersionPath, content);

// Also update package.json
const packagePath = join(__dirname, '../package.json');
const packageJson = JSON.parse(readFileSync(packagePath, 'utf8'));
packageJson.version = newVersion;
writeFileSync(packagePath, JSON.stringify(packageJson, null, 4) + '\n');

// Same version for the offline copy of the game (public/jeu/sw.js, NAVY-CC-05)
const gameSwPath = join(__dirname, '../public/jeu/sw.js');
writeFileSync(gameSwPath, readFileSync(gameSwPath, 'utf8').replace(/const VERSION = '[^']+'/, `const VERSION = '${newVersion}'`));
// Its files are asked with ?v=<version>: Cloudflare lets browsers keep .js and .css for 4 hours.
const gamePagePath = join(__dirname, '../public/jeu/index.html');
writeFileSync(gamePagePath, readFileSync(gamePagePath, 'utf8').replace(/\?v=\d+\.\d+\.\d+"/g, `?v=${newVersion}"`));

console.log(`Version bumped to ${newVersion} (${bumpType})`);
console.log(`Build date: ${today}`);
console.log('');
console.log('Next steps:');
console.log('1. Add new entry to VERSION_HISTORY in appVersion.ts');
console.log(`2. git add -A && git commit -m "chore: bump version to ${newVersion}"`);
console.log('3. git push origin main');
