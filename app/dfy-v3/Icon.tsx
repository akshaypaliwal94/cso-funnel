/* Line icons from the AI Marketing Installation design (24px grid, 1.8 stroke). */

const PATHS = {
  'check': (
    <><path d="m5 12 4 4L19 6"/></>
  ),
  'x': (
    <><path d="M18 6 6 18M6 6l12 12"/></>
  ),
  'search': (
    <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>
  ),
  'book-open-check': (
    <><path d="M12 7v14M3 5a8 8 0 0 1 9 2 8 8 0 0 1 9-2v13a8 8 0 0 0-9 2 8 8 0 0 0-9-2V5"/><path d="m7 11 1.5 1.5L11 10"/></>
  ),
  'workflow': (
    <><rect height="6" rx="1" width="6" x="3" y="3"/><rect height="6" rx="1" width="6" x="15" y="15"/><path d="M9 6h6a4 4 0 0 1 4 4v5M6 9v6a4 4 0 0 0 4 4h5"/></>
  ),
  'clock': (
    <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>
  ),
  'wallet': (
    <><rect height="14" rx="2" width="18" x="3" y="6"/><path d="M16 12h5M6 6V4h12"/><circle cx="17" cy="13" fill="currentColor" r="1" stroke="none"/></>
  ),
  'chart': (
    <><path d="M3 3v18h18"/><path d="m7 17 4-5 3 3 6-8"/></>
  ),
  'lightbulb': (
    <><path d="M9 18h6M10 22h4M9 14c-2-1.5-3-3.4-3-5.5a6 6 0 1 1 12 0c0 2.1-1 4-3 5.5-.8.7-1 1.3-1 2H10c0-.7-.2-1.3-1-2Z"/></>
  ),
  'clipboard-check': (
    <><rect height="15" rx="2" width="14" x="5" y="6"/><path d="M9 6V4h6v2M9 13l2 2 4-4"/></>
  ),
  'file-chart': (
    <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6M8 17v-3M12 17v-6M16 17v-4"/></>
  ),
  'sparkles': (
    <><path d="m12 3 1.3 5 5 1.3-5 1.3-1.3 5-1.3-5-5-1.3 5-1.3L12 3ZM19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7L19 15Z"/></>
  ),
  'layout-dashboard': (
    <><rect height="9" rx="1" width="7" x="3" y="3"/><rect height="5" rx="1" width="7" x="14" y="3"/><rect height="9" rx="1" width="7" x="14" y="12"/><rect height="5" rx="1" width="7" x="3" y="16"/></>
  ),
  'graduation-cap': (
    <><path d="m2 10 10-5 10 5-10 5-10-5ZM6 12v6c3.6 2.5 8.4 2.5 12 0v-6M22 10v7"/></>
  ),
  'check-circle': (
    <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-5"/></>
  ),
  'image': (
    <><rect height="18" rx="2" width="18" x="3" y="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>
  ),
  'play': (
    <><path d="m8 5 11 7-11 7V5Z"/></>
  ),
  'pen': (
    <><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z"/></>
  ),
  'brain': (
    <><path d="M12 18V5a3 3 0 0 0-5.6-1.5A4.5 4.5 0 0 0 3.4 11a4 4 0 0 0 3.3 7.2A3 3 0 0 0 12 18ZM12 18V5a3 3 0 0 1 5.6-1.5 4.5 4.5 0 0 1 3 7.5 4 4 0 0 1-3.3 7.2A3 3 0 0 1 12 18Z"/></>
  ),
  'headset': (
    <><path d="M3 15v-3a9 9 0 0 1 18 0v3M3 14h4v6H5a2 2 0 0 1-2-2v-4ZM21 14h-4v6h2a2 2 0 0 0 2-2v-4ZM17 21h-4"/></>
  ),
  'arrow-right': (
    <><path d="M5 12h14m-6-6 6 6-6 6"/></>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, className = 'ic' }: { name: IconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
