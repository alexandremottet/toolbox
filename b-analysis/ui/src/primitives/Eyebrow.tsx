import type { ReactNode } from "react";
import { cn } from "../cn";

export const Eyebrow = ({
	children,
	className,
}: { children: ReactNode; className?: string }) => (
	<p
		className={cn(
			"text-xs font-semibold uppercase tracking-[0.08em] text-muted",
			className,
		)}
	>
		{children}
	</p>
);
