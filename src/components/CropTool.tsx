'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { scaledCanvas } from '@/lib/image/canvas';
import { clampRect, coverRect, type Rect } from '@/lib/image/geometry';
import { loadImage } from '@/lib/image/load';

interface Props {
  file: File;
  /** width / height of the required output; the crop box keeps this ratio. */
  ratio: number;
  onChange: (rect: Rect) => void;
}

/**
 * Manual crop with a locked aspect ratio. Drag the box to move it, drag the
 * corner handle or use the zoom slider to resize it. Coordinates reported to
 * the parent are in original-image pixels.
 */
export function CropTool({ file, ratio, onChange }: Props) {
  const [preview, setPreview] = useState<{ url: string; nw: number; nh: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [error, setError] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: 'move' | 'resize'; sx: number; sy: number; start: Rect } | null>(null);

  useEffect(() => {
    let url = '';
    let alive = true;
    (async () => {
      try {
        const img = await loadImage(file);
        const k = Math.min(1, 900 / Math.max(img.width, img.height));
        const c = scaledCanvas(img.source, { x: 0, y: 0, w: img.width, h: img.height }, img.width * k, img.height * k);
        const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
        const nw = img.width;
        const nh = img.height;
        img.dispose();
        if (!alive || !blob) return;
        url = URL.createObjectURL(blob);
        setPreview({ url, nw, nh });
        const first = coverRect(nw, nh, ratio * 1000, 1000, 0.4);
        setRect(first);
        onChange(first);
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, ratio]);

  const update = useCallback(
    (r: Rect) => {
      if (!preview) return;
      const c = clampRect(r, preview.nw, preview.nh);
      setRect(c);
      onChange(c);
    },
    [preview, onChange],
  );

  const maxBox = preview ? coverRect(preview.nw, preview.nh, ratio * 1000, 1000) : null;

  const onPointerDown = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (!rect) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, start: rect };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = boxRef.current;
    if (!d || !el || !preview || !maxBox) return;
    const bounds = el.getBoundingClientRect();
    const k = preview.nw / bounds.width;
    const dx = (e.clientX - d.sx) * k;
    const dy = (e.clientY - d.sy) * k;
    if (d.mode === 'move') {
      update({ ...d.start, x: d.start.x + dx, y: d.start.y + dy });
    } else {
      const w = Math.max(maxBox.w * 0.1, Math.min(maxBox.w, d.start.w + Math.max(dx, dy * ratio)));
      update({ x: d.start.x, y: d.start.y, w, h: w / ratio });
    }
  };
  const end = () => (drag.current = null);

  if (error) return <p className="text-sm text-destructive">Preview is not available for this file. The photo will be centre-cropped.</p>;
  if (!preview || !rect || !maxBox) return <p className="text-sm text-muted-foreground">Loading preview…</p>;

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const zoom = Math.round((rect.w / maxBox.w) * 100);

  return (
    <div>
      <div
        ref={boxRef}
        className="relative mx-auto w-full max-w-md touch-none select-none overflow-hidden rounded-xl bg-muted"
        style={{ aspectRatio: `${preview.nw} / ${preview.nh}` }}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview.url} alt="Your photo with the crop area" className="absolute inset-0 size-full object-fill" draggable={false} />
        <div
          className="absolute cursor-move border-2 border-card shadow-[0_0_0_9999px_rgb(15_23_42/0.55)]"
          style={{ left: pct(rect.x, preview.nw), top: pct(rect.y, preview.nh), width: pct(rect.w, preview.nw), height: pct(rect.h, preview.nh) }}
          onPointerDown={onPointerDown('move')}
          role="presentation"
        >
          <span
            className="absolute -bottom-3 -right-3 size-7 cursor-nwse-resize rounded-full border-2 border-card bg-primary"
            onPointerDown={onPointerDown('resize')}
            role="presentation"
          />
        </div>
      </div>
      <div className="mx-auto mt-3 flex max-w-md items-center gap-3">
        <label htmlFor="zoom" className="text-sm font-medium">
          Zoom
        </label>
        <input
          id="zoom"
          type="range"
          min={15}
          max={100}
          value={zoom}
          className="h-12 flex-1 accent-primary"
          onChange={(e) => {
            const w = maxBox.w * (Number(e.target.value) / 100);
            const cx = rect.x + rect.w / 2;
            const cy = rect.y + rect.h / 2;
            update({ x: cx - w / 2, y: cy - w / ratio / 2, w, h: w / ratio });
          }}
        />
        <span className="w-10 text-right text-sm tabular-nums text-muted-foreground">{zoom}%</span>
      </div>
      <p className="mt-1 text-center text-xs text-muted-foreground">Drag the box to move it. Its shape is locked to the required size.</p>
    </div>
  );
}
