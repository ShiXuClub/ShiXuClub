const paths = {
  search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
  home:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  box:'<rect x="3.5" y="6" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 6V4h8v2m-6 8h4"/>',
  orders:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6m-6 4h6m-6 4h4"/>',
  wallet:'<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3.5 7 16 3l2 3m3 5h-5a2 2 0 0 0 0 4h5m-4-2h.01"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-4"/>',
  crown:'<path d="m3 7 5 4 4-6 4 6 5-4-2 11H5L3 7Zm2 14h14"/>',
  chevron:'<path d="m9 18 6-6-6-6"/>', down:'<path d="m6 9 6 6 6-6"/>', arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/>',
  chart:'<path d="M3 3v18h18M8 16l4-5 3 2 5-7"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="m9 8 3 4 3-4m-6 5h6m-6 3h6m-3-4v6"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>', exit:'<path d="M11 4H5v16h6m3-12 4 4-4 4m-5-4h9"/>',
  check:'<path d="m5 12 4 4L19 6"/>', spark:'<path d="M12 2c.7 6 3 8.3 9 9-6 .7-8.3 3-9 9-.7-6-3-8.3-9-9 6-.7 8.3-3 9-9Z"/>',
  refresh:'<path d="M20 10a8 8 0 1 0-1.7 7.1M20 4v6h-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', user:'<circle cx="12" cy="8" r="3"/><path d="M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2"/>',
  grid:'<path d="M4 19V9m5 10V5m6 14v-7m5 7V3"/>',
};
export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
}
