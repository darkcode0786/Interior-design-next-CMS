"use client";

export function WebsiteSwitcher({
  currentId,
  sites,
  action,
}: {
  currentId: string;
  sites: { id: string; name: string; domain: string }[];
  action: (formData: FormData) => void;
}) {
  return (
    <div className="border-b border-white/10 p-4">
      <p className="text-xs uppercase tracking-[0.14em] text-white/50">Managing</p>
      <ul className="mt-3 grid gap-1">
        {sites.map((site) => {
          const active = site.id === currentId;
          return (
            <li key={site.id}>
              <form action={action}>
                <input type="hidden" name="websiteId" value={site.id} />
                <button
                  type="submit"
                  aria-current={active ? "true" : undefined}
                  className={`w-full rounded px-2 py-2 text-left text-sm ${active ? "bg-white text-[#1c1917]" : "text-white/75 hover:bg-white/10"}`}
                >
                  <span className="block">{site.name}</span>
                  <span className={`block text-xs ${active ? "text-[#5c564e]" : "text-white/40"}`}>{site.domain || site.id.slice(0, 8)}</span>
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
