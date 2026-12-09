import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]",
        outline: "border-[#E2E8F0] bg-white text-[#475569]",
        secondary: "border-[#E2E8F0] bg-[#F1F5F9] text-[#0F172A]",
        brand: "border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]",
        info: "border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]",
        success: "border-[#BBF7D0] bg-[#F0FDF4] text-[#16A34A]",
        warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]",
        error: "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
