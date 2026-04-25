import * as React from "react";

import { cn } from "@/lib/utils";

const badgeStyles = {
  neutral: "bg-slate-700/60 text-slate-200",
  healthy: "bg-emerald-500/20 text-emerald-300",
  watch: "bg-amber-400/20 text-amber-300",
  critical: "bg-rose-500/20 text-rose-300"
} as const;

type BadgeTone = keyof typeof badgeStyles;

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
        badgeStyles[tone],
        className
      )}
      {...props}
    />
  );
}
