// A small, consistent line-icon set drawn for WS One: 24px grid, 1.7 stroke.
const P: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  chart: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  pay: "M3 7h18v12H3zM3 11h18M7 15h3",
  bills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  books: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h6",
  tax: "M12 3 4 7v5c0 5 3.5 8 8 9 4.5-1 8-4 8-9V7zM9 12l2 2 4-4",
  docs: "M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6",
  chat: "M4 5h16v11H9l-5 4z",
  team: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 19v-1a4 4 0 0 0-3-3.9M15.5 3.1a3.5 3.5 0 0 1 0 6.8",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0",
  menu: "M4 6h16M4 12h16M4 18h16",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  sign: "M3 17c3 0 4-6 6-6s1 5 3 5 2-3 4-3 2 2 5 2M3 21h18",
  cash: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  arrow: "M5 12h14M13 6l6 6-6 6",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
  pulse: "M3 12h4l2-6 4 12 2-6h6",
  "menu-dish": "M4 15a8 8 0 0 1 16 0zM2 18h20M12 4v3",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  build: "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6",
  present: "M3 4h18M5 4v11h14V4M12 15v5M8 21l4-1 4 1",
  compare: "M6 20V10M12 20V4M18 20v-8M3 20h18",
  handshake: "M3 11l4-4 5 4 5-4 4 4M7 7l-4 4 6 6 3-2 3 2 6-6-4-4M9 13l2 2",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  plus: "M12 5v14M5 12h14",
  switch: "M7 7h12l-3-3M17 17H5l3 3",
};

export function Icon({ name, className }: { name: keyof typeof P | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d={P[name] ?? P.home} />
    </svg>
  );
}
