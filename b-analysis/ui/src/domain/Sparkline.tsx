import { useId } from "react";
import { cn } from "../cn";

export type SparklineProps = {
	values: number[];
	tone?: "up" | "down" | "accent" | "light";
	className?: string;
	fill?: boolean;
};

const stroke = {
	up: "stroke-up",
	down: "stroke-down",
	accent: "stroke-accent",
	light: "stroke-white",
} as const;
const stop = {
	up: "text-up",
	down: "text-down",
	accent: "text-accent",
	light: "text-white",
} as const;

export const sparkPath = (values: number[], w = 100, h = 32): string => {
	if (values.length < 2) return "";
	const min = Math.min(...values);
	const max = Math.max(...values);
	const span = max - min || 1;
	return values
		.map((v, i) => {
			const x = (i / (values.length - 1)) * w;
			const y = h - ((v - min) / span) * (h - 2) - 1;
			return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
		})
		.join(" ");
};

export const Sparkline = ({
	values,
	tone,
	className,
	fill = true,
}: SparklineProps) => {
	const id = useId();
	const first = values[0] ?? 0;
	const last = values[values.length - 1] ?? 0;
	const t = tone ?? (last >= first ? "up" : "down");
	const path = sparkPath(values);
	return (
		<svg
			viewBox="0 0 100 32"
			preserveAspectRatio="none"
			className={cn("h-10 w-full overflow-visible", className)}
			aria-hidden="true"
		>
			{fill && path && (
				<>
					<defs>
						<linearGradient
							id={id}
							x1="0"
							y1="0"
							x2="0"
							y2="1"
							className={stop[t]}
						>
							<stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
							<stop offset="100%" stopColor="currentColor" stopOpacity="0" />
						</linearGradient>
					</defs>
					<path d={`${path} L100,32 L0,32 Z`} fill={`url(#${id})`} />
				</>
			)}
			<path
				d={path}
				fill="none"
				strokeWidth={1.75}
				strokeLinejoin="round"
				strokeLinecap="round"
				vectorEffect="non-scaling-stroke"
				className={stroke[t]}
			/>
		</svg>
	);
};
