import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — ${SITE_TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description:
    'Free AI tool to resize and compress photos, signatures and PDFs to the exact KB and pixel size an online form asks for. Files are processed on your device. English, हिन्दी, Hinglish.',
  applicationName: SITE_NAME,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: 'Paste the form’s rule, add your file, download a version that fits. Private: files never leave your device.',
    url: '/',
  },
  twitter: { card: 'summary', title: SITE_NAME, description: SITE_TAGLINE },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1d4ed8',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
