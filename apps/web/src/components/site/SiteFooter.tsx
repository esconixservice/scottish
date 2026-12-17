/** Esconix, who built the site: their mark (three lime bars and a spark) and a link to their Instagram. */
const ESCONIX_URL = "https://www.instagram.com/esconix.service/";
const ESCONIX_LIME = "#d6f74a";

function EsconixMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="15" fill="#0d0d0d" />
      <rect x="10" y="13" width="40" height="9.5" rx="4.75" fill={ESCONIX_LIME} />
      <rect x="10" y="27.25" width="23" height="9.5" rx="4.75" fill={ESCONIX_LIME} />
      <rect x="10" y="41.5" width="40" height="9.5" rx="4.75" fill={ESCONIX_LIME} />
      <path d="M45 22.5c.9 5.6 3 7.8 8.6 9.5-5.6 1.7-7.7 3.9-8.6 9.5-.9-5.6-3-7.8-8.6-9.5 5.6-1.7 7.7-3.9 8.6-9.5Z" fill="#fff" />
    </svg>
  );
}

/** One quiet line under every public page: "Crafted by Esconix". It carries the bottom safe-area inset. */
export function SiteFooter() {
  return (
    <footer className="relative z-10 flex shrink-0 justify-center px-4 pt-1 pb-[calc(var(--safe-bottom)+0.5rem)]">
      <a
        href={ESCONIX_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Crafted by Esconix, on Instagram"
        className="group inline-flex items-center gap-2 rounded-full border border-text/10 bg-ink/55 py-1 pr-3 pl-1 text-[11px] font-semibold text-text/55 backdrop-blur-sm transition-colors outline-none hover:border-text/25 hover:text-text/85 focus-visible:ring-2 focus-visible:ring-yellow"
      >
        <EsconixMark className="size-5 rounded-[5px] transition-transform duration-300 group-hover:rotate-[8deg]" />
        <span>
          Crafted by <span className="font-bold text-text/85 group-hover:text-text">Esconix</span>
        </span>
      </a>
    </footer>
  );
}
