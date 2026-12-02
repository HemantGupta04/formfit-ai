'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { isHeic, isImage, isPdf } from '@/lib/image/load';
import { MAX_MERGE_IMAGES, type PageSize } from '@/lib/pdf/merge';
import { acceptFor, MODE_INFO, reconcileMode } from '@/lib/mode';
import { MAX_UPLOAD_BYTES, type Mode } from '@/lib/types';
import { formatBytes } from '@/lib/units';
import { Icon, type IconName } from './Icon';
import { PageReorderList, type PageItem } from './PageReorderList';

interface Props {
  mode: Mode;
  onMode: (m: Mode) => void;
  files: File[];
  onFiles: (f: File[]) => void;
  pageSize: PageSize;
  onPageSize: (p: PageSize) => void;
  onContinue: () => void;
}

const MODES: { id: Mode; icon: IconName }[] = [
  { id: 'photo', icon: 'image' },
  { id: 'signature', icon: 'pen' },
  { id: 'pdf-compress', icon: 'file' },
  { id: 'images-to-pdf', icon: 'list' },
];

const ids = new WeakMap<File, string>();
let counter = 0;
const idOf = (f: File) => {
  let id = ids.get(f);
  if (!id) ids.set(f, (id = `f${++counter}`));
  return id;
};

export function FileStep({ mode, onMode, files, onFiles, pageSize, onPageSize, onContinue }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const multi = mode === 'images-to-pdf';

  const items: PageItem[] = useMemo(() => files.map((f) => ({ id: idOf(f), file: f, url: null })), [files]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const made: Record<string, string> = {};
    for (const f of files) if (f.type.startsWith('image/') && !isHeic(f)) made[idOf(f)] = URL.createObjectURL(f);
    setUrls(made);
    return () => Object.values(made).forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  const withUrls = items.map((it) => ({ ...it, url: urls[it.id] ?? null }));

  const add = (picked: File[]) => {
    setError(null);
    setInfo(null);
    const ok: File[] = [];
    for (const f of picked) {
      if (f.size > MAX_UPLOAD_BYTES) {
        setError(`"${f.name}" is ${formatBytes(f.size)}. The maximum is 25 MB.`);
        continue;
      }
      if (!isImage(f) && !isPdf(f)) {
        setError(`"${f.name}" is not supported. Use JPG, PNG, WEBP, HEIC or PDF.`);
        continue;
      }
      ok.push(f);
    }
    if (!ok.length) return;
    let next: File[];
    if (ok.some(isPdf)) next = ok.filter(isPdf).slice(0, 1);
    else if (multi) next = [...files.filter((f) => !isPdf(f)), ...ok].slice(0, MAX_MERGE_IMAGES);
    else next = ok.slice(0, MAX_MERGE_IMAGES);
    const newMode = reconcileMode(mode, next);
    if (newMode !== mode) {
      onMode(newMode);
      setInfo(`Switched to “${MODE_INFO[newMode].title}” to match your file${next.length > 1 ? 's' : ''}.`);
    }
    onFiles(next);
  };

  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    add([...e.dataTransfer.files]);
  };

  return (
    <div>
      <p className="label">What are you uploading?</p>
      <div role="radiogroup" aria-label="What are you uploading?" className="grid grid-cols-2 gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            onClick={() => {
              onMode(m.id);
              if (files.length && reconcileMode(m.id, files) !== m.id) onFiles([]);
            }}
            className={`flex min-h-16 items-start gap-2 rounded-xl border p-3 text-left ${
              mode === m.id ? 'border-primary bg-accent ring-2 ring-primary' : 'border-border bg-card hover:bg-muted'
            }`}
          >
            <Icon name={m.icon} className="mt-0.5 size-5 shrink-0 text-accent-foreground" />
            <span>
              <span className="block text-sm font-semibold">{MODE_INFO[m.id].title}</span>
              <span className="block text-xs text-muted-foreground">{MODE_INFO[m.id].hint}</span>
            </span>
          </button>
        ))}
      </div>

      <input ref={gallery} type="file" className="sr-only" accept={acceptFor(mode)} multiple={multi} onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} aria-label="Choose file" />
      <input ref={camera} type="file" className="sr-only" accept="image/*" capture={mode === 'photo' ? 'user' : 'environment'} onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} aria-label="Take a picture" />

      {files.length === 0 ? (
        <div
          className={`mt-4 rounded-2xl border-2 border-dashed p-5 text-center ${over ? 'border-primary bg-accent' : 'border-border bg-card'}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <Icon name="upload" className="mx-auto size-8 text-accent-foreground" />
          <p className="mt-2 font-semibold">{multi ? 'Add your pictures' : mode === 'pdf-compress' ? 'Add your PDF' : 'Add your file'}</p>
          <p className="text-sm text-muted-foreground">JPG, PNG, WEBP, HEIC or PDF · up to 25 MB</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn-primary" onClick={() => gallery.current?.click()}>
              <Icon name="image" /> {mode === 'pdf-compress' ? 'Choose PDF' : 'Gallery / Files'}
            </button>
            {mode !== 'pdf-compress' && (
              <button type="button" className="btn-secondary" onClick={() => camera.current?.click()}>
                <Icon name="camera" /> Take a photo
              </button>
            )}
          </div>
        </div>
      ) : multi ? (
        <div className="mt-4">
          <p className="mb-2 text-sm text-muted-foreground">Drag the handle (or use the arrows) to set the page order.</p>
          <PageReorderList items={withUrls} onReorder={(next) => onFiles(next.map((i) => i.file))} onRemove={(id) => onFiles(files.filter((f) => idOf(f) !== id))} />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button type="button" className="btn-secondary" onClick={() => gallery.current?.click()} disabled={files.length >= MAX_MERGE_IMAGES}>
              <Icon name="plus" /> Add more
            </button>
            <button type="button" className="btn-secondary" onClick={() => camera.current?.click()} disabled={files.length >= MAX_MERGE_IMAGES}>
              <Icon name="camera" /> Take photo
            </button>
          </div>
          <fieldset className="mt-4">
            <legend className="label">Page size</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['a4', 'fit'] as PageSize[]).map((p) => (
                <label key={p} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-medium ${pageSize === p ? 'border-primary bg-accent' : 'border-border'}`}>
                  <input type="radio" name="pagesize" className="accent-primary" checked={pageSize === p} onChange={() => onPageSize(p)} />
                  {p === 'a4' ? 'A4 pages' : 'Fit each picture'}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-card p-3">
          {withUrls[0]?.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={withUrls[0].url} alt="Your file" className="size-20 shrink-0 rounded-lg bg-muted object-cover" />
          ) : (
            <span className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon name={isPdf(files[0]) ? 'file' : 'image'} className="size-8" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{files[0].name}</p>
            <p className="text-sm text-muted-foreground">{formatBytes(files[0].size)}</p>
          </div>
          <button type="button" className="btn-secondary !px-3" onClick={() => onFiles([])} aria-label="Remove file">
            <Icon name="trash" />
          </button>
        </div>
      )}

      {info && <p className="mt-3 flex items-start gap-2 text-sm text-accent-foreground"><Icon name="info" className="mt-0.5 size-4 shrink-0" /> {info}</p>}
      {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
      <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
        <Icon name="lock" className="mt-0.5 size-3.5 shrink-0" /> Your file stays on this device. It is never uploaded.
      </p>

      <button type="button" className="btn-primary mt-4 w-full" disabled={files.length === 0} onClick={onContinue}>
        Continue <Icon name="arrow" />
      </button>
    </div>
  );
}
