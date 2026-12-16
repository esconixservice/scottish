import type { ContactDetails } from "@scottish/shared";

/** Static brand facts, shown before /api/settings/public loads. */
export const BRAND = {
  name: "Scottish Club",
  shortName: "Scottish",
  tagline: "Play More. Pay Less.",
  games: "Snooker • Pool • PS5",
  region: "Kannur District, Kerala",
  logoSrc: "/logo.png",
} as const;

/** https://wa.me link for a 10-digit Indian number, with an optional prefilled message. */
export function whatsappLink(phone: string, message?: string): string | null {
  const digits = phone.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return null;
  return `https://wa.me/91${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export function telLink(phone: string): string | null {
  const digits = phone.replace(/\D/g, "").slice(-10);
  return digits.length === 10 ? `tel:+91${digits}` : null;
}

export function instagramLink(handle: string): string | null {
  const clean = handle.replace(/^@/, "").trim();
  return clean ? `https://instagram.com/${encodeURIComponent(clean)}` : null;
}

/** The admin's embed URL, or a keyless Google Maps embed derived from the address. */
export function mapEmbedSrc(contact: ContactDetails): string | null {
  if (contact.mapEmbedUrl) return contact.mapEmbedUrl;
  if (!contact.address) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(contact.address)}&output=embed`;
}

export function mapDirectionsLink(contact: ContactDetails): string | null {
  if (contact.mapLink) return contact.mapLink;
  if (!contact.address) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`;
}
