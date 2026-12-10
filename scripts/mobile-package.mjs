import fs from 'fs';
import path from 'path';

const root = process.cwd();
const requiredPaths = [
  'capacitor.config.ts',
  'public/.well-known/assetlinks.json',
  'public/apple-touch-icon.png',
  'public/icon-192.png',
  'public/icon-512.png',
  'public/pwa-maskable-512x512.png',
  'dist/index.html',
  'dist/manifest.webmanifest',
];

const missing = requiredPaths.filter((p) => !fs.existsSync(path.join(root, p)));

if (missing.length > 0) {
  console.error('MOBILE_PACKAGE_CHECK_FAILED: Missing required artifacts:', missing);
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.webmanifest'), 'utf8'));
const shortcutCount = Array.isArray(manifest.shortcuts) ? manifest.shortcuts.length : 0;
const iconCount = Array.isArray(manifest.icons) ? manifest.icons.length : 0;

console.log(
  JSON.stringify(
    {
      status: 'READY_FOR_PWA_AND_NATIVE_BUILD',
      pwa: {
        name: manifest.name,
        display: manifest.display,
        icons: iconCount,
        shortcuts: shortcutCount,
      },
      androidApk: {
        packageId: 'ir.minadental.clinic',
        config: 'capacitor.config.ts + public/.well-known/assetlinks.json',
        command: 'npx cap sync android && ./gradlew assembleRelease',
      },
      iosIpa: {
        bundleId: 'ir.minadental.clinic',
        config: 'capacitor.config.ts',
        command: 'npx cap sync ios && npx cap open ios (Xcode Archive -> IPA)',
      },
    },
    null,
    2
  )
);
