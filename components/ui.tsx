"use client";

import { useEffect, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Card({
  children,
  className,
  padded = true,
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        padded && "p-5",
        className,
      )}
    >
      {children}
    </section>
  );
}

const STAT_TONES: Record<string, { wrap: string; icon: string; value: string; label: string }> = {
  emerald: { wrap: "border-emerald-100 bg-emerald-50", icon: "bg-emerald-600", value: "text-emerald-950", label: "text-emerald-800" },
  blue: { wrap: "border-sky-100 bg-sky-50", icon: "bg-sky-600", value: "text-sky-950", label: "text-sky-800" },
  amber: { wrap: "border-amber-100 bg-amber-50", icon: "bg-amber-500", value: "text-amber-950", label: "text-amber-800" },
  rose: { wrap: "border-rose-100 bg-rose-50", icon: "bg-rose-600", value: "text-rose-950", label: "text-rose-800" },
  violet: { wrap: "border-violet-100 bg-violet-50", icon: "bg-violet-600", value: "text-violet-950", label: "text-violet-800" },
  slate: { wrap: "border-slate-200 bg-slate-50", icon: "bg-slate-600", value: "text-slate-900", label: "text-slate-700" },
  teal: { wrap: "border-teal-100 bg-teal-50", icon: "bg-teal-600", value: "text-teal-950", label: "text-teal-800" },
  indigo: { wrap: "border-indigo-100 bg-indigo-50", icon: "bg-indigo-600", value: "text-indigo-950", label: "text-indigo-800" },
};

export function StatCard({
  label,
  value,
  icon,
  tone = "emerald",
  hint,
  small,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  tone?: keyof typeof STAT_TONES;
  hint?: string;
  small?: boolean;
}) {
  const t = STAT_TONES[tone] ?? STAT_TONES.emerald;
  return (
    <div className={cn("rounded-2xl border p-4", t.wrap)}>
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-xs font-medium leading-snug", t.label)}>{label}</p>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white", t.icon)}>
          <Icon name={icon} size={16} />
        </span>
      </div>
      <p className={cn("mt-2 font-bold tabular-nums", small ? "text-xl" : "text-2xl", t.value)}>
        {value}
      </p>
      {hint ? <p className={cn("mt-0.5 text-[11px]", t.label)}>{hint}</p> : null}
    </div>
  );
}

export type BadgeTone =
  | "green"
  | "amber"
  | "red"
  | "blue"
  | "violet"
  | "slate"
  | "indigo"
  | "sky"
  | "orange";

const BADGE_TONES: Record<BadgeTone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  sky: "bg-sky-100 text-sky-800 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function Badge({
  children,
  tone = "slate",
  dot,
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1",
        BADGE_TONES[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export function buttonClass({
  variant = "primary",
  size = "md",
}: {
  variant?: "primary" | "secondary" | "danger" | "ghost" | "soft";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
    secondary: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-sm",
    ghost: "text-slate-600 hover:bg-slate-100",
    soft: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 ring-1 ring-emerald-200",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-10 px-4 text-sm gap-2",
    lg: "h-12 px-5 text-sm gap-2",
  };
  return cn(
    "inline-flex items-center justify-center rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    sizes[size],
  );
}

export function Button({
  variant = "primary",
  size = "md",
  icon,
  children,
  className,
  ...props
}: {
  variant?: "primary" | "secondary" | "danger" | "ghost" | "soft";
  size?: "sm" | "md" | "lg";
  icon?: IconName;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={cn(buttonClass({ variant, size }), className)} {...props}>
      {icon ? <Icon name={icon} size={size === "sm" ? 14 : 16} /> : null}
      {children}
    </button>
  );
}

export function PageHeader({
  icon,
  title,
  description,
  actions,
  badge,
}: {
  icon: IconName;
  title: string;
  description: string;
  actions?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
          <Icon name={icon} size={22} />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
            {badge}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Field({
  label,
  required,
  hint,
  children,
  className,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
        {label}
        {required ? <span className="text-rose-500">*</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-500">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50";

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(inputClass, "pr-8", props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputClass, "min-h-20", props.className)} />;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: "max-w-md", md: "max-w-2xl", lg: "max-w-4xl", xl: "max-w-6xl" };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "my-4 w-full rounded-2xl bg-white shadow-2xl",
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({
  icon = "info",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon name={icon} size={22} />
      </span>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="max-w-sm text-xs text-slate-500">{description}</p>
      {action}
    </div>
  );
}

export function Pagination({
  page,
  perPage,
  total,
  onPage,
  onPerPage,
}: {
  page: number;
  perPage: number;
  total: number;
  onPage: (page: number) => void;
  onPerPage?: (perPage: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * perPage + 1;
  const end = Math.min(page * perPage, total);
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span>
          Menampilkan <strong className="tabular-nums">{start}</strong>–
          <strong className="tabular-nums">{end}</strong> dari{" "}
          <strong className="tabular-nums">{total}</strong> data
        </span>
        {onPerPage ? (
          <select
            aria-label="Data per halaman"
            value={perPage}
            onChange={(e) => onPerPage(Number(e.target.value))}
            className="rounded-md border border-slate-300 bg-white px-1.5 py-1 text-xs"
          >
            {[5, 10, 25, 50].map((n) => (
              <option key={n} value={n}>
                {n} / halaman
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(Math.max(1, page - 1))}
          disabled={page <= 1}
          aria-label="Halaman sebelumnya"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 disabled:opacity-40"
        >
          <Icon name="chevronLeft" size={14} />
        </button>
        <span className="px-2 tabular-nums">
          {page} / {lastPage}
        </span>
        <button
          type="button"
          onClick={() => onPage(Math.min(lastPage, page + 1))}
          disabled={page >= lastPage}
          aria-label="Halaman berikutnya"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 disabled:opacity-40"
        >
          <Icon name="chevronRight" size={14} />
        </button>
      </div>
    </div>
  );
}

export function Tabs({
  items,
  active,
  onChange,
}: {
  items: Array<{ key: string; label: string; count?: number }>;
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-slate-200">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          className={cn(
            "-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition-colors",
            active === item.key
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-800",
          )}
        >
          {item.label}
          {typeof item.count === "number" ? (
            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
              {item.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    info: "border-sky-200 bg-sky-50 text-sky-800",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  };
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-xs", tones[tone])}>
      <Icon
        name={tone === "warning" || tone === "danger" ? "warning" : "info"}
        size={16}
        className="mt-0.5 shrink-0"
      />
      <div className="flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cn(title && "mt-0.5", "leading-relaxed")}>{children}</div>
      </div>
      {action}
    </div>
  );
}

export function Spinner({ label = "Memuat data…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-emerald-600" />
      {label}
    </div>
  );
}

export function Toast({ message, tone = "success" }: { message: string; tone?: "success" | "error" }) {
  return (
    <div
      role="status"
      className={cn(
        "fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-lg sm:bottom-6",
        tone === "success" ? "bg-emerald-700" : "bg-rose-700",
      )}
    >
      {message}
    </div>
  );
}
