import { type Event, type Prediction, t as tl } from "@toolbox/b-analysis-core";
import {
	Card,
	ExpectationTable,
	Eyebrow,
	Pct,
	Term,
	VerdictBadge,
	formatNumber,
	formatPct,
	useLang,
} from "@toolbox/b-analysis-ui";
import {
	ArrowDownRight,
	ArrowUpRight,
	Check,
	Clock,
	Minus,
	X,
} from "lucide-react";
import type { ReactNode } from "react";
import { agreement } from "../data/derive";
import { useAppT } from "../i18n/useAppT";
import { DirectionBadge } from "./Direction";

const Big = ({
	label,
	children,
}: { label: ReactNode; children: ReactNode }) => (
	<div className="rounded-2xl bg-subtle/70 px-4 py-3">
		<div className="text-xs text-muted">{label}</div>
		<div className="mt-1 text-2xl">{children}</div>
	</div>
);

export const PredictionMiniList = ({
	predictions,
}: { predictions: Prediction[] }) => {
	const { lang } = useLang();
	return (
		<ul className="space-y-2">
			{predictions.map((p) => (
				<li
					key={p.id}
					className="flex items-start gap-3 rounded-xl border border-line px-3 py-2.5"
				>
					{p.direction === "up" ? (
						<ArrowUpRight
							className="mt-0.5 h-4 w-4 shrink-0 text-up"
							aria-hidden
						/>
					) : (
						<ArrowDownRight
							className="mt-0.5 h-4 w-4 shrink-0 text-down"
							aria-hidden
						/>
					)}
					<div className="min-w-0 flex-1">
						<p className="text-sm font-medium leading-snug">
							{tl(p.claim, lang)}
						</p>
						<p className="mt-0.5 text-xs text-muted">
							{p.source.publisher}
							{p.outcome && (
								<>
									{" · "}
									<Pct value={p.outcome.changePct} className="text-xs" />
								</>
							)}
						</p>
					</div>
					<VerdictBadge verdict={p.verdict} />
				</li>
			))}
		</ul>
	);
};

export const Agreement = ({ event }: { event: Event }) => {
	const t = useAppT();
	const a = agreement(event);
	if (!event.reaction)
		return (
			<p className="flex items-center gap-2 text-sm text-muted">
				<Clock className="h-4 w-4" aria-hidden />
				{t(
					event.date > new Date().toISOString().slice(0, 10)
						? "evhPending"
						: "evhNoReaction",
				)}
			</p>
		);
	const map = {
		match: { icon: Check, cls: "bg-up/10 text-up", key: "evhMatch" },
		mismatch: { icon: X, cls: "bg-down/10 text-down", key: "evhMismatch" },
		flat: { icon: Minus, cls: "bg-subtle text-muted", key: "evhFlat" },
		none: { icon: Minus, cls: "bg-subtle text-muted", key: "evhFlat" },
	} as const;
	const { icon: Icon, cls, key } = map[a];
	return (
		<p
			className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${cls}`}
			data-agreement={a}
		>
			<Icon className="h-4 w-4 shrink-0" aria-hidden />
			{t(key)}
		</p>
	);
};

export const ExpectedVsHappened = ({
	event,
	predictions,
	currency = "USD",
	footer,
}: {
	event: Event;
	predictions: Prediction[];
	currency?: string;
	footer?: ReactNode;
}) => {
	const t = useAppT();
	const { lang } = useLang();
	const r = event.reaction;
	return (
		<Card
			className="grid gap-0 p-0 lg:grid-cols-2"
			data-testid="expected-vs-happened"
		>
			<div className="space-y-5 border-b border-line p-6 lg:border-b-0 lg:border-r">
				<Eyebrow>{t("evhExpected")}</Eyebrow>
				<div className="flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted">{t("evhReading")}</span>
					<DirectionBadge direction={event.expectedImpact} />
					<span className="text-xs text-muted">
						{t("confidence", {
							pct: formatPct(event.confidence, lang, 0).replace("+", ""),
						})}
					</span>
				</div>
				{event.expectations.length > 0 && (
					<div className="space-y-2">
						<p className="text-sm font-semibold">
							<Term id="consensus">{t("evhConsensus")}</Term>
						</p>
						<ExpectationTable
							expectations={event.expectations}
							currency={currency}
						/>
					</div>
				)}
				<div className="space-y-2">
					<p className="text-sm font-semibold">{t("evhPredictions")}</p>
					{predictions.length ? (
						<PredictionMiniList predictions={predictions} />
					) : (
						<p className="text-sm text-muted">{t("evhNoPredictions")}</p>
					)}
				</div>
			</div>
			<div className="space-y-5 p-6">
				<Eyebrow>{t("evhHappened")}</Eyebrow>
				{r ? (
					<div className="grid grid-cols-2 gap-3">
						<Big label={<Term id="abnormal_return" />}>
							<Pct value={r.abnormal.d1} />
						</Big>
						<Big label={<Term id="car" />}>
							<Pct value={r.car} />
						</Big>
						<Big label={<Term id="z_score" />}>
							<span className="tabular font-semibold">
								{formatNumber(r.zScore, lang)}
							</span>
						</Big>
						<Big label={<Term id="volume_ratio" />}>
							<span className="tabular font-semibold">
								×{formatNumber(r.volumeRatio, lang)}
							</span>
						</Big>
					</div>
				) : null}
				<Agreement event={event} />
				{r && (
					<p className="text-xs text-muted">
						<Term id="trading_session" /> {r.sessionDate} ·{" "}
						<Term id="benchmark" /> {r.benchmark}
						{event.confounded && (
							<>
								{" · "}
								<Term id="confounded_event" className="text-warn" />
							</>
						)}
					</p>
				)}
				{footer}
			</div>
		</Card>
	);
};
