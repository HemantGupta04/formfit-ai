'use client';

import type { ReactNode } from 'react';
import { DEFAULT_DPI, resolveDimensions } from '@/lib/units';
import { dpiNote, summarize } from '@/lib/summary';
import type { FieldKey, OutFormat, PhysUnit, Requirement } from '@/lib/types';
import { Icon } from './Icon';

interface Props {
  req: Requirement;
  uncertain: FieldKey[];
  onChange: (next: Requirement, touched: FieldKey) => void;
}

function Field({ label, hint, flagged, children }: { label: string; hint?: string; flagged: boolean; children: ReactNode }) {
  return (
    <div className={`rounded-xl p-2 ${flagged ? 'bg-warning-soft ring-2 ring-warning' : ''}`}>
      <label className="label flex items-center justify-between gap-2">
        <span>{label}</span>
        {flagged && (
          <span className="chip bg-warning text-primary-foreground">
            <Icon name="alert" className="size-3.5" /> Check this
          </span>
        )}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const toNum = (v: string): number | null => {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function RequirementEditor({ req, uncertain, onChange }: Props) {
  const set = <K extends FieldKey>(key: K, value: Requirement[K]) => onChange({ ...req, [key]: value }, key);
  const flag = (k: FieldKey) => uncertain.includes(k);
  const dims = resolveDimensions(req);
  const note = dpiNote(req);
  const numInput = (key: FieldKey, placeholder: string, step = '1') => (
    <input
      className="input"
      type="number"
      inputMode="decimal"
      min="0"
      step={step}
      placeholder={placeholder}
      value={(req[key] as number | null) ?? ''}
      onChange={(e) => set(key, toNum(e.target.value) as never)}
      aria-label={key}
    />
  );

  return (
    <div>
      <div className="rounded-xl border border-accent-foreground/20 bg-accent p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent-foreground">We understood</p>
        <p className="mt-1 text-lg font-semibold leading-snug text-foreground" data-testid="summary">
          {summarize(req)}
        </p>
        {note && (
          <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" /> {note} You can change the DPI below.
          </p>
        )}
        {dims.widthPx && dims.heightPx && dims.derivedFromPhysical && (
          <p className="mt-1 text-sm text-muted-foreground">
            Output will be {dims.widthPx}×{dims.heightPx} px.
          </p>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1">
        <Field label="Format" flagged={flag('format')}>
          <select
            className="input"
            value={req.format ?? ''}
            onChange={(e) => set('format', (e.target.value || null) as OutFormat | null)}
            aria-label="Format"
          >
            <option value="">Any</option>
            <option value="jpg">JPG</option>
            <option value="png">PNG</option>
            <option value="webp">WEBP</option>
            <option value="pdf">PDF</option>
          </select>
        </Field>
        <Field label="Background" flagged={flag('background')}>
          <input className="input" placeholder="e.g. white" value={req.background ?? ''} onChange={(e) => set('background', e.target.value || null)} aria-label="Background" />
        </Field>

        <Field label="Min size (KB)" flagged={flag('minKB')}>
          {numInput('minKB', 'none', '0.1')}
        </Field>
        <Field label="Max size (KB)" flagged={flag('maxKB')} hint="1 MB = 1024 KB">
          {numInput('maxKB', 'none', '0.1')}
        </Field>

        <Field label="Width (px)" flagged={flag('widthPx')}>
          {numInput('widthPx', 'any')}
        </Field>
        <Field label="Height (px)" flagged={flag('heightPx')}>
          {numInput('heightPx', 'any')}
        </Field>

        <Field label="Width (physical)" flagged={flag('physicalWidth')}>
          {numInput('physicalWidth', 'e.g. 3.5', '0.1')}
        </Field>
        <Field label="Height (physical)" flagged={flag('physicalHeight')}>
          {numInput('physicalHeight', 'e.g. 4.5', '0.1')}
        </Field>

        <Field label="Unit" flagged={flag('unit')}>
          <select className="input" value={req.unit ?? ''} onChange={(e) => set('unit', (e.target.value || null) as PhysUnit | null)} aria-label="Unit">
            <option value="">—</option>
            <option value="cm">cm</option>
            <option value="mm">mm</option>
            <option value="in">inch</option>
          </select>
        </Field>
        <Field label="DPI" flagged={flag('dpi')} hint={req.dpi ? undefined : `Not given — ${DEFAULT_DPI} is assumed`}>
          {numInput('dpi', `${DEFAULT_DPI} (assumed)`)}
        </Field>
      </div>

      <div className="mt-1 p-2">
        <label className="label" htmlFor="notes">
          Notes from the requirement
        </label>
        <textarea
          id="notes"
          className="input min-h-20 py-2.5"
          value={req.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder="Anything else the form asks for"
        />
      </div>
    </div>
  );
}
