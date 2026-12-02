import type { Metadata } from 'next';
import { PrivacyBar, SiteFooter, SiteHeader } from '@/components/Chrome';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What FormFit AI does and does not do with your files and text.',
  alternates: { canonical: '/privacy' },
};

export default function Privacy() {
  return (
    <>
      <PrivacyBar />
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-8 leading-relaxed">
        <h1 className="text-3xl font-extrabold tracking-tight">Privacy</h1>
        <div className="mt-6 space-y-5 text-muted-foreground">
          <section>
            <h2 className="text-lg font-bold text-foreground">Your files</h2>
            <p className="mt-1">Photos, signatures, screenshots and PDFs are processed entirely inside your browser. They are never uploaded to our servers or to any AI service, and nothing is stored. Closing the tab removes them from memory.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">The requirement text</h2>
            <p className="mt-1">When you paste a requirement (or after we read your screenshot on your device), only that text is sent to our server and on to an AI model so it can be turned into structured values. We do not log or keep the text. If the AI is unavailable, a built-in parser reads it on your device instead.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">Screenshot reading (OCR)</h2>
            <p className="mt-1">Reading text from a screenshot happens on your device. The first time, your browser downloads language data (English and Hindi) from a public CDN; the screenshot itself is not sent anywhere.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">Accounts and tracking</h2>
            <p className="mt-1">There is no sign-up and no login. We do not use advertising trackers and we do not collect the contents of your files. Our host may keep standard server logs (such as IP address) for security and rate limiting.</p>
          </section>
          <section>
            <h2 className="text-lg font-bold text-foreground">Independence</h2>
            <p className="mt-1">FormFit AI is an independent tool. Not affiliated with any government body. Preset values are only a starting point — always follow the official notification for your form.</p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
