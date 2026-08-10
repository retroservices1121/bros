import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Editorial primitives shared across pages (design_handoff_bros/README.md).
 * Hard-edged blocks, cream/ink/blue only, mono for data and labels.
 */

type ButtonTone = "cream" | "ink" | "outlineCream" | "outlineInk";

const buttonTones: Record<ButtonTone, string> = {
  cream: "bg-cream text-ink hover:bg-white",
  ink: "bg-ink text-cream hover:bg-ink/90",
  outlineCream: "border border-cream text-cream hover:bg-cream hover:text-ink",
  outlineInk: "border border-ink text-ink hover:bg-ink hover:text-cream",
};

const buttonBase =
  "inline-flex items-center justify-center gap-2.5 px-6 py-4 text-sm font-bold tracking-[0.04em] transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export function ActionLink({
  href,
  tone = "cream",
  children,
  className = "",
}: {
  href: string;
  tone?: ButtonTone;
  children: ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <Link href={href} className={`${buttonBase} ${buttonTones[tone]} ${className}`}>
      {children}
    </Link>
  );
}

export function ActionButton({
  tone = "cream",
  children,
  className = "",
  ...rest
}: {
  tone?: ButtonTone;
  children: ReactNode;
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>): React.ReactElement {
  return (
    <button className={`${buttonBase} ${buttonTones[tone]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

/** Small uppercase mono kicker above a headline. */
export function Kicker({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}): React.ReactElement {
  return (
    <p className={`label-mono text-xs tracking-kicker opacity-70 ${className}`}>{children}</p>
  );
}

/** YES/NO style pill. Filled for the leading side, outlined otherwise. */
export function SidePill({
  label,
  filled,
}: {
  label: string;
  filled: boolean;
}): React.ReactElement {
  return (
    <span
      className={`label-mono inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[11px] ${
        filled ? "bg-ink text-cream" : "border border-ink/30 text-ink"
      }`}
    >
      {label}
    </span>
  );
}

/** Live indicator with a pulsing dot. */
export function LivePill({ children }: { children: ReactNode }): React.ReactElement {
  return (
    <span className="label-mono inline-flex items-center gap-2 rounded-full border border-ink/20 px-3 py-1.5 text-[11px] text-ink">
      <span className="h-[7px] w-[7px] animate-pulse-dot rounded-full bg-blue shadow-[0_0_10px_#1E3AFF]" />
      {children}
    </span>
  );
}

/** A single figure in the stats strip. */
export function Stat({
  label,
  value,
  tone = "ink",
}: {
  label: string;
  value: string;
  tone?: "ink" | "cream";
}): React.ReactElement {
  return (
    <div className={tone === "ink" ? "text-ink" : "text-cream"}>
      <div className="font-display text-statsm font-bold italic">{value}</div>
      <div className="label-mono mt-2 text-[11px] opacity-60">{label}</div>
    </div>
  );
}

/** Signed percentage or currency delta, coloured by sign. */
export function Delta({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}): React.ReactElement {
  const negative = value.trim().startsWith("-");
  return (
    <span className={`font-mono font-semibold ${negative ? "text-neg" : "text-pos"} ${className}`}>
      {value}
    </span>
  );
}
