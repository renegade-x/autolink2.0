import { Logo } from '../ui/index.js';

/** Site footer. The year is the visitor's current year; nothing else here depends on time. */
export function Footer() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto flex w-full max-w-content flex-col gap-4 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-8">
        <Logo />
        <p className="text-meta text-fg-muted">
          Car rental from trusted dealerships across Pakistan. © {new Date().getFullYear()} AutoLink
        </p>
      </div>
    </footer>
  );
}
