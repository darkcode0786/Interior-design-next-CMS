export function Icon({ name }: { name: string }) {
  const common = { width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  let mark = <svg {...common}><circle cx="12" cy="12" r="8" /><path d="m9 12 2 2 4-4" /></svg>;
  if (name === "mail") mark = <svg {...common}><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m4 7 8 6 8-6" /></svg>;
  if (name === "phone") mark = <svg {...common}><path d="M7 3h4l1 5-2 1a12 12 0 0 0 5 5l1-2 5 1v4a2 2 0 0 1-2 2A16 16 0 0 1 5 7a2 2 0 0 1 2-4Z" /></svg>;
  if (name === "pin") mark = <svg {...common}><path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  if (name === "instagram") mark = <svg {...common}><rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="12" cy="12" r="3.5" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" /></svg>;
  if (name === "facebook") mark = <svg {...common}><path d="M14 8h2V5h-2c-2.2 0-4 1.8-4 4v2H8v3h2v6h3v-6h2.2l.8-3H13V9c0-.6.4-1 1-1Z" /></svg>;
  if (name === "pinterest") mark = <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 17v-4.2c0-1.2.6-2.2 1.8-2.2 1 0 1.4.7 1.4 1.6 0 1.1-.7 2.5-1 3.2" /></svg>;
  if (name === "pencil") mark = <svg {...common}><path d="M4 20h4l10-10-4-4L4 16v4Z" /><path d="m13 7 4 4" /></svg>;
  if (name === "layers") mark = <svg {...common}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 16 9 5 9-5" /></svg>;
  if (name === "home") mark = <svg {...common}><path d="m4 11 8-7 8 7v9H4v-9Z" /><path d="M10 20v-6h4v6" /></svg>;
  return <span className="icon-mark">{mark}</span>;
}
