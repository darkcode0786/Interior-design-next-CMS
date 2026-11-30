function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(value: string) {
  return escapeHtml(value)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, href: string) => {
      const safe = href.startsWith("/") || href.startsWith("https://") || href.startsWith("http://") ? href : "";
      if (!safe || safe.startsWith("//")) return label;
      return `<a href="${safe}">${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

/** Renders a small markdown subset. Input is escaped before tags are added. */
export function renderMarkdown(source: unknown) {
  const text = typeof source === "string" ? source.trim() : "";
  if (!text) return "";
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
      if (!lines.length) return "";
      if (lines.every((line) => line.startsWith("- "))) {
        return `<ul>${lines.map((line) => `<li>${inline(line.slice(2))}</li>`).join("")}</ul>`;
      }
      if (lines[0].startsWith("### ")) return `<h3>${inline(lines[0].slice(4))}</h3>`;
      if (lines[0].startsWith("## ")) return `<h2>${inline(lines[0].slice(3))}</h2>`;
      return `<p>${lines.map((line) => inline(line)).join("<br />")}</p>`;
    })
    .join("");
}
