const PATHS = {
  shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z M9 12l2 2 4-4',
  check: 'M5 13l4 4L19 7',
  x: 'M6 6l12 12M18 6L6 18',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4V8z M12 17a4 4 0 100-8 4 4 0 000 8z',
  image: 'M4 5h16v14H4V5z M4 16l5-5 4 4 3-3 4 4 M9 9.5h.01',
  upload: 'M12 16V4m0 0L8 8m4-4l4 4M4 20h16',
  alert: 'M12 3l10 18H2L12 3z M12 10v5 M12 18h.01',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20z M12 11v6 M12 7.5h.01',
  download: 'M12 4v12m0 0l-4-4m4 4l4-4M4 20h16',
  grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  file: 'M7 3h7l5 5v13H7V3z M14 3v5h5',
  pen: 'M3 21l4-1 12-12-3-3L4 17l-1 4z',
  plus: 'M12 5v14M5 12h14',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 118 0v3',
  crop: 'M6 2v14h14 M2 6h14v14',
  text: 'M5 6h14M12 6v13M9 19h6',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  arrow: 'M5 12h14m0 0l-6-6m6 6l-6 6',
  share: 'M12 3v12m0-12L8 7m4-4l4 4M5 12v8h14v-8',
  refresh: 'M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'size-5', strokeWidth = 2 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'grip' ? 3 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
