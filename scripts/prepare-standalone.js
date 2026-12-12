const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const standaloneDir = path.join(rootDir, '.next', 'standalone');

if (!fs.existsSync(standaloneDir)) {
  console.error('[prepare-standalone] Error: .next/standalone does not exist. Run "next build" first.');
  process.exit(1);
}

// 1. Copy public -> .next/standalone/public
const publicSrc = path.join(rootDir, 'public');
const publicDest = path.join(standaloneDir, 'public');
if (fs.existsSync(publicSrc)) {
  console.log('[prepare-standalone] Copying public/ -> .next/standalone/public...');
  fs.cpSync(publicSrc, publicDest, { recursive: true, force: true });
}

// 2. Copy .next/static -> .next/standalone/.next/static
const staticSrc = path.join(rootDir, '.next', 'static');
const staticDest = path.join(standaloneDir, '.next', 'static');
if (fs.existsSync(staticSrc)) {
  console.log('[prepare-standalone] Copying .next/static/ -> .next/standalone/.next/static...');
  fs.cpSync(staticSrc, staticDest, { recursive: true, force: true });
}

// 3. Copy prisma/ (dev.db template and schema.prisma)
const prismaSrc = path.join(rootDir, 'prisma');
const prismaDest = path.join(standaloneDir, 'prisma');
if (fs.existsSync(prismaSrc)) {
  console.log('[prepare-standalone] Copying prisma/ -> .next/standalone/prisma...');
  fs.mkdirSync(prismaDest, { recursive: true });
  for (const file of ['dev.db', 'schema.prisma']) {
    const srcFile = path.join(prismaSrc, file);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(prismaDest, file));
    }
  }
}

// 4. Copy .env -> .next/standalone/.env
const envSrc = path.join(rootDir, '.env');
const envDest = path.join(standaloneDir, '.env');
if (fs.existsSync(envSrc)) {
  console.log('[prepare-standalone] Copying .env -> .next/standalone/.env...');
  fs.copyFileSync(envSrc, envDest);
}

// 5. Clean up temporary and non-essential files from standalone node_modules
function cleanUnneededFiles(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      cleanUnneededFiles(fullPath);
    } else {
      if (
        entry.name.includes('.tmp') ||
        entry.name.endsWith('.map') ||
        entry.name.endsWith('.tsbuildinfo')
      ) {
        try {
          fs.unlinkSync(fullPath);
        } catch (e) {}
      }
    }
  }
}

const standaloneNodeModules = path.join(standaloneDir, 'node_modules');
if (fs.existsSync(standaloneNodeModules)) {
  console.log('[prepare-standalone] Stripping .tmp, .map and query engine caches from standalone bundle...');
  cleanUnneededFiles(standaloneNodeModules);
}

// Also clean root node_modules/.prisma/client .tmp files
const rootPrismaClient = path.join(rootDir, 'node_modules', '.prisma', 'client');
if (fs.existsSync(rootPrismaClient)) {
  cleanUnneededFiles(rootPrismaClient);
}

console.log('[prepare-standalone] Standalone assets prepared successfully!');
