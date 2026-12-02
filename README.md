# FormFit AI

Resize and compress **photos, signatures and PDFs** for online application forms (exams, jobs, government schemes).
Next.js (App Router) + TypeScript + Tailwind. Deploys to Vercel with no database and no login.

> Independent tool. **Not affiliated with any government body.** No government logos or emblems are used.

## How it works

1. **Requirement** — paste the rule, upload/paste a screenshot of the error (OCR in the browser, English + Hindi), or pick a preset.
2. **File** — JPG, PNG, WEBP, HEIC or PDF (max 25 MB). Camera and gallery buttons on phones.
3. **Check & download** — the parsed requirement is shown with every field editable. Nothing is processed until you confirm. Then you get a before/after card with a ✓ / ✗ for each requirement.

### Privacy architecture

| Data | Where it goes |
| --- | --- |
| Your photo / signature / PDF | Never leaves the browser (canvas, pdf.js, pdf-lib run client-side) |
| Screenshot of the error | Read in the browser with Tesseract.js; never uploaded |
| Requirement **text** | `POST /api/parse` → LLM (key is server-side only). Not logged or stored. Falls back to a regex parser if the AI fails |

OCR language data (English + Hindi) is downloaded once from a public CDN by Tesseract.js and cached by the browser. To self-host it, pass `langPath`/`workerPath`/`corePath` to `createWorker` in `src/lib/ocr.ts`.

## Features by requirement

- **Parsed result first** — `src/lib/parser/*`, `src/components/RequirementEditor.tsx`. Uncertain fields (AI vs regex disagreement, numbers not present in the text, contradictions, low confidence) are highlighted and the user must tick “I have checked these values”.
- **Ranges & units** — min/max KB, KB/MB (1 MB = 1024 KB), cm/mm/inch → px using the stated DPI (default **200, shown as assumed**). English, Hindi and Hinglish (`photo 50kb se kam honi chahiye`).
- **Signature mode** — shadow removal (local paper-brightness division), Otsu threshold, speck/edge-line removal, tight auto-crop, pure-white background, padded (never stretched) to the required aspect ratio. `src/lib/image/signature.ts`.
- **PDF mode** — lossless re-save with pdf-lib first; if still too big, pages are re-rendered with pdf.js and JPEG-encoded at the best DPI/quality that fits. Merge many images into one PDF with touch-friendly drag-to-reorder.
- **Size targeting** — binary search on JPEG/WebP quality, then scale; PNG is sized by colour reduction. If the file is **below the minimum**, quality is raised, then the image is enlarged (when dimensions are free), and as a last resort harmless filler is added (JPEG COM segments / PNG `tEXt` / an unreferenced PDF stream) and the user is told. The byte window is safe under both 1 KB = 1000 B and 1024 B.
- **Presets** — one editable file: `src/config/presets.ts`. “Specs change every year. Verify against the official notification.” is shown next to every preset. Values were last reviewed 2026-12; where guides disagreed the stricter range is used.

## Local development

```bash
npm install          # also copies the pdf.js worker to /public
cp .env.example .env.local   # optional — add an API key to enable the AI parser
npm run dev          # http://localhost:3000
npm test             # unit + integration tests
npm run typecheck
npm run build && npm start
```

Without an API key the app still works: `/api/parse` returns the built-in regex parser's result.

### Environment variables

| Name | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` (+ optional `ANTHROPIC_MODEL`, default `claude-haiku-5-5`) | AI parser via Anthropic |
| `OPENAI_API_KEY` (+ `OPENAI_MODEL`, `OPENAI_BASE_URL`) | Alternative: OpenAI or any OpenAI-compatible API (used only if no Anthropic key) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limiting across serverless instances (recommended) |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | Default 20 requests / 600 s per IP |
| `NEXT_PUBLIC_SITE_URL` | Only if you use a custom domain (canonical URLs, sitemap) |

Never prefix an API key with `NEXT_PUBLIC_`.

## Deploy to Vercel (step by step)

1. **Push to GitHub**
   ```bash
   cd formfit-ai
   git init && git add . && git commit -m "FormFit AI"
   # create an empty repo on github.com, then:
   git remote add origin https://github.com/<you>/formfit-ai.git
   git branch -M main && git push -u origin main
   ```
2. **Import** — vercel.com → *Add New… → Project* → pick the repo. Framework is auto-detected as Next.js; leave build/install commands as default (`npm install` runs the postinstall that copies the pdf.js worker).
3. **Environment variables** (Project → Settings → Environment Variables, for *Production* and *Preview*):
   - `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY`)
   - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (create a free database at upstash.com → *Redis* → *REST API*). Without these, rate limiting is per-instance only.
4. **Deploy.** Open the preview URL and test: paste `photo 50kb se kam honi chahiye`, add an image, confirm, download.
5. **Custom domain (optional)** — Project → Settings → Domains → add it, then set `NEXT_PUBLIC_SITE_URL=https://your-domain` and redeploy so canonical URLs and the sitemap use it.
6. **Set a spending cap** at your AI provider (the endpoint is rate-limited and same-origin only, but a cap is the real safety net).
7. **SEO** — in Google Search Console add the domain and submit `https://your-domain/sitemap.xml`. Landing pages: `/resize-photo-to-50kb`, `/signature-resize-for-forms`, `/compress-pdf-to-100kb`.
8. **Check Lighthouse** (Chrome DevTools → Lighthouse → Mobile) on the deployed URL. The app ships ~134 kB first-load JS, system fonts, and loads pdf.js, pdf-lib, Tesseract and HEIC support only when needed.

### Optional hardening

- Add a Content-Security-Policy in `next.config.mjs` (`connect-src 'self' https://cdn.jsdelivr.net https://tessdata.projectnaptha.com`, `worker-src blob:`, `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:`) after testing OCR with it.
- Self-host the Tesseract language files (see above) so the only network call a user's browser makes is `/api/parse`.
- Choose a function region near your users (Project → Settings → Functions).

## Project layout

```
src/app/                 pages, /api/parse, sitemap, robots, SEO landing pages
src/components/          FormFitApp (3-step flow), RequirementInput, RequirementEditor,
                         FileStep, CropTool, PageReorderList, ResultCard
src/config/presets.ts    exam presets (edit here)
src/lib/parser/          normalise, regex parser (EN/HI/Hinglish), LLM prompt+sanitiser, uncertainty
src/lib/image/           canvas helpers, size targeting, signature cleaning, JPEG/PNG metadata
src/lib/pdf/             compress (pdf.js + pdf-lib), merge, raster search
src/lib/units.ts         KB/MB, cm/mm/inch → px, byte window
tests/                   vitest unit tests + integration tests (real canvas via @napi-rs/canvas)
```

## Known limits

- WEBP output needs a browser that can encode WEBP (not Safari); the app falls back to JPG and says so.
- DPI can only be stored in JPG/PNG. Most portals only check pixels and size.
- Re-rendered PDFs lose selectable text. PDFs over 60 pages and password-protected PDFs are not supported.
- A photo's background cannot be changed; only signatures are whitened.
- In-memory rate limiting is per serverless instance; use Upstash for a global limit.
