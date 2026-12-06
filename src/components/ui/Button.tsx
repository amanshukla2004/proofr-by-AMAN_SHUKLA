import { Link } from "react-router-dom";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "ghost" | "quiet";

const base =
  "group relative inline-flex items-center justify-center gap-3 overflow-hidden rounded-[2px] font-mono text-[10px] uppercase " +
  "tracking-[0.25em] transition-[letter-spacing,background-color,color,border-color] duration-700 ease-[var(--ease-editorial)] " +
  "hover:tracking-[0.4em] disabled:pointer-events-none disabled:opacity-40 select-none";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-white px-7 py-4",
  ghost: "border border-ink/80 bg-sheet/80 text-ink px-7 py-4 hover:bg-ink hover:text-paper",
  quiet: "border border-line-strong bg-sheet text-ink px-4 py-2.5 hover:border-ink hover:bg-white",
};

function Inner({ children, variant }: { children: ReactNode; variant: Variant }) {
  return (
    <>
      {variant === "primary" && (
        // the white/20% overlay that slides up on hover (spec: Animated CTA Button)
        <span aria-hidden className="absolute inset-0 translate-y-full bg-white/20 transition-transform duration-700 ease-[var(--ease-editorial)] group-hover:translate-y-0" />
      )}
      <span className="relative z-10 inline-flex items-center gap-3">{children}</span>
    </>
  );
}

export function Button({ variant = "primary", className = "", children, ...rest }: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...rest}>
      <Inner variant={variant}>{children}</Inner>
    </button>
  );
}

export function ButtonLink({ variant = "primary", className = "", children, ...rest }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link className={`${base} ${variants[variant]} ${className}`} {...rest}>
      <Inner variant={variant}>{children}</Inner>
    </Link>
  );
}

export function ButtonA({ variant = "primary", className = "", children, ...rest }: ComponentProps<"a"> & { variant?: Variant }) {
  return (
    <a className={`${base} ${variants[variant]} ${className}`} {...rest}>
      <Inner variant={variant}>{children}</Inner>
    </a>
  );
}
