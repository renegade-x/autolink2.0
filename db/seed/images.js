/**
 * Placeholder car photos for the demo: an outline car on a dark backdrop, rendered
 * once per variant with sharp and written to every image key that uses it.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

import { IMAGE_WIDTHS } from '@autolink/shared';

export const PHOTO_SIZE = Object.freeze({ width: 1600, height: 1200 });

// Seed-only artwork colours, taken from the Nero palette in the design system.
const VARIANTS = [
  { bg: '#17171A', stroke: '#D9B26A' },
  { bg: '#202024', stroke: '#D9B26A' },
  { bg: '#2A2A2F', stroke: '#F5F3EE' },
  { bg: '#17171A', stroke: '#A3A3AD' },
  { bg: '#202024', stroke: '#F5F3EE' },
  { bg: '#2A2A2F', stroke: '#D9B26A' },
];

/** @param {{ bg: string, stroke: string }} variant */
function carSvg({ bg, stroke }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO_SIZE.width}" height="${PHOTO_SIZE.height}" viewBox="0 0 1600 1200">
  <rect width="1600" height="1200" fill="${bg}"/>
  <line x1="200" y1="860" x2="1400" y2="860" stroke="${stroke}" stroke-opacity="0.25" stroke-width="6"/>
  <g fill="none" stroke="${stroke}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
    <path d="M330 780 L355 660 Q372 610 440 598 L610 570 L755 458 Q790 430 850 430 L1080 430 Q1140 430 1180 470 L1290 578 L1385 600 Q1445 615 1455 670 L1465 780 Z"/>
    <path d="M640 575 L775 472 L955 472 L955 575 Z"/>
    <path d="M995 472 L1105 472 L1205 575 L995 575 Z"/>
    <circle cx="525" cy="790" r="88"/>
    <circle cx="1225" cy="790" r="88"/>
  </g>
</svg>`;
}

/** @returns {Promise<Map<number, Buffer>[]>} per variant, WebP buffers by width */
async function renderVariants() {
  return Promise.all(
    VARIANTS.map(async (variant) => {
      const svg = Buffer.from(carSvg(variant));
      const byWidth = new Map();
      for (const width of IMAGE_WIDTHS) {
        byWidth.set(width, await sharp(svg).resize({ width }).webp({ quality: 80 }).toBuffer());
      }
      return byWidth;
    }),
  );
}

/**
 * Storage key for one width of an image (ARCHITECTURE 6.7).
 * @param {string} vehicleId
 * @param {string} imageId
 * @param {number} width
 */
export const imageKey = (vehicleId, imageId, width) =>
  `vehicles/${vehicleId}/${imageId}-${width}.webp`;

/**
 * Removes previous demo photos and writes new ones.
 * @param {string} uploadDir
 * @param {{ vehicleId: string, id: string, variant: number }[]} images
 */
export async function writePlaceholderImages(uploadDir, images) {
  const vehiclesDir = path.resolve(uploadDir, 'vehicles');
  await rm(vehiclesDir, { recursive: true, force: true });
  const rendered = await renderVariants();

  const dirs = new Set(images.map((image) => path.join(vehiclesDir, image.vehicleId)));
  await Promise.all([...dirs].map((dir) => mkdir(dir, { recursive: true })));

  await Promise.all(
    images.flatMap((image) =>
      IMAGE_WIDTHS.map((width) =>
        writeFile(
          path.resolve(uploadDir, imageKey(image.vehicleId, image.id, width)),
          rendered[image.variant % rendered.length].get(width),
        ),
      ),
    ),
  );
}
