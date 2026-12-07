import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HeroPhoto } from './HeroPhoto.jsx';
import { HERO_SIZES } from './heroPhotoSizes.js';

describe('home hero photo', () => {
  it('offers four widths, loads first and stays out of the accessibility tree', () => {
    render(<HeroPhoto />);
    const photo = screen.getByTestId('home-hero-photo');
    const widths = photo
      .getAttribute('srcset')
      .split(', ')
      .map((entry) => entry.split(' ')[1]);
    expect(widths).toEqual(['960w', '1600w', '2400w', '3200w']);
    expect(photo.getAttribute('sizes')).toBe(HERO_SIZES);
    expect(photo.getAttribute('fetchpriority')).toBe('high');
    expect(photo.getAttribute('alt')).toBe('');
    expect(photo.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
