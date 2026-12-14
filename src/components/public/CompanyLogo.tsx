import { logoSrc, type LogoSubject, type LogoVariant } from "@/lib/logo";
import { cn } from "@/lib/utils";

/**
 * Company logo tile. Uploaded logo first, then Brandfetch (hotlinked, as its
 * terms require), then a lettermark. Plain <img> on purpose: never proxy it.
 */
export function CompanyLogo({
  company,
  name,
  size = 40,
  variant = "icon",
  className,
}: {
  company: LogoSubject;
  name: string;
  size?: number;
  variant?: LogoVariant;
  className?: string;
}) {
  const src = logoSrc(company, variant, Math.max(64, size * 2));
  const width = variant === "logo" ? size * 3 : size;

  if (!src) {
    return (
      <span className={cn("logo-tile logo-letter", className)} style={{ width: size, height: size }} aria-hidden="true">
        {name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <span className={cn("logo-tile", className)} style={{ width, height: size, padding: variant === "logo" ? 6 : 4 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${name} logo`} width={width} height={size} loading="lazy" decoding="async" />
    </span>
  );
}
