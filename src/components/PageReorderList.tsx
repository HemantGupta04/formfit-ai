'use client';

import { useRef, useState } from 'react';
import { arrayMove } from '@/lib/mode';
import { formatBytes } from '@/lib/units';
import { Icon } from './Icon';

export interface PageItem {
  id: string;
  file: File;
  url: string | null;
}

interface Props {
  items: PageItem[];
  onReorder: (next: PageItem[]) => void;
  onRemove: (id: string) => void;
}

/**
 * Touch- and mouse-friendly reorder list. Drag the handle (pointer events, so
 * it works on phones), or use the up/down buttons.
 */
export function PageReorderList({ items, onReorder, onRemove }: Props) {
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const [dragging, setDragging] = useState<number | null>(null);

  const onMove = (e: React.PointerEvent) => {
    if (dragging === null) return;
    let target = dragging;
    rows.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (e.clientY > r.top && e.clientY < r.bottom) target = i;
    });
    if (target !== dragging) {
      onReorder(arrayMove(items, dragging, target));
      setDragging(target);
    }
  };

  return (
    <ul className="space-y-2" onPointerMove={onMove} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>
      {items.map((it, i) => (
        <li
          key={it.id}
          ref={(el) => {
            rows.current[i] = el;
          }}
          className={`flex items-center gap-2 rounded-xl border bg-card p-2 transition-shadow ${dragging === i ? 'border-primary shadow-lg' : 'border-border'}`}
        >
          <span
            className="flex size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground active:cursor-grabbing"
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              setDragging(i);
            }}
            aria-label={`Drag to reorder page ${i + 1}`}
            role="button"
            tabIndex={-1}
          >
            <Icon name="grip" />
          </span>
          <span className="w-5 text-center text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
          {it.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.url} alt="" className="size-12 shrink-0 rounded-lg bg-muted object-cover" />
          ) : (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Icon name="image" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{it.file.name}</span>
            <span className="block text-xs text-muted-foreground">{formatBytes(it.file.size)}</span>
          </span>
          <button type="button" className="btn-ghost !min-h-11 !px-2.5" disabled={i === 0} onClick={() => onReorder(arrayMove(items, i, i - 1))} aria-label={`Move page ${i + 1} up`}>
            <Icon name="up" />
          </button>
          <button type="button" className="btn-ghost !min-h-11 !px-2.5" disabled={i === items.length - 1} onClick={() => onReorder(arrayMove(items, i, i + 1))} aria-label={`Move page ${i + 1} down`}>
            <Icon name="down" />
          </button>
          <button type="button" className="btn-ghost !min-h-11 !px-2.5 text-destructive" onClick={() => onRemove(it.id)} aria-label={`Remove ${it.file.name}`}>
            <Icon name="trash" />
          </button>
        </li>
      ))}
    </ul>
  );
}
