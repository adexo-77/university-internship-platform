import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function generateIcons() {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  // Icon mark SVG for favicon (ink + petrol on transparent)
  const faviconSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="UniPath">
  <defs>
    <mask id="unipath-gap-icon" maskUnits="userSpaceOnUse">
      <rect x="0" y="0" width="160" height="160" fill="white"/>
      <path d="M16 134C56 142 112 106 146 42" stroke-width="26" stroke="black" fill="none" stroke-linecap="round"/>
    </mask>
  </defs>
  <g stroke="currentColor" fill="currentColor" color="#1C2733">
    <g stroke-width="20" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M42 28V88A38 38 0 0 0 118 88V28"/>
    </g>
    <g stroke-width="14" stroke-linecap="round" fill="none" mask="url(#unipath-gap-icon)" color="#14565F">
      <path d="M16 134C56 142 112 106 146 42"/>
    </g>
  </g>
</svg>
`;

  // Icon mark for PNG icons (chalk on petrol rounded square)
  function iconSvg(size) {
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="UniPath">
  <rect x="0" y="0" width="${size}" height="${size}" rx="${size * 0.18}" fill="#14565F"/>
  <g transform="translate(${size * 0.1}, ${size * 0.1}) scale(${size * 0.8 / 160})">
    <defs>
      <mask id="unipath-gap-icon" maskUnits="userSpaceOnUse">
        <rect x="0" y="0" width="160" height="160" fill="white"/>
        <path d="M16 134C56 142 112 106 146 42" stroke-width="26" stroke="black" fill="none" stroke-linecap="round"/>
      </mask>
    </defs>
    <g stroke="#F3F5F4" fill="#F3F5F4" stroke-width="20" stroke-linejoin="round" stroke-linecap="round" fill="none">
      <path d="M42 28V88A38 38 0 0 0 118 88V28"/>
    </g>
    <g stroke="#F3F5F4" fill="#F3F5F4" stroke-width="14" stroke-linecap="round" fill="none" mask="url(#unipath-gap-icon)">
      <path d="M16 134C56 142 112 106 146 42"/>
    </g>
  </g>
</svg>
`;
  }

  const publicDir = path.join(__dirname, 'public');

  // Generate 180x180 apple-touch-icon
  await page.setContent(`<html><body style="margin:0">${iconSvg(180)}</body></html>`);
  await page.locator('svg').screenshot({ path: path.join(publicDir, 'apple-touch-icon.png'), omitBackground: false });
  console.log('Generated apple-touch-icon.png');

  // Generate 192x192
  await page.setContent(`<html><body style="margin:0">${iconSvg(192)}</body></html>`);
  await page.locator('svg').screenshot({ path: path.join(publicDir, 'icon-192.png'), omitBackground: false });
  console.log('Generated icon-192.png');

  // Generate 512x512
  await page.setContent(`<html><body style="margin:0">${iconSvg(512)}</body></html>`);
  await page.locator('svg').screenshot({ path: path.join(publicDir, 'icon-512.png'), omitBackground: false });
  console.log('Generated icon-512.png');

  await browser.close();
  console.log('All icons generated successfully.');
}

generateIcons().catch((err) => {
  console.error('Error generating icons:', err);
  process.exit(1);
});