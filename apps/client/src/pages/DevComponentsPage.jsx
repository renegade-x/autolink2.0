/**
 * Development-only gallery of every UI component and state, for visual checks at
 * 390, 768 and 1920 px (plan Phase 5.6). The route exists only in `vite dev`.
 */
import { BOOKING_STATUS_VALUES } from '@autolink/shared';
import { Heart, Search } from 'lucide-react';
import { useState } from 'react';

import {
  Button,
  Checkbox,
  DealerLine,
  EmptyState,
  FilterChip,
  IconButton,
  Input,
  Logo,
  Modal,
  PageHeader,
  Pagination,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  StatusBadge,
  Switch,
  Tabs,
  Textarea,
  useToast,
} from '../components/ui/index.js';
import { useTheme } from '../lib/theme.jsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';

function Section({ title, children }) {
  return (
    <section className="flex flex-col gap-4 border-t border-hairline pt-8">
      <h2 className="heading text-h2-sm">{title}</h2>
      {children}
    </section>
  );
}

const Row = ({ children }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

function ButtonsSection() {
  return (
    <Section title="Buttons">
      {['md', 'sm'].map((size) => (
        <Row key={size}>
          <Button size={size}>Request to book</Button>
          <Button size={size} variant="secondary">
            Edit search
          </Button>
          <Button size={size} variant="ghost">
            Cancel
          </Button>
          <Button size={size} variant="danger">
            Decline
          </Button>
          <Button size={size} loading>
            Saving
          </Button>
          <Button size={size} disabled>
            Disabled
          </Button>
        </Row>
      ))}
      <Row>
        <IconButton label="Search">
          <Search aria-hidden="true" />
        </IconButton>
        <IconButton label="Save car">
          <Heart aria-hidden="true" />
        </IconButton>
      </Row>
      <Button fullWidth>Full width</Button>
    </Section>
  );
}

function FormsSection() {
  return (
    <Section title="Form fields">
      <div className="grid gap-6 md:grid-cols-2">
        <Input label="Full name" name="dev-name" placeholder="Ayesha Malik" />
        <Input label="Email" name="dev-email" hint="We never share it." />
        <Input label="Phone" name="dev-phone" defaultValue="0300" error="Enter 10 to 15 digits." />
        <Input label="Disabled" name="dev-disabled" disabled defaultValue="Read only" />
        <Select
          label="City"
          name="dev-city"
          placeholder="Choose a city"
          options={['Lahore', 'Karachi', 'Islamabad'].map((c) => ({ value: c, label: c }))}
        />
        <Select
          label="With error"
          name="dev-city-error"
          options={[]}
          placeholder="Choose"
          error="Choose a city."
        />
        <Textarea
          label="About"
          name="dev-about"
          hint="Up to 1,000 characters."
          className="md:col-span-2"
        />
      </div>
      <Row>
        <Checkbox label="Remember me for 30 days" name="dev-remember" />
        <Checkbox label="Checked" name="dev-checked" defaultChecked />
        <Switch label="Show differences only" name="dev-switch" />
        <Switch label="On" name="dev-switch-on" defaultChecked />
      </Row>
    </Section>
  );
}

function ChoicesSection() {
  const [mode, setMode] = useState('self');
  const [chips, setChips] = useState({ suv: true, auto: false });
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(5);
  return (
    <Section title="Choices and navigation">
      <SegmentedControl
        label="Rental type"
        name="dev-mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'self', label: 'Self-drive' },
          { value: 'driver', label: 'With driver' },
        ]}
      />
      <Row>
        <FilterChip pressed={chips.suv} onClick={() => setChips((c) => ({ ...c, suv: !c.suv }))}>
          SUV
        </FilterChip>
        <FilterChip pressed={chips.auto} onClick={() => setChips((c) => ({ ...c, auto: !c.auto }))}>
          Automatic
        </FilterChip>
        <FilterChip expanded={false} count={2}>
          Features
        </FilterChip>
      </Row>
      <Tabs
        label="Bookings"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'upcoming', label: 'Upcoming', count: 2 },
          { id: 'active', label: 'Active', count: 1 },
          { id: 'past', label: 'Past' },
          { id: 'cancelled', label: 'Cancelled' },
        ]}
      >
        <p className="text-sm text-fg-muted">Panel for “{tab}”.</p>
      </Tabs>
      <Pagination page={page} pageCount={12} onChange={setPage} />
    </Section>
  );
}

function OverlaysSection() {
  const [modal, setModal] = useState(false);
  const [sheet, setSheet] = useState(false);
  const toast = useToast();
  return (
    <Section title="Overlays and feedback">
      <Row>
        <Button variant="secondary" onClick={() => setModal(true)}>
          Open modal
        </Button>
        <Button variant="secondary" onClick={() => setSheet(true)}>
          Open sheet
        </Button>
        <Button variant="ghost" onClick={() => toast.success('Booking confirmed.')}>
          Success toast
        </Button>
        <Button variant="ghost" onClick={() => toast.error('These dates overlap another booking.')}>
          Error toast
        </Button>
        <Button variant="ghost" onClick={() => toast.info('Request expires in 2 hours.')}>
          Info toast
        </Button>
      </Row>
      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="Decline request"
        description="Tell the customer why. They will see this message."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(false)}>
              Keep request
            </Button>
            <Button variant="danger" onClick={() => setModal(false)}>
              Decline
            </Button>
          </>
        }
      >
        <Textarea label="Reason" name="dev-reason" />
      </Modal>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filters">
        <Checkbox label="Instant book only" name="dev-instant" />
      </Sheet>
    </Section>
  );
}

function DisplaySection() {
  return (
    <Section title="Display">
      <Row>
        {BOOKING_STATUS_VALUES.map((status) => (
          <StatusBadge key={status} status={status} />
        ))}
      </Row>
      <Row>
        <DealerLine name="Prestige Rentals" area="Gulberg" city="Lahore" />
        <DealerLine name="Seaview Motors" area="Clifton" city="Karachi" />
      </Row>
      <div className="grid gap-6 md:grid-cols-3">
        <Skeleton className="aspect-[4/3]" />
        <div className="flex flex-col gap-3">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <EmptyState
          title="No saved cars"
          description="Tap the heart on a car to save it."
          action={<Button size="sm">Find a car</Button>}
        />
      </div>
    </Section>
  );
}

export function DevComponentsPage() {
  useDocumentTitle('Components');
  const { theme, setChoice } = useTheme();
  return (
    <div className="mx-auto flex w-full max-w-content flex-col gap-10 px-5 py-10 md:px-8">
      <PageHeader
        eyebrow="Development only"
        rule
        title="Components"
        description="Every design system component and state, for visual checks."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setChoice(theme === 'dark' ? 'light' : 'dark')}
          >
            Switch to {theme === 'dark' ? 'Ivory' : 'Nero'}
          </Button>
        }
      />
      <Section title="Type">
        <Logo to={null} />
        <p className="heading text-display-sm md:text-display">Display headline</p>
        <p className="heading text-h1-sm md:text-h1">Page title</p>
        <p className="heading text-h2-sm md:text-h2">Section title</p>
        <p className="heading text-base">Card title</p>
        <p className="font-wide text-3xl font-bold tabular text-accent-fg">Rs 13,300</p>
        <p className="max-w-prose">Body text in Manrope at 16 px with a comfortable line height.</p>
        <p className="text-meta text-fg-muted">Meta text, muted.</p>
        <p className="eyebrow">Label / eyebrow</p>
      </Section>
      <ButtonsSection />
      <FormsSection />
      <ChoicesSection />
      <OverlaysSection />
      <DisplaySection />
    </div>
  );
}
