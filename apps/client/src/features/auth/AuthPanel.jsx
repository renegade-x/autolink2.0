import { Logo } from '../../components/ui/index.js';

/** Centred 440 px panel on the page background, logo above (DESIGN_SYSTEM 8.9). */
export function AuthPanel({ title, description, children, footer }) {
  return (
    <div className="flex flex-1 items-start justify-center px-5 py-12 md:items-center md:py-16">
      <div className="flex w-full max-w-auth flex-col gap-6">
        <Logo className="self-center" />
        <section className="flex flex-col gap-6 rounded-md border border-hairline bg-surface-1 p-6 md:p-8">
          <header className="flex flex-col gap-2">
            <h1 className="heading text-h2-sm">{title}</h1>
            {description && <p className="text-sm text-fg-muted">{description}</p>}
          </header>
          {children}
        </section>
        {footer && <p className="text-center text-sm text-fg-muted">{footer}</p>}
      </div>
    </div>
  );
}
