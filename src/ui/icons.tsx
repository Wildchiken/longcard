// Small line icons, drawn on a 24px grid.
const p = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  viewBox: '0 0 24 24',
  'aria-hidden': true,
}

export const Icon = {
  back: () => (
    <svg {...p}>
      <path d="m15 5-7 7 7 7" />
    </svg>
  ),
  forward: () => (
    <svg {...p}>
      <path d="m9 5 7 7-7 7" />
    </svg>
  ),
  docs: () => (
    <svg {...p}>
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  ),
  kbDown: () => (
    <svg {...p}>
      <rect x="2.5" y="3" width="19" height="12" rx="2.5" />
      <path d="M6.5 7h1M11.5 7h1M16.5 7h1M8 11h8M9 18.5l3 2.5 3-2.5" />
    </svg>
  ),
  save: () => (
    <svg {...p}>
      <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
    </svg>
  ),
  tStyle: () => (
    <svg {...p}>
      <rect x="4" y="7" width="11" height="14" rx="2" />
      <path d="M9 3.5h9a2 2 0 0 1 2 2V17" />
    </svg>
  ),
  tColor: () => (
    <svg {...p}>
      <path d="M12 3.5c3.2 3.8 6 7.1 6 10.4a6 6 0 0 1-12 0c0-3.3 2.8-6.6 6-10.4Z" />
      <path d="M9.2 14.6a2.9 2.9 0 0 0 2.4 2.6" />
    </svg>
  ),
  tText: () => (
    <svg {...p}>
      <path d="M5 7V4.5h14V7M12 4.5v15M9 19.5h6" />
    </svg>
  ),
  tFrame: () => (
    <svg {...p}>
      <path d="M7 3v14h14M3 7h14v14" />
    </svg>
  ),
  chevron: () => (
    <svg {...p}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  reset: () => (
    <svg {...p}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" />
    </svg>
  ),
  upload: () => (
    <svg {...p}>
      <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
    </svg>
  ),
  undo: () => (
    <svg {...p}>
      <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  ),
  redo: () => (
    <svg {...p}>
      <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
    </svg>
  ),
  sliders: () => (
    <svg {...p}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  ),
  copy: () => (
    <svg {...p}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  ),
  more: () => (
    <svg {...p} fill="currentColor" stroke="none">
      <circle cx="5.5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="18.5" cy="12" r="1.7" />
    </svg>
  ),
  export: () => (
    <svg {...p}>
      <path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </svg>
  ),
  library: () => (
    <svg {...p}>
      <path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.6-1 3.4 15.5-3.6 1z" />
    </svg>
  ),
  settings: () => (
    <svg {...p}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  ),
  close: () => (
    <svg {...p}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  plus: () => (
    <svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  trash: () => (
    <svg {...p}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  ),
  bold: () => (
    <svg {...p} strokeWidth={2.4}>
      <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />
    </svg>
  ),
  italic: () => (
    <svg {...p}>
      <path d="M10 5h8M6 19h8M14 5l-4 14" />
    </svg>
  ),
  mark: () => (
    <svg {...p}>
      <path d="M4 20h16" />
      <path d="M8.5 15.5l-2-2L15 5l2 2-8.5 8.5zM6.5 13.5L5 17h3.5" />
    </svg>
  ),
  quote: () => (
    <svg {...p}>
      <path d="M8 11H5V8a3 3 0 0 1 3-3M8 11v3a3 3 0 0 1-3 3M19 11h-3V8a3 3 0 0 1 3-3M19 11v3a3 3 0 0 1-3 3" />
    </svg>
  ),
  list: () => (
    <svg {...p}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" />
    </svg>
  ),
  todo: () => (
    <svg {...p}>
      <rect x="3.5" y="4.5" width="6" height="6" rx="1.2" />
      <path d="M5 16.5l1.6 1.6L10 14.5M13 7.5h7.5M13 16.5h7.5" />
    </svg>
  ),
  divider: () => (
    <svg {...p}>
      <path d="M3 12h18M7 6h10M7 18h10" opacity=".45" />
      <path d="M3 12h18" />
    </svg>
  ),
  pagebreak: () => (
    <svg {...p}>
      <path d="M6 3v5h12V3M6 21v-5h12v5M3 12h2.5M9 12h2M13 12h2M18.5 12H21" />
    </svg>
  ),
  image: () => (
    <svg {...p}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M4 17l5-4.5 4 3.5 3-2.5 4.5 4" />
    </svg>
  ),
  history: () => (
    <svg {...p}>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8M12 7.5V12l3 2" />
    </svg>
  ),
  sun: () => (
    <svg {...p}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  moon: () => (
    <svg {...p}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  ),
  share: () => (
    <svg {...p}>
      <path d="M12 3v12M8 7l4-4 4 4M6 11H5v9h14v-9h-1" />
    </svg>
  ),
  download: () => (
    <svg {...p}>
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  ),
  check: () => (
    <svg {...p}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  ),
}
