import { CATEGORY_LABELS, VEHICLE_CATEGORIES } from '@autolink/shared';
import { ArrowRight, BadgeCheck, CalendarX, ReceiptText, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router';

import { OutlineCar } from '../../components/layout/OutlineCar.jsx';
import { Button, EyebrowRule } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { homeForRole } from '../auth/redirects.js';
import { useMe } from '../auth/useAuth.js';
import { CarGrid } from '../search/CarGrid.jsx';
import { SearchPanel } from '../search/SearchPanel.jsx';
import { searchToParams } from '../search/searchParams.js';
import { useVehicleSearch } from '../search/useCatalogue.js';

const TOP_RATED = { sort: 'rating', page: 1, pageSize: 4 };

const TRUST = [
  { icon: BadgeCheck, text: 'Every car comes from a listed dealership' },
  { icon: ReceiptText, text: 'The trip total up front, no surprises' },
  { icon: CalendarX, text: 'Free cancellation until 24 hours before pickup' },
  { icon: UserRound, text: 'Self-drive or with a driver' },
];

const STEPS = [
  { title: 'Search', text: 'Pick a city and your dates. Only cars free for every day are shown.' },
  {
    title: 'Compare',
    text: 'See the full trip total, the deposit, km terms and the rules of each car.',
  },
  { title: 'Book', text: 'Book instantly or send a request, then pay by card or cash at pickup.' },
];

/** @param {{ id: string, eyebrow: string, title: string, children: import('react').ReactNode, action?: import('react').ReactNode }} props */
function Section({ id, eyebrow, title, children, action }) {
  return (
    <section
      aria-labelledby={id}
      className="mx-auto flex w-full max-w-content flex-col gap-8 px-5 py-16 md:px-8 lg:py-24"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-3">
          <p className="eyebrow flex items-center gap-3 text-fg-muted">
            <EyebrowRule />
            {eyebrow}
          </p>
          <h2 id={id} className="heading text-h2-sm md:text-h2">
            {title}
          </h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Hero() {
  const navigate = useNavigate();
  return (
    <section
      aria-labelledby="home-title"
      className="relative isolate border-b border-hairline bg-surface-1"
    >
      {/* Artwork clipped on its own, so the search popovers can overflow the hero. */}
      <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <OutlineCar className="absolute -right-24 bottom-24 hidden max-w-4xl text-accent-fg opacity-60 lg:block" />
        <div className="absolute inset-0 bg-linear-to-r from-bg via-bg/90 to-transparent" />
      </div>
      <div className="mx-auto flex w-full max-w-content flex-col gap-10 px-5 pt-16 pb-10 md:px-8 lg:pt-28">
        <div className="flex max-w-2xl flex-col gap-6">
          <p className="eyebrow flex items-center gap-3">
            <EyebrowRule />
            Car rental from trusted dealerships
          </p>
          <h1 id="home-title" className="heading text-display-sm md:text-display">
            The right car, the real price
          </h1>
          <p className="max-w-prose text-fg-muted">
            Compare cars from dealerships across Pakistan, self-drive or with a driver, and see the
            full trip total before you book.
          </p>
        </div>
        <SearchPanel
          initial={{}}
          onSubmit={(search) => navigate(`/cars?${searchToParams(search)}`)}
        />
      </div>
    </section>
  );
}

function TrustStrip() {
  return (
    <ul
      className="mx-auto grid w-full max-w-content gap-4 px-5 py-8 sm:grid-cols-2 md:px-8 lg:grid-cols-4"
      data-testid="home-trust"
    >
      {TRUST.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-center gap-3 text-sm">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-accent-fg" />
          {text}
        </li>
      ))}
    </ul>
  );
}

function Categories() {
  return (
    <Section id="home-categories" eyebrow="Find your fit" title="Browse by category">
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {VEHICLE_CATEGORIES.map((category) => (
          <li key={category}>
            <Button
              to={`/cars?category=${category}`}
              variant="secondary"
              fullWidth
              className="h-24 justify-between"
              data-testid={`home-category-${category}`}
            >
              {CATEGORY_LABELS[category]}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function TopRated() {
  const search = useVehicleSearch(TOP_RATED);
  return (
    <Section
      id="home-top-rated"
      eyebrow="Loved by renters"
      title="Top rated cars"
      action={
        <Button to="/cars?sort=rating" variant="ghost" data-testid="home-top-rated-all">
          See all cars
        </Button>
      }
    >
      <CarGrid query={search} pageSize={TOP_RATED.pageSize} testId="home-top-rated" compact />
    </Section>
  );
}

function HowItWorks() {
  return (
    <Section id="home-how" eyebrow="Simple from start to finish" title="How it works">
      <ol className="grid gap-6 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="flex flex-col gap-3 rounded-md border border-hairline bg-surface-1 p-6"
          >
            <span className="font-wide text-h2 font-bold text-accent-fg tabular" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <h3 className="heading text-base">{step.title}</h3>
            <p className="text-sm text-fg-muted">{step.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function DealerBand() {
  const { user } = useMe();
  const area = user ? homeForRole(user.role) : null;
  const isDealer = area === '/dealer';
  return (
    <section aria-labelledby="home-dealers" className="border-y border-hairline bg-surface-1">
      <div className="mx-auto flex w-full max-w-content flex-col gap-6 px-5 py-16 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex max-w-2xl flex-col gap-3">
          <p className="eyebrow text-fg-muted">For dealerships</p>
          <h2 id="home-dealers" className="heading text-h2-sm md:text-h2">
            Run your whole fleet from one dashboard
          </h2>
          <p className="text-fg-muted">
            List cars with photos and your own terms, answer requests, and track every booking and
            payment in one place.
          </p>
        </div>
        <Button
          to={isDealer ? '/dealer' : '/signup?role=dealer'}
          data-testid={isDealer ? 'home-area' : 'home-list-fleet'}
        >
          {isDealer ? 'Open dealer dashboard' : 'List your fleet'}
        </Button>
      </div>
    </section>
  );
}

/** Home (DESIGN_SYSTEM 8.1). */
export function HomePage() {
  useDocumentTitle();
  return (
    <div className="flex flex-col">
      <Hero />
      <TrustStrip />
      <Categories />
      <TopRated />
      <HowItWorks />
      <DealerBand />
    </div>
  );
}
