import Image from "next/image";
import { BRAND } from "@/lib/brand";

/**
 * The Scottish logo: the cue-and-8-ball wordmark (/logo.png, transparent).
 * Set the WIDTH with `className` (w-32 …); it is about a quarter of its
 * width tall (1200×294).
 */
export function BrandLogo({
  className = "w-32",
  priority = false,
  label = BRAND.name,
}: {
  className?: string;
  priority?: boolean;
  label?: string;
}) {
  return (
    <span role="img" aria-label={label} className={`flex shrink-0 flex-col ${className}`}>
      <Image src="/logo.png" alt="" width={1200} height={294} priority={priority} className="h-auto w-full" />
    </span>
  );
}
