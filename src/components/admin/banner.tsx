export function Banner({ notice, error }: { notice?: string; error?: string }) {
  if (!notice && !error) return null;
  return <p className={`mb-6 border px-3 py-2 text-sm ${error ? "border-[#e4c7c1] bg-[#fbf6f4]" : "border-[#d5e0d4] bg-[#f5f8f4]"}`}>{error || notice}</p>;
}

export function Title({ title, text }: { title: string; text?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-4xl" style={{ fontFamily: "var(--admin-serif), Georgia, serif" }}>{title}</h1>
      {text ? <p className="mt-2 max-w-2xl text-sm text-[#5c564e]">{text}</p> : null}
    </div>
  );
}
