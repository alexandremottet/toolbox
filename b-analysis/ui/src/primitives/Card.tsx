import type { HTMLAttributes } from "react";
import { cn } from "../cn";

export type CardProps = HTMLAttributes<HTMLDivElement> & { padded?: boolean };

export const Card = ({ padded = true, className, ...rest }: CardProps) => (
	<div
		className={cn(
			"rounded-2xl border border-line bg-card shadow-soft",
			padded && "p-5",
			className,
		)}
		{...rest}
	/>
);
