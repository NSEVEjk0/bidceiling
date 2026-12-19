import Link from "next/link";

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="32" height="32" rx="8.5" fill="#111614" />
      <path d="M7.5 10.2h17" stroke="#E8A13A" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="8" y="17.6" width="4.2" height="7.4" rx="1.4" fill="#F4F0E7" />
      <rect x="13.9" y="14.4" width="4.2" height="10.6" rx="1.4" fill="#F4F0E7" />
      <rect x="19.8" y="19.2" width="4.2" height="5.8" rx="1.4" fill="#E8A13A" />
    </svg>
  );
}

export function Logo({ href = "/", light = false, compact = false }: { href?: string; light?: boolean; compact?: boolean }) {
  return (
    <Link href={href} className={`logo ${light ? "logo--light" : ""}`} aria-label="BidCeiling home">
      <LogoMark />
      {!compact && <span className="logo__word">BidCeiling</span>}
    </Link>
  );
}
