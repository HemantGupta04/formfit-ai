'use client';

import { useEffect, useMemo, useState } from 'react';
import { isHeic } from '@/lib/image/load';
import type { FileInfo, ProcessResult } from '@/lib/process';
import { formatBytes } from '@/lib/units';
import { Icon } from './Icon';

interface Props {
  result: ProcessResult;
  originalFiles: File[];
  onAdjust: () => void;
  onRestart: () => void;
}

function useObjectUrl(blob: Blob | File | null, enabled = true) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob || !enabled) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob, enabled]);
  return url;
}

function Side({ title, info, url, tone }: { title: string; info: FileInfo; url: string | null; tone: 'before' | 'after' }) {
  const isPdfLike = info.format === 'PDF' || info.format === 'Images';
  return (
    <div className={`rounded-xl border p-3 ${tone === 'after' ? 'border-primary/40 bg-accent' : 'border-border bg-muted/50'}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="mt-2 flex h-28 items-center justify-center overflow-hidden rounded-lg bg-card">
        {url && !isPdfLike ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`${title} preview`} className="max-h-full max-w-full object-contain" />
        ) : (
          <Icon name="file" className="size-10 text-muted-foreground" />
        )}
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Size</dt>
          <dd className="font-semibold tabular-nums">{formatBytes(info.bytes)}</dd>
        </div>
        {info.width && info.height ? (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Dimensions</dt>
            <dd className="font-semibold tabular-nums">
              {info.width}×{info.height} px
            </dd>
          </div>
        ) : null}
        {info.pages ? (
          <div className="flex justify-between gap-2">
            <dt className="text-muted-foreground">Pages</dt>
            <dd className="font-semibold tabular-nums">{info.pages}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Format</dt>
          <dd className="font-semibold">{info.format}</dd>
        </div>
      </dl>
    </div>
  );
}

export function ResultCard({ result, originalFiles, onAdjust, onRestart }: Props) {
  const first = originalFiles[0];
  const canPreviewOriginal = !!first && first.type.startsWith('image/') && !isHeic(first);
  const originalUrl = useObjectUrl(first ?? null, canPreviewOriginal);
  const finalUrl = useObjectUrl(result.blob, result.final.format !== 'PDF');
  const saved = useMemo(() => {
    const pct = Math.round((1 - result.final.bytes / Math.max(1, result.original.bytes)) * 100);
    return pct;
  }, [result]);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    try {
      const f = new File([result.blob], result.filename, { type: result.blob.type });
      setCanShare(typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [f] }));
    } catch {
      setCanShare(false);
    }
  }, [result]);

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(result.blob);
    a.download = result.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const share = async () => {
    try {
      await navigator.share({ files: [new File([result.blob], result.filename, { type: result.blob.type })] });
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div aria-live="polite">
      <div className={`flex items-start gap-3 rounded-xl p-4 ${result.allMet ? 'bg-success-soft text-success' : 'bg-destructive-soft text-destructive'}`}>
        <Icon name={result.allMet ? 'check' : 'alert'} className="mt-0.5 size-6 shrink-0" strokeWidth={2.5} />
        <div>
          <p className="text-lg font-bold">{result.allMet ? 'All requirements met' : 'Some requirements were not met'}</p>
          <p className="text-sm opacity-90">
            {result.allMet ? 'Your file is ready to upload.' : 'Read the red items below before you upload this file.'}
          </p>
        </div>
      </div>

      <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Before and after</h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Side title="Original" info={result.original} url={originalUrl} tone="before" />
        <Side title="Final" info={result.final} url={finalUrl} tone="after" />
      </div>
      {saved > 0 && <p className="mt-2 text-center text-sm text-muted-foreground">{saved}% smaller than the original</p>}

      <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Requirement check</h3>
      <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
        {result.checks.map((c) => (
          <li key={c.id} className="flex items-start gap-3 p-3">
            <span
              className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-primary-foreground ${
                c.status === 'pass' ? 'bg-success' : c.status === 'fail' ? 'bg-destructive' : 'bg-muted-foreground'
              }`}
              role="img"
              aria-label={c.status === 'pass' ? 'Met' : c.status === 'fail' ? 'Not met' : 'For your information'}
            >
              <Icon name={c.status === 'pass' ? 'check' : c.status === 'fail' ? 'x' : 'info'} className="size-4" strokeWidth={3} />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{c.label}</p>
              <p className="text-muted-foreground">
                Required: <span className="text-foreground">{c.expected}</span> · You get: <span className="font-semibold text-foreground">{c.actual}</span>
              </p>
              {c.why && <p className={`mt-1 ${c.status === 'fail' ? 'text-destructive' : 'text-muted-foreground'}`}>{c.why}</p>}
            </div>
          </li>
        ))}
      </ul>

      {result.notes.length > 0 && (
        <details className="mt-4 rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer font-semibold">What we did</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {result.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-5 flex flex-col gap-3">
        <button type="button" className="btn-primary w-full" onClick={download}>
          <Icon name="download" /> {result.allMet ? 'Download' : 'Download anyway'} · {formatBytes(result.final.bytes)}
        </button>
        {canShare && (
          <button type="button" className="btn-secondary w-full" onClick={share}>
            <Icon name="share" /> Share or save to Files / Gallery
          </button>
        )}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className="btn-secondary" onClick={onAdjust}>
            <Icon name="refresh" /> Adjust &amp; retry
          </button>
          <button type="button" className="btn-secondary" onClick={onRestart}>
            Start over
          </button>
        </div>
        <p className="text-center text-xs text-muted-foreground">Saved as {result.filename}. Nothing was uploaded.</p>
      </div>
    </div>
  );
}
