const PATHS = {
  alert: 'M12 4 2.8 19.5h18.4L12 4Zm0 6v4.5m0 2.6v.1',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v5.5m0-9v.1',
  question: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-2.6 6.8a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.1.9-1.1 1.7m0 2.9v.1',
  check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9.3 2.8 2.7L16 9.5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  replaced: 'M4 9h13l-3.5-3.5M20 15H7l3.5 3.5',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm5 11.5L20 20',
  chevron: 'm9 5 7 7-7 7',
  close: 'm6 6 12 12M18 6 6 18',
  sort: 'M8 5v14m0 0-3.5-3.5M8 19l3.5-3.5M16 19V5m0 0-3.5 3.5M16 5l3.5 3.5',
  dash: 'M5 12h14',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m6-6-6 6-6-6',
  level: 'M5 9h14M5 15h14',
  page: 'M6 3.5h12v17H6zM9.5 8.5h5m-5 4h5m-5 4h2.5',
  bars: 'M5 20v-6m7 6V9m7 11V4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4.5V12l3 2',
  note: 'M4 4h16v12.5H9.5L4 20.5V4Zm4 4.5h8m-8 4h5',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
  arrow: 'M4 12h15m-5.5-5.5L19 12l-5.5 5.5',
  source: 'm9 6-6 6 6 6m6-12 6 6-6 6',
  trail: 'M6 8a2.2 2.2 0 1 0 0-4.4A2.2 2.2 0 0 0 6 8Zm0 12.4A2.2 2.2 0 1 0 6 16a2.2 2.2 0 0 0 0 4.4ZM6 8v8m5-10h9m-9 12h9',
}

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
