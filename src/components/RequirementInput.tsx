'use client';

import { useEffect, useRef, useState } from 'react';
import { PRESETS, PRESET_DISCLAIMER, getPreset, presetLabel } from '@/config/presets';
import { errorMessage } from '@/lib/errors';
import { ocrScreenshot } from '@/lib/ocr';
import { summarize } from '@/lib/summary';
import { EMPTY_REQUIREMENT } from '@/lib/types';
import { Icon } from './Icon';

export type InputTab = 'text' | 'screenshot' | 'preset';

interface Props {
  tab: InputTab;
  onTab: (t: InputTab) => void;
  text: string;
  onText: (t: string) => void;
  presetId: string;
  onPreset: (id: string) => void;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
  /** Lets the parent trigger OCR from a pasted image. */
  registerScreenshotHandler: (fn: (f: File) => void) => void;
}

const EXAMPLES = [
  'Photo size should be between 20KB and 50KB, dimensions 200 x 230 pixels, JPG',
  'photo 50kb se kam honi chahiye',
  'हस्ताक्षर 10 से 20 केबी, 140×60 पिक्सेल',
];

const TABS: { id: InputTab; label: string; icon: 'text' | 'camera' | 'list' }[] = [
  { id: 'text', label: 'Paste text', icon: 'text' },
  { id: 'screenshot', label: 'Screenshot', icon: 'camera' },
  { id: 'preset', label: 'Presets', icon: 'list' },
];

export function RequirementInput(p: Props) {
  const [ocr, setOcr] = useState<{ pct: number; status: string } | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);

  const runOcr = async (file: File) => {
    setOcrError(null);
    setOcr({ pct: 0, status: 'Starting…' });
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(file);
    setShot(urlRef.current);
    p.onTab('screenshot');
    try {
      const text = await ocrScreenshot(file, (pct, status) => setOcr({ pct, status }));
      if (!text) setOcrError('No text was found in the screenshot. Try a sharper, closer picture, or type the requirement.');
      p.onText(text);
    } catch (e) {
      setOcrError(errorMessage(e));
    } finally {
      setOcr(null);
    }
  };

  useEffect(() => {
    p.registerScreenshotHandler(runOcr);
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const preset = getPreset(p.presetId);
  const canSubmit = !p.busy && !ocr && (p.tab === 'preset' ? !!preset : p.text.trim().length > 2);

  return (
    <div>
      <div role="tablist" aria-label="How do you want to give the requirement?" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={p.tab === t.id}
            type="button"
            onClick={() => p.onTab(t.id)}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-semibold sm:flex-row sm:gap-2 sm:text-sm ${
              p.tab === t.id ? 'bg-card text-accent-foreground shadow-sm' : 'text-muted-foreground'
            }`}
          >
            <Icon name={t.icon} className="size-4" />
            {t.label}
          </button>
        ))}
      </div>

      {p.tab === 'text' && (
        <div className="mt-4">
          <label className="label" htmlFor="req-text">
            Paste the upload instruction or error message
          </label>
          <textarea
            id="req-text"
            className="input min-h-32 py-3"
            placeholder="e.g. Photo must be JPG, between 20KB and 50KB, 200 x 230 pixels"
            value={p.text}
            onChange={(e) => p.onText(e.target.value)}
            maxLength={2000}
            lang="en"
          />
          <p className="mt-2 text-xs text-muted-foreground">English, हिन्दी and Hinglish all work. Try an example:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="chip max-w-full truncate !rounded-lg bg-accent px-3 py-2 text-left text-sm font-medium text-accent-foreground" onClick={() => p.onText(ex)}>
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}

      {p.tab === 'screenshot' && (
        <div className="mt-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void runOcr(f);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn-secondary w-full border-dashed" onClick={() => fileRef.current?.click()} disabled={!!ocr}>
            <Icon name="image" /> {shot ? 'Choose a different screenshot' : 'Upload a screenshot of the requirement'}
          </button>
          <p className="mt-2 text-center text-xs text-muted-foreground">You can also paste a screenshot (Ctrl/Cmd + V). It is read on your device — it is not uploaded.</p>
          {shot && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shot} alt="Your screenshot" className="mx-auto mt-3 max-h-48 rounded-lg border border-border object-contain" />
          )}
          {ocr && (
            <div className="mt-3" role="status">
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(5, ocr.pct)}%` }} />
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{ocr.status} {ocr.pct ? `${ocr.pct}%` : ''}</p>
            </div>
          )}
          {ocrError && <p className="mt-3 text-sm text-destructive">{ocrError}</p>}
          {(shot || p.text) && !ocr && (
            <div className="mt-3">
              <label className="label" htmlFor="ocr-text">
                Text we read — fix any mistakes
              </label>
              <textarea id="ocr-text" className="input min-h-32 py-3" value={p.text} onChange={(e) => p.onText(e.target.value)} />
            </div>
          )}
        </div>
      )}

      {p.tab === 'preset' && (
        <div className="mt-4">
          <label className="label" htmlFor="preset">
            Choose a form
          </label>
          <select id="preset" className="input" value={p.presetId} onChange={(e) => p.onPreset(e.target.value)}>
            <option value="">Select exam / form…</option>
            {PRESETS.map((x) => (
              <option key={x.id} value={x.id}>
                {presetLabel(x)}
              </option>
            ))}
          </select>
          {preset ? (
            <div className="mt-3 rounded-xl border border-border bg-muted/50 p-4">
              <p className="font-semibold">{presetLabel(preset)}</p>
              <p className="mt-1 text-foreground">{summarize({ ...EMPTY_REQUIREMENT, ...preset.spec })}</p>
              {preset.note && <p className="mt-2 text-sm text-muted-foreground">{preset.note}</p>}
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-sm font-medium text-warning">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0" /> {PRESET_DISCLAIMER}
              </p>
            </div>
          ) : (
            <p className="mt-3 flex items-start gap-2 text-sm text-warning">
              <Icon name="alert" className="mt-0.5 size-4 shrink-0" /> {PRESET_DISCLAIMER}
            </p>
          )}
        </div>
      )}

      {p.error && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {p.error}
        </p>
      )}
      <button type="button" className="btn-primary mt-5 w-full" disabled={!canSubmit} onClick={p.onSubmit}>
        {p.busy ? 'Reading the requirement…' : 'Continue'} {!p.busy && <Icon name="arrow" />}
      </button>
      {p.tab !== 'preset' && (
        <p className="mt-2 text-center text-xs text-muted-foreground">Only this text is sent to our AI — never your file.</p>
      )}
    </div>
  );
}
