import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M10 8.5h8.5L23 13v10.5a1.5 1.5 0 0 1-1.5 1.5h-11.5A1.5 1.5 0 0 1 8.5 23.5V10a1.5 1.5 0 0 1 1.5-1.5Z" fill="white" opacity="0.95" />
      <path d="M18.5 8.5 23 13h-3a1.5 1.5 0 0 1-1.5-1.5v-3Z" className="fill-primary" opacity="0.35" />
      <rect x="11.5" y="16" width="9" height="1.6" rx=".8" className="fill-primary" />
      <rect x="11.5" y="19.4" width="6" height="1.6" rx=".8" className="fill-primary" opacity="0.55" />
    </svg>
  );
}

export function Brand({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>InvoiceCraft</span>
    </Link>
  );
}
