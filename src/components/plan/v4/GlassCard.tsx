import { cn } from "@/lib/utils";
import { forwardRef, HTMLAttributes } from "react";
interface Props extends HTMLAttributes<HTMLDivElement> { glow?: "violet" | "cyan" | "pink" | "none"; intense?: boolean }
export const GlassCard = forwardRef<HTMLDivElement, Props>(({className,glow,intense,children,...rest},ref) => <div ref={ref} className={cn("rounded-lg border border-border bg-card/80",intense && "border-primary/25",className)} {...rest}>{children}</div>);
GlassCard.displayName="GlassCard";
