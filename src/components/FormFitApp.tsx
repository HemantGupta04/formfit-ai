'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PRESET_DISCLAIMER, getPreset, presetLabel } from '@/config/presets';
import { errorMessage } from '@/lib/errors';
import { isImage } from '@/lib/image/load';
import { modeForKind, MODE_INFO } from '@/lib/mode';
import { parseRequirement } from '@/lib/parseClient';
import type { PageSize } from '@/lib/pdf/merge';
import { runProcess, type ProcessResult } from '@/lib/process';
import { summarize } from '@/lib/summary';
import { EMPTY_REQUIREMENT, LOW_CONFIDENCE, type CropRect, type FieldKey, type Kind, type Mode, type ParseResponse, type Requirement } from '@/lib/types';
import { formatBytes, resolveDimensions } from '@/lib/units';
import { CropTool } from './CropTool';
import { FileStep } from './FileStep';
import { Icon } from './Icon';
import { RequirementEditor } from './RequirementEditor';
import { RequirementInput, type InputTab } from './RequirementInput';
import { ResultCard } from './ResultCard';

type Step = 1 | 2 | 3;

interface Props {
  /** Pre-fill the requirement box (used by the SEO landing pages). */
  initialText?: string;
  initialMode?: Mode;
}

function StepShell(props: { n: Step; title: string; state: 'active' | 'done' | 'todo'; summary?: ReactNode; onEdit?: () => void; children: ReactNode }) {
  const { n, title, state } = props;
  return (
    <section
      id={`step-${n}`}
      aria-labelledby={`step-${n}-title`}
      className={`card scroll-mt-4 overflow-hidden ${state === 'todo' ? 'opacity-60' : ''}`}
    >
      <header className="flex min-h-16 items-center gap-3 p-4">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            state === 'done' ? 'bg-success text-primary-foreground' : state === 'active' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
          }`}
        >
          {state === 'done' ? <Icon name="check" className="size-5" strokeWidth={3} /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`step-${n}-title`} className="text-base font-bold leading-tight sm:text-lg">
            {title}
          </h2>
          {state === 'done' && props.summary && <p className="truncate text-sm text-muted-foreground">{props.summary}</p>}
        </div>
        {state === 'done' && props.onEdit && (
          <button type="button" className="btn-ghost !min-h-11 !px-3 text-sm" onClick={props.onEdit}>
            Edit
          </button>
        )}
      </header>
      {state === 'active' && <div className="border-t border-border p-4">{props.children}</div>}
    </section>
  );
}

export default function FormFitApp({ initialText = '', initialMode }: Props) {
  const [step, setStep] = useState<Step>(1);
  const [tab, setTab] = useState<InputTab>('text');
  const [text, setText] = useState(initialText);
  const [presetId, setPresetId] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parse, setParse] = useState<ParseResponse | null>(null);
  const [req, setReq] = useState<Requirement>(EMPTY_REQUIREMENT);
  const [uncertain, setUncertain] = useState<FieldKey[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [kind, setKind] = useState<Kind>('photo');
  const [mode, setMode] = useState<Mode>(initialMode ?? 'photo');
  const [files, setFiles] = useState<File[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [fit, setFit] = useState<'crop' | 'pad'>('crop');
  const [cropOpen, setCropOpen] = useState(false);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const screenshotHandler = useRef<((f: File) => void) | null>(null);
  const container = useRef<HTMLDivElement>(null);

  // Pasted screenshots (Ctrl/Cmd+V) go straight to OCR while on step 1.
  useEffect(() => {
    if (step !== 1) return;
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      const f = item?.getAsFile();
      if (f && screenshotHandler.current) {
        e.preventDefault();
        screenshotHandler.current(f);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [step]);

  const goTo = useCallback((s: Step) => {
    setStep(s);
    requestAnimationFrame(() => document.getElementById(`step-${s}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }, []);

  // ---- Step 1 → 2: read the requirement -----------------------------------
  const submitRequirement = async () => {
    setStep1Error(null);
    setResult(null);
    if (tab === 'preset') {
      const p = getPreset(presetId);
      if (!p) return;
      const r: Requirement = { ...EMPTY_REQUIREMENT, ...p.spec, notes: p.note ?? '', confidence: 1 };
      setParse({ requirement: r, kind: p.kind, source: 'preset', uncertain: [] });
      setReq(r);
      setUncertain([]);
      setKind(p.kind);
      setMode(initialMode ?? modeForKind(p.kind, r));
      setReviewed(true);
      goTo(2);
      return;
    }
    setParsing(true);
    try {
      const res = await parseRequirement(text.trim());
      const r = res.requirement;
      if (r.minKB === null && r.maxKB === null && r.widthPx === null && r.heightPx === null && r.physicalWidth === null && r.physicalHeight === null && r.format === null) {
        setStep1Error('We could not find any size, dimension or format in that text. Add a few more words, or pick a preset.');
        return;
      }
      setParse(res);
      setReq(r);
      setUncertain(res.uncertain);
      setKind(res.kind);
      setMode(initialMode ?? modeForKind(res.kind, r));
      setReviewed(false);
      goTo(2);
    } finally {
      setParsing(false);
    }
  };

  const dims = resolveDimensions(req);
  const hasConstraint = !!(req.minKB || req.maxKB || dims.widthPx || dims.heightPx);
  const mustConfirm = !!parse && parse.source !== 'preset' && (parse.requirement.confidence < LOW_CONFIDENCE || parse.uncertain.length > 0);
  const canCrop = mode === 'photo' && fit === 'crop' && !!dims.widthPx && !!dims.heightPx && files[0] && isImage(files[0]);
  const ratio = dims.widthPx && dims.heightPx ? dims.widthPx / dims.heightPx : 1;

  useEffect(() => {
    setCrop(null);
  }, [files, ratio, fit]);

  const process = async () => {
    setError(null);
    setResult(null);
    setBusy('Starting…');
    try {
      const res = await runProcess({ mode, files, req, fit, crop: cropOpen ? crop : null, pageSize, onProgress: setBusy });
      setResult(res);
      requestAnimationFrame(() => container.current?.querySelector('#step-3')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const restart = () => {
    setStep(1);
    setFiles([]);
    setResult(null);
    setParse(null);
    setReq(EMPTY_REQUIREMENT);
    setUncertain([]);
    setError(null);
    setCropOpen(false);
    goTo(1);
  };

  const reqSummary = useMemo(() => summarize(req), [req]);
  const fileSummary = files.length === 0 ? '' : files.length === 1 ? `${files[0].name} · ${formatBytes(files[0].size)}` : `${files.length} pictures`;
  const confidenceLabel = !parse ? '' : parse.requirement.confidence >= 0.8 ? 'High' : parse.requirement.confidence >= LOW_CONFIDENCE ? 'Medium' : 'Low';

  return (
    <div ref={container} className="space-y-3">
      <StepShell n={1} title="1. What does the form ask for?" state={step === 1 ? 'active' : 'done'} summary={reqSummary} onEdit={() => goTo(1)}>
        <RequirementInput
          tab={tab}
          onTab={setTab}
          text={text}
          onText={setText}
          presetId={presetId}
          onPreset={setPresetId}
          busy={parsing}
          error={step1Error}
          onSubmit={submitRequirement}
          registerScreenshotHandler={(fn) => (screenshotHandler.current = fn)}
        />
      </StepShell>

      <StepShell n={2} title="2. Add your file" state={step === 2 ? 'active' : step > 2 ? 'done' : 'todo'} summary={fileSummary} onEdit={() => goTo(2)}>
        <FileStep
          mode={mode}
          onMode={(m) => {
            setMode(m);
            setResult(null);
          }}
          files={files}
          onFiles={(f) => {
            setFiles(f);
            setResult(null);
          }}
          pageSize={pageSize}
          onPageSize={setPageSize}
          onContinue={() => goTo(3)}
        />
      </StepShell>

      <StepShell n={3} title="3. Check, process & download" state={step === 3 ? 'active' : 'todo'}>
        {result ? (
          <ResultCard
            result={result}
            originalFiles={files}
            onAdjust={() => setResult(null)}
            onRestart={restart}
          />
        ) : (
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {parse && (
                <span className="chip bg-accent text-accent-foreground">
                  {parse.source === 'ai' ? 'Read by AI' : parse.source === 'preset' ? `Preset: ${presetLabel(getPreset(presetId)!)}` : 'Read by built-in parser'}
                </span>
              )}
              {parse && parse.source !== 'preset' && (
                <span className={`chip ${confidenceLabel === 'Low' ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}>Confidence: {confidenceLabel}</span>
              )}
              <span className="chip bg-muted text-muted-foreground">{MODE_INFO[mode].title}</span>
            </div>
            {parse?.warning && <p className="mt-2 text-sm text-warning">{parse.warning}</p>}
            {parse?.source === 'preset' && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft p-3 text-sm font-medium text-warning">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0" /> {PRESET_DISCLAIMER}
              </p>
            )}
            {mustConfirm && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft p-3 text-sm text-warning" role="alert">
                <Icon name="alert" className="mt-0.5 size-5 shrink-0" />
                <p>
                  <strong>Please check the highlighted fields.</strong> We are not fully sure we read them correctly. Compare with the form and fix anything that is wrong.
                </p>
              </div>
            )}

            <div className="mt-3">
              <RequirementEditor
                req={req}
                uncertain={uncertain}
                onChange={(next, touched) => {
                  setReq(next);
                  setUncertain((u) => u.filter((k) => k !== touched));
                }}
              />
            </div>

            {mode === 'photo' && dims.widthPx && dims.heightPx && (
              <fieldset className="mt-3 px-2">
                <legend className="label">When your photo has a different shape</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(['crop', 'pad'] as const).map((f) => (
                    <label key={f} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium ${fit === f ? 'border-primary bg-accent' : 'border-border'}`}>
                      <input type="radio" name="fit" className="accent-primary" checked={fit === f} onChange={() => setFit(f)} />
                      {f === 'crop' ? 'Crop to fit' : 'Pad with colour'}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Your picture is never stretched.</p>
              </fieldset>
            )}

            {canCrop && (
              <div className="mt-3 px-2">
                <button type="button" className="btn-secondary w-full" aria-expanded={cropOpen} onClick={() => setCropOpen((o) => !o)}>
                  <Icon name="crop" /> {cropOpen ? 'Use automatic crop instead' : 'Adjust the crop manually (optional)'}
                </button>
                {cropOpen && (
                  <div className="mt-3">
                    <CropTool key={`${files[0].name}-${files[0].size}-${ratio.toFixed(4)}`} file={files[0]} ratio={ratio} onChange={setCrop} />
                  </div>
                )}
              </div>
            )}

            {mode === 'signature' && (
              <p className="mt-3 flex items-start gap-2 px-2 text-sm text-muted-foreground">
                <Icon name="pen" className="mt-0.5 size-4 shrink-0" /> We will crop the empty space, remove shadows, make the background pure white and pad to the required shape — never stretching your signature.
              </p>
            )}

            {mustConfirm && (
              <label className="mt-4 flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
                <input type="checkbox" className="mt-0.5 size-5 accent-primary" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
                <span className="text-sm font-medium">I have checked these values against the form.</span>
              </label>
            )}

            {error && (
              <p className="mt-3 rounded-xl bg-destructive-soft p-3 text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            {!hasConstraint && <p className="mt-3 text-sm text-warning">Add at least a size limit or dimensions above.</p>}

            <button type="button" className="btn-primary mt-4 w-full" disabled={!!busy || !hasConstraint || (mustConfirm && !reviewed) || files.length === 0} onClick={process}>
              {busy ? busy : 'Confirm & process'}
            </button>
            {busy && (
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Processing">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
              </div>
            )}
            <p className="mt-2 text-center text-xs text-muted-foreground">Nothing happens until you confirm. Processing runs on this device.</p>
          </div>
        )}
      </StepShell>
    </div>
  );
}
