/// <reference types="vite/client" />
const flagModules = import.meta.glob<string>("../assets/flags/*.svg", {
  eager: true,
  import: "default",
});

const FLAGS: Record<string, string> = {};
for (const [path, url] of Object.entries(flagModules)) {
  const match = path.match(/\/([a-z]{2})\.svg$/i);
  if (match) FLAGS[match[1].toUpperCase()] = url;
}

export function CountryFlag({ code, size = "sm" }: { code?: string | null; size?: "sm" | "md" }) {
  const src = code ? FLAGS[code.toUpperCase()] : undefined;
  if (!src) return null;
  const width = size === "md" ? 20 : 18;
  const height = size === "md" ? 15 : 13.5;
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={width}
      height={height}
      decoding="async"
      className={`tb-flag tb-flag-${size}`}
    />
  );
}
