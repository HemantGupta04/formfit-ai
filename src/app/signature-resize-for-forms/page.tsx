import type { Metadata } from 'next';
import { SeoLanding } from '@/components/SeoLanding';
import { getSeoPage } from '@/content/seo';

const page = getSeoPage('signature-resize-for-forms')!;

export const metadata: Metadata = {
  title: { absolute: page.title },
  description: page.description,
  alternates: { canonical: `/${page.slug}` },
  openGraph: { title: page.title, description: page.description, url: `/${page.slug}`, type: 'website' },
};

export default function Page() {
  return <SeoLanding page={page} />;
}
