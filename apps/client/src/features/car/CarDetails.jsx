import {
  CATEGORY_LABELS,
  FEATURE_GROUP_LABELS,
  FEATURE_GROUPS,
  formatDate,
  formatPKR,
  FUEL_LABELS,
  RULE_LABELS,
  TRANSMISSION_LABELS,
} from '@autolink/shared';
import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router';

import { DealerLine } from '../../components/ui/index.js';
import { cn } from '../../lib/cn.js';

/** A titled block in the left column of the car page. */
export function DetailSection({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t border-hairline pt-8">
      <h2 id={id} className="heading text-h2-sm">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** @param {{ vehicle: Record<string, any> }} props */
export function SpecChips({ vehicle }) {
  const chips = [
    CATEGORY_LABELS[vehicle.category],
    TRANSMISSION_LABELS[vehicle.transmission],
    FUEL_LABELS[vehicle.fuel],
    `${vehicle.seats} seats`,
    `${vehicle.bags} ${vehicle.bags === 1 ? 'bag' : 'bags'}`,
  ];
  return (
    <ul className="flex flex-wrap gap-2" data-testid="car-specs">
      {chips.map((chip) => (
        <li
          key={chip}
          className="rounded-sm border border-hairline px-3 py-1 text-meta font-semibold"
        >
          {chip}
        </li>
      ))}
    </ul>
  );
}

/** Features grouped as in the catalogue (comfort, safety, ...). */
export function FeatureList({ features }) {
  if (features.length === 0) return <p className="text-sm text-fg-muted">No features listed.</p>;
  return (
    <div className="grid gap-6 sm:grid-cols-2" data-testid="car-features">
      {FEATURE_GROUPS.map((group) => {
        const inGroup = features.filter((feature) => feature.group === group);
        if (inGroup.length === 0) return null;
        return (
          <div key={group} className="flex flex-col gap-2">
            <h3 className="eyebrow text-fg-muted">{FEATURE_GROUP_LABELS[group]}</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {inGroup.map((feature) => (
                <li key={feature.id} className="flex items-center gap-2">
                  <Check aria-hidden="true" className="size-4 text-accent-fg" />
                  {feature.name}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Rules of the car with their fines (PRD 5.6). */
export function RuleList({ rules }) {
  if (rules.length === 0) return <p className="text-sm text-fg-muted">No extra rules.</p>;
  return (
    <ul className="flex flex-col divide-y divide-hairline text-sm" data-testid="car-rules">
      {rules.map((rule, index) => (
        <li key={`${rule.ruleKey}-${index}`} className="flex justify-between gap-4 py-3">
          <span>{rule.ruleKey === 'custom' ? rule.customText : RULE_LABELS[rule.ruleKey]}</span>
          {rule.fineAmount ? (
            <span className="text-fg-muted tabular">Fine {formatPKR(rule.fineAmount)}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** "2 h", "45 min" for the average response time. */
const responseTime = (minutes) =>
  minutes >= 60 ? `${Math.round(minutes / 60)} h` : `${minutes} min`;

/**
 * Trust numbers (PRD 5.2): trips, response rate and time, member since.
 * @param {{ stats: Record<string, any> | null, className?: string }} props
 */
export function TrustFacts({ stats, className }) {
  const facts = [
    stats?.tripsCompleted !== undefined && ['Trips completed', String(stats.tripsCompleted)],
    stats?.responseRatePct !== null &&
      stats?.responseRatePct !== undefined && ['Response rate', `${stats.responseRatePct}%`],
    stats?.avgResponseMinutes && ['Usually replies in', responseTime(stats.avgResponseMinutes)],
    stats?.memberSince && ['On AutoLink since', formatDate(stats.memberSince, 'long')],
  ].filter(Boolean);
  if (facts.length === 0) return null;
  return (
    <dl className={cn('grid grid-cols-2 gap-4 text-sm', className)} data-testid="trust-facts">
      {facts.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1">
          <dt className="text-meta text-fg-muted">{label}</dt>
          <dd className="font-semibold tabular">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Dealership with full address, phone and trust numbers (PRD 5.2, 5.6). */
export function DealerCard({ dealership }) {
  return (
    <div
      className="flex flex-col gap-5 rounded-md border border-hairline bg-surface-1 p-6"
      data-testid="car-dealer"
    >
      <DealerLine
        name={dealership.businessName}
        area={dealership.area}
        city={dealership.city}
        logoUrl={dealership.logoUrl}
      />
      <address className="flex flex-col gap-1 text-sm not-italic text-fg-muted">
        <span>{dealership.addressLine}</span>
        {dealership.phone && (
          <a
            href={`tel:${dealership.phone}`}
            className="font-semibold text-fg hover:underline"
            data-testid="car-dealer-phone"
          >
            {dealership.phone}
          </a>
        )}
        {dealership.openingHours && <span>Open {dealership.openingHours}</span>}
      </address>
      <TrustFacts stats={dealership.stats} className="border-t border-hairline pt-5" />
      <Link
        to={`/dealers/${dealership.id}`}
        className="inline-flex min-h-touch items-center gap-2 self-start text-sm font-semibold text-accent-fg hover:underline"
        data-testid="car-dealer-link"
      >
        See the dealership and its cars
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
