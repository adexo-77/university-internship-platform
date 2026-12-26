import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const TAILWIND_COLORS = {
  transparent: 'transparent',
  current: 'currentColor',
  chalk: '#F3F5F4',
  surface: '#FFFFFF',
  ink: '#1C2733',
  pencil: '#5B6772',
  line: '#D7DDDB',
  petrol: '#14565F',
  'petrol-hover': '#0F4249',
  'petrol-tint': '#E3EEEF',
  marigold: '#E0A526',
  'marigold-tint': '#FBF1D6',
  moss: '#2F7D52',
  brick: '#B23A2E',
};

const ALLOWED_HEX_COLORS = new Set(Object.values(TAILWIND_COLORS).filter((v) => v.startsWith('#')));

function normalizeHex(color: string): string {
  return color.toUpperCase();
}

function extractHexColorsFromSvg(svgContent: string): string[] {
  const hexRegex = /#[0-9A-Fa-f]{6}/g;
  const matches = svgContent.match(hexRegex);
  return matches ? matches.map(normalizeHex) : [];
}

function extractHexColorsFromHtml(htmlContent: string): string[] {
  const hexRegex = /#[0-9A-Fa-f]{6}/g;
  const matches = htmlContent.match(hexRegex);
  return matches ? matches.map(normalizeHex) : [];
}

describe('Brand Assets Color Compliance', () => {
  it('favicon.svg uses only Tailwind config colors', () => {
    const faviconPath = path.resolve(__dirname, '../../public/favicon.svg');
    const content = fs.readFileSync(faviconPath, 'utf8');
    const hexColors = extractHexColorsFromSvg(content);

    for (const color of hexColors) {
      expect(ALLOWED_HEX_COLORS).toContain(color);
    }
  });

  it('index.html uses only Tailwind config colors', () => {
    const htmlPath = path.resolve(__dirname, '../../index.html');
    const content = fs.readFileSync(htmlPath, 'utf8');
    const hexColors = extractHexColorsFromHtml(content);

    for (const color of hexColors) {
      expect(ALLOWED_HEX_COLORS).toContain(color);
    }
  });

  it('favicon.svg does not contain non-Tailwind colors', () => {
    const faviconPath = path.resolve(__dirname, '../../public/favicon.svg');
    const content = fs.readFileSync(faviconPath, 'utf8');
    const hexColors = extractHexColorsFromSvg(content);

    const forbiddenColors = hexColors.filter((c) => !ALLOWED_HEX_COLORS.has(c));
    expect(forbiddenColors).toEqual([]);
  });

  it('favicon.svg uses petrol square and chalk mark', () => {
    const faviconPath = path.resolve(__dirname, '../../public/favicon.svg');
    const content = fs.readFileSync(faviconPath, 'utf8');
    expect(content).toContain('#14565F');
    expect(content).toContain('#F3F5F4');
    expect(content).toContain('rx="35"');
  });

  it('index.html does not contain non-Tailwind colors', () => {
    const htmlPath = path.resolve(__dirname, '../../index.html');
    const content = fs.readFileSync(htmlPath, 'utf8');
    const hexColors = extractHexColorsFromHtml(content);

    const forbiddenColors = hexColors.filter((c) => !ALLOWED_HEX_COLORS.has(c));
    expect(forbiddenColors).toEqual([]);
  });
});
