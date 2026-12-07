/**
 * Widths and `sizes` of the home hero photo, shared by `HeroPhoto.jsx` and the build's
 * preload (`vite/homeHeroPreload.js`), so the preloaded file is the one the page uses.
 */
export const HERO_WIDTHS = Object.freeze([960, 1600, 2400, 3200]);

/**
 * From `lg` (64rem) the car takes three quarters of the content width (80rem less its 2rem
 * padding each side), so at most 57rem; below, up to 48rem.
 */
export const HERO_SIZES = '(min-width: 64rem) min(72vw, 57rem), (min-width: 48rem) 100vw, 125vw';
