import { type Event, t } from "@toolbox/b-analysis-core";
import { ChevronRight, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";
import { formatDate } from "../format";
import { useLang, useT } from "../primitives/LangProvider";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";
import { CategoryIcon } from "./CategoryIcon";
import { Sparkline } from "./Sparkline";

export type HeroTrendProps = {
	badge?: ReactNode;
	title: ReactNode;
	subtitle?: ReactNode;
	changePct?: number;
	sparkline: number[];
	events: Event[];
	onEventClick?: (eventId: string) => void;
	onSeeAll?: () => void;
	ctaLabel?: ReactNode;
	className?: string;
};

export const HeroTrend = ({
	badge,
	title,
	subtitle,
	changePct,
	sparkline,
	events,
	onEventClick,
	onSeeAll,
	ctaLabel,
	className,
}: HeroTrendProps) => {
	const { lang } = useLang();
	const tr = useT();
	return (
		<section
			className={cn(
				"relative overflow-hidden rounded-3xl bg-hero p-8 text-hero-fg shadow-pill md:p-10",
				className,
			)}
		>
			<div
				aria-hidden
				className="pointer-events-none absolute -right-24 -top-24 h-[480px] w-[640px] rounded-full bg-accent/25 blur-3xl"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute inset-x-0 bottom-0 h-40 opacity-40 [mask-image:linear-gradient(to_top,black,transparent)]"
			>
				<Sparkline
					values={sparkline}
					tone="light"
					className="h-full"
					fill={false}
				/>
			</div>
			<div className="relative grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
				<div className="max-w-xl">
					{badge && (
						<span className="inline-flex items-center gap-2 rounded-full border border-white/25 px-3 py-1.5 text-sm font-semibold">
							<Sparkles className="h-4 w-4" aria-hidden />
							{badge}
						</span>
					)}
					<h2 className="mt-5 text-5xl font-extrabold leading-[1.02] tracking-tight md:text-6xl">
						{title}
					</h2>
					{subtitle && (
						<p className="mt-4 text-lg font-medium text-white/80">{subtitle}</p>
					)}
					{changePct !== undefined && (
						<p className="mt-3 flex items-center gap-2 text-sm text-white/70">
							<Term id={changePct >= 0 ? "uptrend" : "downtrend"} />
							<Pct value={changePct} className="text-base" />
						</p>
					)}
					{onSeeAll && (
						<button
							type="button"
							onClick={onSeeAll}
							className="mt-6 inline-flex items-center gap-1 text-base font-semibold hover:underline"
						>
							{ctaLabel ?? tr("seeWholeTrend")}
							<ChevronRight className="h-4 w-4" aria-hidden />
						</button>
					)}
				</div>
				<div className="flex gap-3 overflow-x-auto scrollbar-none">
					{events.slice(0, 4).map((e) => (
						<div
							key={e.id}
							className="relative flex h-44 w-44 shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/10"
						>
							<span className="flex items-center justify-between text-white/70">
								<span className="grid h-8 w-8 place-items-center rounded-full bg-white/10">
									<CategoryIcon
										category={e.category}
										className="h-4 w-4 text-white"
									/>
								</span>
								<span className="text-xs font-medium">
									{formatDate(e.date, lang)}
								</span>
							</span>
							<button
								type="button"
								onClick={() => onEventClick?.(e.id)}
								className="line-clamp-3 text-left text-sm font-semibold leading-snug after:absolute after:inset-0 after:rounded-2xl"
							>
								{t(e.title, lang)}
							</button>
							{e.reaction && (
								<span className="relative z-10 flex items-center justify-between text-[11px] text-white/60">
									<Term id="abnormal_return">{tr("session1")}</Term>
									<Pct value={e.reaction.abnormal.d1} className="text-sm" />
								</span>
							)}
						</div>
					))}
				</div>
			</div>
		</section>
	);
};
