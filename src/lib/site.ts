export const SITE_NAME = 'FormFit AI';
export const SITE_TAGLINE = 'Resize photos, signatures and PDFs to fit any online form';
export const PRIVACY_LINE = 'Your files are processed on your device. Only the requirement text is sent to our AI.';
export const INDEPENDENCE_LINE = 'Not affiliated with any government body.';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
).replace(/\/$/, '');
