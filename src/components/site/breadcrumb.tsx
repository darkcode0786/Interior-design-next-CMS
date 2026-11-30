export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav className="border-b border-current/10" aria-label="Breadcrumb">
      <ol className="site-container flex min-h-14 flex-wrap items-center gap-2 py-4 text-xs font-semibold uppercase tracking-[0.16em]">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-2">
              {index > 0 ? <span aria-hidden="true" className="opacity-40">/</span> : null}
              {item.href && !last ? <a href={item.href} className="opacity-60 hover:opacity-100">{item.label}</a> : <span>{item.label}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
