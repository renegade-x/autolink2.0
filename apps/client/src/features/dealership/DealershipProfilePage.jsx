import { PageHeader, useToast } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { DealershipForm } from './DealershipForm.jsx';
import { DefaultsForm } from './DefaultsForm.jsx';
import { LogoUploader } from './LogoUploader.jsx';
import { useMyDealership } from './useDealership.js';

/** A titled card on the profile page. */
function Section({ title, description, children, testId }) {
  return (
    <section
      className="flex flex-col gap-6 rounded-md border border-hairline bg-surface-1 p-6 md:p-8"
      data-testid={testId}
    >
      <header className="flex flex-col gap-1">
        <h2 className="heading text-h2-sm">{title}</h2>
        {description && <p className="text-sm text-fg-muted">{description}</p>}
      </header>
      {children}
    </section>
  );
}

/**
 * Dashboard "Dealership profile" (PRD 5.11): business details, logo, and the default
 * terms and rules for new cars. The guard above it has already loaded the dealership.
 */
export function DealershipProfilePage() {
  useDocumentTitle('Dealership profile');
  const { data: dealership } = useMyDealership();
  const toast = useToast();

  return (
    <div
      className="flex max-w-content flex-col gap-8 px-5 py-8 md:px-8 md:py-10"
      data-testid="dealer-profile-page"
    >
      <PageHeader eyebrow="Dealer dashboard" title="Dealership profile" />
      <Section title="Logo" testId="profile-logo-section">
        <LogoUploader dealership={dealership} />
      </Section>
      <Section
        title="Business details"
        description="Shown on your cars and on your dealership page."
        testId="profile-details-section"
      >
        <DealershipForm
          dealership={dealership}
          submitLabel="Save changes"
          onSaved={() => toast.success('Dealership details saved.')}
        />
      </Section>
      <Section
        title="Defaults for new cars"
        description="Every new car starts with these terms and rules. You can still change each car."
        testId="profile-defaults-section"
      >
        <DefaultsForm defaults={dealership.defaults} />
      </Section>
    </div>
  );
}
