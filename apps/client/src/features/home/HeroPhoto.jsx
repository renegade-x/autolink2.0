import car1600 from './hero/mclaren-1600.webp';
import car2400 from './hero/mclaren-2400.webp';
import car3200 from './hero/mclaren-3200.webp';
import car960 from './hero/mclaren-960.webp';
import { HERO_SIZES, HERO_WIDTHS } from './heroPhotoSizes.js';

const FILES = [car960, car1600, car2400, car3200];
const SRC_SET = FILES.map((url, index) => `${url} ${HERO_WIDTHS[index]}w`).join(', ');

/** Faint dot grid and slowly drifting specks, fading out away from the car. */
function HeroBackdrop() {
  return (
    <div className="hero-fade-mask absolute inset-0 overflow-hidden">
      <div className="hero-dots absolute inset-0" />
      <div className="hero-specks absolute inset-x-0 top-0 animate-hero-drift" />
    </div>
  );
}

/** Mostly horizontal blur for the car's rear (`hero-motion-blur`), with room to spread. */
function MotionBlurFilter() {
  return (
    <svg className="absolute size-0">
      <filter id="hero-motion-blur" x="-25%" y="-25%" width="150%" height="150%">
        <feGaussianBlur stdDeviation="40 6" />
      </filter>
    </svg>
  );
}

/**
 * The car: sharp, fading out to the left, over a motion-blurred copy its rear dissolves
 * into. Both use the same files, so the copy downloads nothing extra. The copy sits in a
 * frame larger than the car (left 1/5 and top/bottom 1/2 of its size), because a mask
 * clips to its element's box: masking the image itself cut the blur off in hard edges.
 */
function HeroCar() {
  const shared = { src: car1600, srcSet: SRC_SET, sizes: HERO_SIZES, alt: '' };
  return (
    <>
      <img
        {...shared}
        fetchPriority="high"
        className="hero-car-fade relative w-full"
        data-testid="home-hero-photo"
      />
      <div className="hero-motion-frame absolute -inset-y-1/2 -left-1/5 right-0 opacity-55">
        <img {...shared} className="hero-motion-blur absolute top-1/4 left-1/6 w-5/6" />
      </div>
    </>
  );
}

/**
 * Side profile of a red car, cut out of its photo (`hero/CREDITS.md`), behind the headline
 * at every width, over a soft spotlight and floor glow (a warm studio shade in Ivory). Its
 * rear dissolves into a motion blur and the floor fades into the hero colour. From `lg` the car sits right inside the content width (its
 * right edge lines up with the search panel); below `lg` it sits behind the headline with its rear off the left edge.
 */
export function HeroPhoto() {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <MotionBlurFilter />
      <HeroBackdrop />
      <div className="relative mx-auto h-full max-w-content">
        <div className="absolute top-12 -left-1/3 w-5/4 md:top-8 md:-left-1/6 md:w-full lg:top-2/5 lg:right-8 lg:left-auto lg:w-3/4 lg:-translate-y-1/2">
          <div className="hero-spotlight absolute -inset-x-1/4 -inset-y-full" />
          <div className="hero-spotlight absolute inset-x-0 -bottom-4 h-10" />
          <HeroCar />
        </div>
      </div>
      <div className="absolute inset-0 bg-linear-to-r from-hero via-hero/60 to-transparent light:via-hero/20 lg:hidden" />
      <div className="absolute inset-0 bg-linear-to-t from-hero via-hero/30 to-transparent lg:via-transparent" />
    </div>
  );
}
