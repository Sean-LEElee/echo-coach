// Small, original line-icon set used throughout the interface.
const PATHS = {
  arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  home: '<path d="m3 10.5 9-7.5 9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  briefcase:
    '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5A2.5 2.5 0 0 1 11 3h2a2.5 2.5 0 0 1 2.5 2.5V7"/><path d="M3 12.5h18"/><path d="M10 12.5h4"/>',
  coffee:
    '<path d="M4 8h13v6.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M17 9.5h1.5a3 3 0 0 1 0 6H17"/><path d="M7 3.5c0 1 .8 1.2.8 2.5M11 3.5c0 1 .8 1.2.8 2.5M15 3.5c0 1 .8 1.2.8 2.5"/><path d="M7 22h9"/>',
  hotel:
    '<path d="M3 21h18"/><path d="M5 21V5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5V21"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1"/><path d="M10.5 21v-3h3v3"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11.5v1a6.5 6.5 0 0 0 13 0v-1"/><path d="M12 19v3M8.5 22h7"/>',
  keyboard:
    '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01"/><path d="M7.5 16.5h9"/>',
  lightbulb:
    '<path d="M8.5 15.5c-.4-1.2-1.2-2-2.1-2.9a7 7 0 1 1 11.2 0c-.9.9-1.7 1.7-2.1 2.9"/><path d="M8.5 16h7"/><path d="M9.5 19.5h5"/><path d="M10.5 22h3"/>',
  sparkles:
    '<path d="m12 2 1.4 4.6L18 8l-4.6 1.4L12 14l-1.4-4.6L6 8l4.6-1.4Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/><path d="m5 14 .6 1.8 1.9.7-1.9.6L5 19l-.6-1.9-1.9-.6 1.9-.7Z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 6.5"/>',
  volume:
    '<path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4Z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18.3 6.5a8 8 0 0 1 0 11"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>',
  send: '<path d="M12 20V5"/><path d="m6 11 6-6 6 6"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  trash:
    '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="m6.5 7 .8 12.5h9.4L17.5 7"/><path d="M10 11v5M14 11v5"/>',
  play: '<path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor" stroke="none"/>',
  refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.2 8A7.5 7.5 0 0 1 19.5 12"/><path d="M17.8 16A7.5 7.5 0 0 1 4.5 12"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
  shield: '<path d="M12 2.5 20 6v5.2c0 4.8-3.1 8.4-8 10.3-4.9-1.9-8-5.5-8-10.3V6Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  share: '<path d="M12 15V3"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M6 11H4.5v10.5h15V11H18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r=".8" fill="currentColor" stroke="none"/>',
  wifiOff: '<path d="m3 3 18 18"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><path d="M5 12a10 10 0 0 1 4-2.3M19 12a10 10 0 0 0-5.2-2.8M2 8.8a15 15 0 0 1 4-2.7M22 8.8a15 15 0 0 0-9.5-4.3"/><circle cx="12" cy="19" r=".8" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 22c4 0 7-2.7 7-6.7 0-2.4-1.2-4.3-2.7-5.5-.5 1.3-1.3 2.2-2.4 3C13.7 10.5 14 6.5 11 2c.2 3.7-1.7 5.8-3.4 7.6C6.4 11 5 13.2 5 15.3 5 19.3 8 22 12 22Z"/><path d="M12 19c-1.6 0-2.8-1.1-2.8-2.5 0-1.3.9-2 1.7-3.3.7 1.1 1.9 1.5 2.5 2.6.6 1-.1 3.2-1.4 3.2Z"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  presentation:
    '<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/><path d="M7.5 12.5 10.3 9l2.3 2 3.4-3.5"/>',
  crown: '<path d="m3.5 8 4.6 3.2L12 5l3.9 6.2L20.5 8l-1.6 10H5.1Z"/><path d="M5.8 18h12.4"/>',
  lock: '<rect x="4.5" y="10" width="15" height="10.5" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.2" r="1" fill="currentColor" stroke="none"/>',
  bookOpen: '<path d="M3 5.5c3-1 6-.6 9 1.2 3-1.8 6-2.2 9-1.2v12c-3-1-6-.6-9 1.2-3-1.8-6-2.2-9-1.2Z"/><path d="M12 6.7v12"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17"/>',
  listChecks: '<path d="m4 6.5 1.8 1.8L9 4.8M4 12.5l1.8 1.8L9 10.8M4 18.5l1.8 1.8L9 16.8"/><path d="M12 6.5h8M12 12.5h8M12 18.5h8"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4.5l2.8 1.8M9.5 2.5h5M12 2.5V5M19 7l1.5-1.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 5.7 8-5.7"/>',
};

export function icon(name, className = "") {
  const content = PATHS[name] || PATHS.info;
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}</svg>`;
}
