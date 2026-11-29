import { cn } from "../cn";
import type { BandRect } from "./chartTheme";

export const Bands = ({ rects }: { rects: BandRect[] }) => (
	<>
		{rects.map((r) => (
			<div
				key={r.key}
				aria-hidden
				style={{ left: r.left, width: r.width }}
				className={cn(
					"pointer-events-none absolute bottom-7 top-0 z-[1]",
					r.direction === "up" ? "bg-up/[0.07]" : "bg-down/[0.07]",
				)}
			/>
		))}
	</>
);
