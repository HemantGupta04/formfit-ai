import Link from 'next/link';
import { PRESET_DISCLAIMER } from '@/config/presets';
import { INDEPENDENCE_LINE, PRIVACY_LINE, SITE_NAME } from '@/lib/site';
import { SEO_PAGES } from '@/content/seo';
import { Icon } from './Icon';

export function PrivacyBar() {
  return (
    <div className="bg-success-soft text-success">
      <p className="mx-auto flex max-w-3xl items-start gap-2 px-4 py-2.5 text-sm font-medium leading-snug">
        <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
        <span>{PRIVACY_LINE}</span>
      </p>
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5" aria-label={`${SITE_NAME} home`}>
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight">{SITE_NAME}</span>
        </Link>
        <span className="chip bg-accent text-accent-foreground">Free · No login</span>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border bg-card">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 text-sm text-muted-foreground">
        <nav aria-label="Guides" className="flex flex-wrap gap-x-5 gap-y-2">
          {SEO_PAGES.map((p) => (
            <Link key={p.slug} href={`/${p.slug}`} className="inline-flex min-h-11 items-center font-medium text-accent-foreground underline-offset-2 hover:underline">
              {p.h1}
            </Link>
          ))}
          <Link href="/privacy" className="inline-flex min-h-11 items-center font-medium text-accent-foreground underline-offset-2 hover:underline">
            Privacy
          </Link>
        </nav>
        <p>
          <strong className="text-foreground">{SITE_NAME} is an independent tool. {INDEPENDENCE_LINE}</strong> It does not use any government logo or emblem.
        </p>
        <p>{PRESET_DISCLAIMER} Preset values are shown as a starting point only; the instructions on your form always win.</p>
        <p>No sign-up, no ads, no tracking of file contents. Files never leave your device.</p>
      </div>
    </footer>
  );
}
