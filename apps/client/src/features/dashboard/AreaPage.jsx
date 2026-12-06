import { Inbox } from 'lucide-react';

import { EmptyState, PageHeader } from '../../components/ui/index.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';

/**
 * A dashboard area whose content arrives in a later phase: real heading and an
 * honest empty state, so navigation and layout can be checked now.
 * @param {{ title: string, eyebrow: string, emptyTitle: string, emptyText: string,
 *   icon?: import('react').ComponentType<any>, testId: string }} props
 */
export function AreaPage({ title, eyebrow, emptyTitle, emptyText, icon = Inbox, testId }) {
  useDocumentTitle(title);
  return (
    <div className="flex flex-col gap-8 px-5 py-8 md:px-8 md:py-10" data-testid={testId}>
      <PageHeader eyebrow={eyebrow} title={title} />
      <EmptyState icon={icon} title={emptyTitle} description={emptyText} />
    </div>
  );
}
