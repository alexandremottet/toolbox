import { type Event, applyManual, t } from "@toolbox/b-analysis-core";
import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";
import { formatDate, formatNumber } from "../format";
import { Badge } from "../primitives/Badge";
import { Card } from "../primitives/Card";
import { Eyebrow } from "../primitives/Eyebrow";
import { useLang, useT } from "../primitives/LangProvider";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";
import { CategoryIcon } from "./CategoryIcon";
import { ExpectationTable } from "./ExpectationTable";

export type EventCardProps = {
	event: Event;
	currency?: string;
	selected?: boolean;
	showExpectations?: boolean;
	onSelect?: (eventId: string) => void;
	className?: string;
};

const Stat = ({
	label,
	children,
}: { label: ReactNode; children: ReactNode }) => (
	<div className="rounded-xl bg-subtle/70 px-3 py-2">
		<div className="text-xs text-muted">{label}</div>
		<div className="mt-0.5 text-base">{children}</div>
	</div>
);

export const EventCard = ({
	event: raw,
	currency = "USD",
	selected,
	showExpectations = true,
	onSelect,
	className,
}: EventCardProps) => {
	const { lang } = useLang();
	const tr = useT();
	const event = applyManual(raw);
	const r = event.reaction;
	const horizons = [
		["d1", "session1"],
		["d5", "session5"],
		["d20", "session20"],
	] as const;

	return (
		<Card
			className={cn("space-y-4", selected && "ring-2 ring-accent", className)}
		>
			<header className="flex items-start gap-3">
				<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-subtle">
					<CategoryIcon category={event.category} className="h-5 w-5" />
				</span>
				<div className="min-w-0 flex-1">
					<Eyebrow>
						{tr(`cat_${event.category}`)} ·{" "}
						{formatDate(event.date, lang, "long")}
					</Eyebrow>
					<h3 className="mt-1 text-lg font-bold leading-snug">
						{onSelect ? (
							<button
								type="button"
								onClick={() => onSelect(event.id)}
								className="text-left hover:underline"
							>
								{t(event.title, lang)}
							</button>
						) : (
							t(event.title, lang)
						)}
					</h3>
				</div>
				{event.confounded && (
					<Badge tone="warn">
						<Term id="confounded_event">{tr("confounded")}</Term>
					</Badge>
				)}
			</header>

			<p className="text-[15px] leading-relaxed text-fg/80">
				{t(event.summary, lang)}
			</p>

			{r && (
				<div className="space-y-2">
					<div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-center gap-x-4 gap-y-1.5 text-sm">
						<span />
						{horizons.map(([, label]) => (
							<span key={label} className="text-right text-xs text-muted">
								{tr(label)}
							</span>
						))}
						<span className="text-xs text-muted">
							<Term id="total_return">{tr("return")}</Term>
						</span>
						{horizons.map(([k]) => (
							<span key={k} className="text-right">
								<Pct value={r.ret[k]} />
							</span>
						))}
						<span className="text-xs text-muted">
							<Term id="abnormal_return" />
						</span>
						{horizons.map(([k]) => (
							<span key={k} className="text-right">
								<Pct value={r.abnormal[k]} />
							</span>
						))}
					</div>
					<div className="grid grid-cols-3 gap-2">
						<Stat label={<Term id="car" />}>
							<Pct value={r.car} />
						</Stat>
						<Stat label={<Term id="z_score" />}>
							<span className="tabular font-semibold">
								{formatNumber(r.zScore, lang)}
							</span>
						</Stat>
						<Stat label={<Term id="volume_ratio" />}>
							<span className="tabular font-semibold">
								×{formatNumber(r.volumeRatio, lang)}
							</span>
						</Stat>
					</div>
				</div>
			)}

			{showExpectations && event.expectations.length > 0 && (
				<ExpectationTable
					expectations={event.expectations}
					currency={currency}
				/>
			)}

			{event.sources.length > 0 && (
				<div>
					<Eyebrow className="mb-2">{tr("sources")}</Eyebrow>
					<ul className="space-y-1.5 text-sm">
						{event.sources.map((s) => (
							<li key={s.url} className="flex items-center gap-2">
								<a
									href={s.url}
									target="_blank"
									rel="noreferrer"
									className="inline-flex min-w-0 items-center gap-1.5 hover:underline"
								>
									<span className="shrink-0 font-medium">{s.publisher}</span>
									<span className="truncate text-muted">{s.title}</span>
									<ExternalLink
										className="h-3 w-3 shrink-0 text-muted"
										aria-hidden
									/>
								</a>
								{s.kind === "sec_filing" && (
									<Badge tone="outline">
										<Term id="filing">8-K</Term>
									</Badge>
								)}
							</li>
						))}
					</ul>
				</div>
			)}
		</Card>
	);
};
