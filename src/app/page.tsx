import Link from 'next/link';
import FormFitApp from '@/components/FormFitApp';
import { PrivacyBar, SiteFooter, SiteHeader } from '@/components/Chrome';
import { Icon } from '@/components/Icon';
import { SEO_PAGES } from '@/content/seo';
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';

const FEATURES = [
  { icon: 'lock', title: 'Private by design', body: 'Resizing and compression run inside your browser. Your file is never uploaded or stored.' },
  { icon: 'text', title: 'Understands the rule', body: 'Paste the instruction or a screenshot of the error, in English, हिन्दी or Hinglish. You confirm what we read before anything happens.' },
  { icon: 'check', title: 'Proves it fits', body: 'A before/after card shows a tick or a cross against every requirement, with a plain explanation if one cannot be met.' },
] as const;

export default function Home() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: SITE_URL,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any (web browser)',
    description: SITE_TAGLINE,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  };
  return (
    <>
      <PrivacyBar />
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pt-6">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">Make your photo, signature or PDF fit any online form</h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
          For exam, job and government application forms. Tell us the rule, add your file, get a version that fits — free, no login.
        </p>

        <div className="mt-6">
          <FormFitApp />
        </div>

        <section className="mt-12 grid gap-3 sm:grid-cols-3" aria-label="Why FormFit AI">
          {FEATURES.map((f) => (
            <div key={f.title} className="card p-4">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Icon name={f.icon} />
              </span>
              <h2 className="mt-3 font-bold">{f.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>

        <section className="mt-10" aria-labelledby="guides">
          <h2 id="guides" className="text-xl font-bold">Popular guides</h2>
          <ul className="mt-3 grid gap-2">
            {SEO_PAGES.map((p) => (
              <li key={p.slug}>
                <Link href={`/${p.slug}`} className="card flex min-h-14 items-center justify-between gap-3 p-4 font-semibold hover:bg-muted">
                  {p.h1}
                  <Icon name="arrow" className="size-5 shrink-0 text-accent-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
