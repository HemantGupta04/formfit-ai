import type { Mode } from '@/lib/types';

export interface SeoPage {
  slug: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  initialText: string;
  initialMode?: Mode;
  steps: string[];
  tips: { title: string; body: string }[];
  faqs: { q: string; a: string }[];
}

export const SEO_PAGES: SeoPage[] = [
  {
    slug: 'resize-photo-to-50kb',
    title: 'Resize Photo to 50KB Online — Free, Private, No Upload',
    description:
      'Reduce a passport photo to under 50KB (or any KB range) for exam, job and government forms. Runs in your browser — your photo never leaves your phone. English, हिन्दी, Hinglish.',
    h1: 'Resize a photo to 50KB for online forms',
    intro:
      'Application portals reject photos that are even a few KB over the limit, too small, the wrong shape or the wrong format. Paste the rule from the form — or a screenshot of the error — and FormFit AI reads it, shows you what it understood, and fits your photo to it on your own device.',
    initialText: 'Photo JPG, maximum 50 KB',
    initialMode: 'photo',
    steps: [
      'Paste the photo rule from the form (for example “20KB to 50KB, 200 x 230 pixels”) or choose a preset.',
      'Take a photo or pick one from your gallery. JPG, PNG, WEBP and iPhone HEIC all work.',
      'Check the values we read, confirm, and download. You will see a tick or a cross against every requirement.',
    ],
    tips: [
      {
        title: 'Minimum and maximum size',
        body: 'Many forms want a range such as 20–50 KB. A tool that only shrinks can leave you under the minimum. FormFit aims inside the whole range, and counts KB so it is safe whether the portal uses 1,000 or 1,024 bytes per KB.',
      },
      {
        title: 'Exact pixels, never stretched',
        body: 'If the form wants 200×230 pixels, your photo is cropped from the centre (or padded) to that shape. It is never squashed, so faces keep their proportions. You can also drag the crop box yourself.',
      },
      {
        title: 'Centimetres and inches',
        body: 'Forms that ask for 3.5 cm × 4.5 cm are converted to pixels using the DPI they state. If no DPI is given we assume 200 and tell you, and you can change it.',
      },
    ],
    faqs: [
      {
        q: 'How do I reduce a photo to 50KB without it looking bad?',
        a: 'FormFit searches for the highest JPEG quality that still fits under your limit. If the dimensions are not fixed it may also reduce the picture size slightly, which usually looks better than very heavy compression.',
      },
      {
        q: 'The form says 20KB to 50KB. Will you make sure it is not too small?',
        a: 'Yes. Both limits are used. If a very simple picture compresses below the minimum, quality is raised first, and as a last step harmless filler data is added to the file so it reaches the minimum. The picture itself is unchanged, and we tell you when we do it.',
      },
      {
        q: 'Is my photo uploaded anywhere?',
        a: 'No. Resizing and compression happen inside your browser. Only the requirement text you paste is sent to our AI to be understood. Your photo is never uploaded or stored.',
      },
      {
        q: 'Does it work with iPhone HEIC photos?',
        a: 'Yes. HEIC photos are converted on your device before resizing.',
      },
      {
        q: 'Can I type the rule in Hindi or Hinglish?',
        a: 'Yes. For example “photo 50kb se kam honi chahiye” or “फोटो 20 केबी से 50 केबी के बीच” are understood.',
      },
    ],
  },
  {
    slug: 'signature-resize-for-forms',
    title: 'Signature Resize for Online Forms — Auto-Crop, White Background',
    description:
      'Resize a photo of your signature for exam and job application forms. Auto-crops empty space, whitens the background, removes shadows and fits the required size and KB — on your device, no upload.',
    h1: 'Signature resize for online forms',
    intro:
      'Sign on plain white paper with a dark pen, take a photo, and FormFit AI turns it into a clean, correctly sized signature file: tightly cropped, pure white background, no shadows, and padded (never stretched) to the exact shape the form wants.',
    initialText: 'Signature JPG, 10 to 20 KB, 140 x 60 pixels',
    initialMode: 'signature',
    steps: [
      'Paste the signature rule from the form, or choose a preset such as “IBPS — Signature”.',
      'Photograph your signature on white paper in good light, or upload a scan.',
      'Confirm the values, process, and check the before/after card before you download.',
    ],
    tips: [
      {
        title: 'Clean background',
        body: 'Uneven lighting and shadows from your phone are measured and removed, and the paper becomes pure white. Specks and page-edge lines are dropped.',
      },
      {
        title: 'Right shape without distortion',
        body: 'A signature is wide and short. To match a size such as 140×60 pixels it is scaled to fit and padded with white — never stretched — so your signature keeps its natural look.',
      },
      {
        title: 'Tiny files and minimum size',
        body: 'A clean white signature compresses to just a few KB, which can fall below a 10 KB minimum. FormFit raises quality first and, if needed, adds harmless filler so the file meets the minimum, and it tells you when it does.',
      },
    ],
    faqs: [
      {
        q: 'Do I need a scanner?',
        a: 'No. A phone photo taken straight-on in daylight on plain white paper works well.',
      },
      {
        q: 'Will it change how my signature looks?',
        a: 'It keeps your strokes and ink colour. Only the paper, shadows and empty space around the signature are cleaned up.',
      },
      {
        q: 'What if the form asks for centimetres instead of pixels?',
        a: 'Sizes in cm, mm or inches are converted using the DPI in the instructions. If none is given we assume 200 DPI and show it to you so you can correct it.',
      },
      {
        q: 'Is my signature stored?',
        a: 'No. It is processed in your browser and never uploaded.',
      },
    ],
  },
  {
    slug: 'compress-pdf-to-100kb',
    title: 'Compress PDF to 100KB Online — Free, No Upload',
    description:
      'Reduce a PDF to 100KB or any target size for application forms, and merge photos of documents into one PDF with drag-to-reorder pages. Processed on your device.',
    h1: 'Compress a PDF to 100KB',
    intro:
      'Certificates, marksheets and ID proofs often have to be a single PDF under a strict limit. Set the limit, add your PDF — or several photos of your pages — and FormFit AI builds a file that fits, entirely in your browser.',
    initialText: 'PDF, maximum 100 KB',
    initialMode: 'pdf-compress',
    steps: [
      'Enter the limit (for example “PDF up to 100 KB”) or paste the form’s instruction.',
      'Add your PDF, or switch to “Images → one PDF” and add photos of each page. Drag them into the right order.',
      'Confirm, process, and download. The check card shows the final size and page count.',
    ],
    tips: [
      {
        title: 'Smart, in two stages',
        body: 'First we try to shrink the PDF without touching how it looks. If it is still too big, every page is re-rendered as an image at the highest resolution and quality that fits the limit.',
      },
      {
        title: 'Merge photos into one PDF',
        body: 'Take a picture of each page, add them in order (drag the handles to reorder), choose A4 pages or pages that fit each picture, and set the target size.',
      },
      {
        title: 'Honest trade-offs',
        body: 'Re-rendered PDFs are made of images, so text can no longer be selected. We tell you when that happens. Password-protected PDFs must be unlocked first.',
      },
    ],
    faqs: [
      {
        q: 'How do I compress a PDF to under 100KB?',
        a: 'Add your PDF and set 100 KB as the maximum. FormFit searches for the best page resolution and JPEG quality that fits.',
      },
      {
        q: 'Is there a file size limit?',
        a: 'You can add files up to 25 MB. Very long documents (over 60 pages) are not supported in the browser.',
      },
      {
        q: 'Is my document uploaded?',
        a: 'No. Compression happens on your device. Nothing is uploaded or stored.',
      },
      {
        q: 'Can I combine several pictures into one PDF?',
        a: 'Yes. Choose “Images → one PDF”, add your pictures and drag to reorder the pages.',
      },
    ],
  },
];

export const getSeoPage = (slug: string) => SEO_PAGES.find((p) => p.slug === slug);
