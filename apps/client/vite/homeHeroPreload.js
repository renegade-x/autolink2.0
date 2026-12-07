/**
 * Writes `dist/home.html`: `index.html` plus a preload for the home hero photo. The server
 * sends it for "/" only. Without the preload the photo, the home page's LCP element, starts
 * downloading only after the main bundle and the home chunk have run; other pages must not
 * pay for a photo they never show.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { HERO_SIZES } from '../src/features/home/heroPhotoSizes.js';

const HERO_SOURCE = /features\/home\/hero\/[\w-]+-(\d+)\.webp$/;

/**
 * @param {import('rollup').OutputBundle} bundle
 * @returns {{ url: string, width: number }[]} hero files, narrowest first
 */
function heroFiles(bundle) {
  return Object.values(bundle)
    .flatMap((file) => {
      const source = (file.originalFileNames ?? []).find((name) => HERO_SOURCE.test(name));
      return source
        ? [{ url: `/${file.fileName}`, width: Number(HERO_SOURCE.exec(source)[1]) }]
        : [];
    })
    .sort((a, b) => a.width - b.width);
}

/** @returns {import('vite').Plugin} */
export function homeHeroPreload() {
  return {
    name: 'autolink-home-hero-preload',
    apply: 'build',
    async writeBundle(options, bundle) {
      const files = heroFiles(bundle);
      if (files.length === 0) throw new Error('Home hero photos missing from the build');
      // Same srcset and sizes as the <img> in HeroPhoto.jsx, so the browser reuses the download.
      const srcSet = files.map(({ url, width }) => `${url} ${width}w`).join(', ');
      const link = `<link rel="preload" as="image" imagesrcset="${srcSet}" imagesizes="${HERO_SIZES}" fetchpriority="high">`;
      const index = await readFile(path.join(options.dir, 'index.html'), 'utf8');
      await writeFile(
        path.join(options.dir, 'home.html'),
        index.replace('</head>', `${link}</head>`),
      );
    },
  };
}
