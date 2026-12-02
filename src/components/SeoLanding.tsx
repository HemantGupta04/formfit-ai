import Link from 'next/link';
import { SEO_PAGES, type SeoPage } from '@/content/seo';
import { SITE_NAME, SITE_URL } from '@/lib/site';
import FormFitApp from './FormFitApp';
import { PrivacyBar, SiteFooter, SiteHeader } from './Chrome';

export function SeoLanding({ page }: { page: SeoPage }) {
  const url = `${SITE_URL}/${page.slug}`;
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: SITE_NAME,
      url,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any (web browser)',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      description: page.description,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];

  return (
    <>
      <PrivacyBar />
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pt-6">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{page.h1}</h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">{page.intro}</p>

        <div className="mt-6">
          <FormFitApp initialText={page.initialText} initialMode={page.initialMode} />
        </div>

        <section className="mt-12" aria-labelledby="how">
          <h2 id="how" className="text-xl font-bold">How it works</h2>
          <ol className="mt-4 space-y-3">
            {page.steps.map((s, i) => (
              <li key={i} className="card flex gap-3 p-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <span className="leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10" aria-labelledby="tips">
          <h2 id="tips" className="text-xl font-bold">Why forms reject files — and how we handle it</h2>
          <div className="mt-4 grid gap-3">
            {page.tips.map((t) => (
              <div key={t.title} className="card p-4">
                <h3 className="font-semibold">{t.title}</h3>
                <p className="mt-1 leading-relaxed text-muted-foreground">{t.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="faq">
          <h2 id="faq" className="text-xl font-bold">Frequently asked questions</h2>
          <div className="mt-4 space-y-2">
            {page.faqs.map((f) => (
              <details key={f.q} className="card group p-4">
                <summary className="flex min-h-8 cursor-pointer items-center justify-between gap-3 font-semibold">{f.q}</summary>
                <p className="mt-2 leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="more">
          <h2 id="more" className="text-xl font-bold">More guides</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {SEO_PAGES.filter((p) => p.slug !== page.slug).map((p) => (
              <li key={p.slug}>
                <Link href={`/${p.slug}`} className="btn-secondary !min-h-11 text-sm">{p.h1}</Link>
              </li>
            ))}
            <li>
              <Link href="/" className="btn-secondary !min-h-11 text-sm">All tools</Link>
            </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
