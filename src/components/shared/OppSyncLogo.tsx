import * as React from "react";
import { cn } from "@/lib/utils";

interface OppSyncLogoProps {
  variant?: "full" | "compact" | "mono";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 24, text: "text-base" },
  md: { icon: 28, text: "text-lg" },
  lg: { icon: 34, text: "text-xl" },
} as const;

export function OppSyncLogo({
  variant = "full",
  size = "md",
  className,
}: OppSyncLogoProps) {
  const dims = SIZE_MAP[size];
  const isMono = variant === "mono";
  const ringId = React.useId();
  const swooshId = React.useId();

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={dims.icon}
        height={dims.icon}
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {!isMono && (
          <defs>
            <linearGradient
              id={ringId}
              x1="8"
              y1="38"
              x2="38"
              y2="10"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#4F46E5" />
              <stop offset="65%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#0EA5E9" />
            </linearGradient>
            <linearGradient
              id={swooshId}
              x1="6"
              y1="34"
              x2="40"
              y2="14"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
        )}
        <path
          d="M28.8 11.4C24.2 9.4 18.2 10.6 14.3 14.9C10.1 19.6 9.8 26.8 13.7 31.6C17.4 36.1 23.9 37.1 29.2 34.3C32.4 32.6 34.6 29.7 35.6 26.4"
          stroke={isMono ? "currentColor" : `url(#${ringId})`}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M8.5 29.5C13.8 30.8 22.8 26.8 30.5 20.5"
          stroke={isMono ? "currentColor" : `url(#${swooshId})`}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M25.2 19.6L38.2 14.2L31.4 26.8L29.6 21.8L25.2 19.6Z"
          fill={isMono ? "currentColor" : `url(#${swooshId})`}
        />
        <path
          d="M39.5 6.5L40.4 9.1L43 10L40.4 10.9L39.5 13.5L38.6 10.9L36 10L38.6 9.1L39.5 6.5Z"
          fill={isMono ? "currentColor" : "#4F46E5"}
        />
      </svg>

      {variant !== "compact" && (
        <span
          className={cn(
            "font-semibold tracking-tight leading-none",
            dims.text,
            isMono ? "text-current" : "text-[#0F172A]"
          )}
        >
          Opp
          <span className={isMono ? "text-current" : "text-[#4F46E5]"}>Sync</span>
        </span>
      )}
    </span>
  );
}
