import type { TermId } from "@toolbox/b-analysis-core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { cn } from "../cn";
import { Eyebrow } from "../primitives/Eyebrow";
import { useT } from "../primitives/LangProvider";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";
import { Sparkline } from "./Sparkline";

export type SpotlightItem = {
	id: string;
	eyebrow: ReactNode;
	title: ReactNode;
	ticker: string;
	subtitle?: ReactNode;
	value: number;
	metric?: TermId;
	series: number[];
};

export type SpotlightCardProps = {
	item: SpotlightItem;
	onSelect?: (id: string) => void;
};

export const SpotlightCard = ({ item, onSelect }: SpotlightCardProps) => (
	<article className="w-[min(420px,80vw)] shrink-0 snap-start">
		<button
			type="button"
			onClick={() => onSelect?.(item.id)}
			className="group w-full text-left"
		>
			<Eyebrow>{item.eyebrow}</Eyebrow>
			<h3 className="mt-2 truncate text-2xl font-bold tracking-tight group-hover:underline">
				{item.title}
			</h3>
			<p className="mt-1 text-base text-muted">
				<span className="font-semibold text-fg/70">{item.ticker}</span>
				{item.subtitle && <> · {item.subtitle}</>}
			</p>
		</button>
		<div className="mt-4 rounded-2xl border border-line bg-subtle/60 p-5 shadow-soft">
			<div className="flex items-baseline justify-between">
				<span className="text-xs text-muted">
					<Term id={item.metric ?? "abnormal_return"} />
				</span>
				<Pct value={item.value} className="text-2xl" />
			</div>
			<Sparkline values={item.series} className="mt-4 h-28" />
		</div>
	</article>
);

export type SpotlightRowProps = {
	title: ReactNode;
	items: SpotlightItem[];
	onSelect?: (id: string) => void;
	className?: string;
};

export const SpotlightRow = ({
	title,
	items,
	onSelect,
	className,
}: SpotlightRowProps) => {
	const tr = useT();
	const track = useRef<HTMLDivElement>(null);
	const scroll = (dir: 1 | -1) =>
		track.current?.scrollBy?.({
			left: dir * track.current.clientWidth * 0.8,
			behavior: "smooth",
		});
	const nav =
		"grid h-9 w-9 place-items-center rounded-full border border-line bg-card hover:bg-subtle";
	return (
		<section className={cn("min-w-0", className)}>
			<div className="mb-5 flex items-center justify-between">
				<h2 className="text-3xl font-bold tracking-tight">{title}</h2>
				<div className="flex gap-2">
					<button
						type="button"
						aria-label={tr("previous")}
						onClick={() => scroll(-1)}
						className={nav}
					>
						<ChevronLeft className="h-4 w-4" />
					</button>
					<button
						type="button"
						aria-label={tr("next")}
						onClick={() => scroll(1)}
						className={nav}
					>
						<ChevronRight className="h-4 w-4" />
					</button>
				</div>
			</div>
			<div
				ref={track}
				className="flex snap-x gap-6 overflow-x-auto pb-2 scrollbar-none"
			>
				{items.map((item) => (
					<SpotlightCard
						key={item.id}
						item={item}
						{...(onSelect && { onSelect })}
					/>
				))}
			</div>
		</section>
	);
};
