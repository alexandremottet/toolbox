import type { ReactNode } from "react";
import { cn } from "../cn";

export type BadgeTone =
	| "neutral"
	| "up"
	| "down"
	| "warn"
	| "accent"
	| "outline";

const tones: Record<BadgeTone, string> = {
	neutral: "bg-subtle text-fg",
	up: "bg-up/10 text-up",
	down: "bg-down/10 text-down",
	warn: "bg-warn/15 text-warn",
	accent: "bg-accent/10 text-accent",
	outline: "border border-line text-muted",
};

export type BadgeProps = {
	tone?: BadgeTone;
	children: ReactNode;
	className?: string;
};

export const Badge = ({
	tone = "neutral",
	children,
	className,
}: BadgeProps) => (
	<span
		className={cn(
			"inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
			tones[tone],
			className,
		)}
	>
		{children}
	</span>
);
