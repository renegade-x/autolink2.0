/**
 * Responsive photos: every car photo is stored at 400, 800 and 1600 px wide.
 */
import { IMAGE_WIDTHS } from '@autolink/shared';

/**
 * `srcset` for a photo's URLs by width.
 * @param {Record<number, string>} urls e.g. { 400: '/uploads/…-400.webp', … }
 */
export const srcSet = (urls) =>
  IMAGE_WIDTHS.filter((width) => urls?.[width])
    .map((width) => `${urls[width]} ${width}w`)
    .join(', ');

/** `sizes` for the common layouts, so the browser picks the smallest file that is sharp. */
export const PHOTO_SIZES = Object.freeze({
  thumb: '(min-width: 64rem) 12rem, 45vw',
  card: '(min-width: 64rem) 22rem, (min-width: 48rem) 45vw, 100vw',
  hero: '100vw',
});
