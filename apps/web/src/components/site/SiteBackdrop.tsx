import Image from "next/image";

/**
 * The club's hall photo behind every public page, darkened so cards and text
 * stay readable: the room shows through at the top, fades to near-black where
 * the content sits, with a faint felt-green glow. Fixed, so it stays put while
 * the page scrolls. The home page draws its own, brighter version on top.
 */
export function SiteBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-20 bg-ink">
      <Image src="/hall-bg.webp" alt="" fill sizes="100vw" quality={60} className="object-cover object-[50%_45%] opacity-55" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--black)_55%,transparent)_0%,color-mix(in_srgb,var(--black)_82%,transparent)_35%,color-mix(in_srgb,var(--black)_92%,transparent)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(70%_45%_at_50%_0%,color-mix(in_srgb,var(--felt-green)_14%,transparent),transparent_70%)]" />
    </div>
  );
}
