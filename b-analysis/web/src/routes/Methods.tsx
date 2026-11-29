import { useQueries } from "@tanstack/react-query";
import {
	METHOD_INFO,
	type MethodStats,
	type NewsFailure,
	REGIMES,
	type Rate,
	type Regime,
	type RegimeSpan,
	t as tl,
} from "@toolbox/b-analysis-core";
import {
	Badge,
	Card,
	FilterMenu,
	FilterTabs,
	Pct,
	Term,
	formatDate,
	formatPct,
	useLang,
} from "@toolbox/b-analysis-ui";
import { Info } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { MethodName } from "../components/MethodSignals";
import { PageBody, PageHeader, Rich, Section } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { useMethods } from "../data/hooks";
import { useDataSource } from "../data/source";
import { useAppT } from "../i18n/useAppT";

const REGIME_TONE: Record<Regime, string> = {
	normal: "bg-up/50",
	caution: "bg-warn/50",
	high: "bg-down/50",
	severe: "bg-down",
};

const pct0 = (x: number, lang: "en" | "fr") =>
	formatPct(x, lang, 0).replace("+", "");

const RateCell = ({ r }: { r: Rate }) => {
	const { lang } = useLang();
	if (r.n === 0) return <span className="text-muted">–</span>;
	return (
		<span className="tabular">
			<span className="font-semibold">{pct0(r.hitRate, lang)}</span>{" "}
			<span className="text-xs text-muted">
				[{pct0(r.ci[0], lang)}–{pct0(r.ci[1], lang)}] · n={r.n}
			</span>
		</span>
	);
};

const RegimeStrip = ({ spans }: { spans: RegimeSpan[] }) => {
	const { lang } = useLang();
	const t = useAppT();
	if (spans.length === 0) return null;
	const first = spans[0] as RegimeSpan;
	const last = spans[spans.length - 1] as RegimeSpan;
	const day = (d: string) =>
		Date.UTC(
			Number(d.slice(0, 4)),
			Number(d.slice(5, 7)) - 1,
			Number(d.slice(8, 10)),
		);
	const total = Math.max(1, day(last.to) - day(first.from));
	return (
		<div className="space-y-2">
			<div
				className="flex h-6 w-full overflow-hidden rounded-full bg-subtle"
				role="img"
				aria-label="regime"
			>
				{spans.map((s) => (
					<div
						key={s.from}
						title={`${formatDate(s.from, lang)} – ${formatDate(s.to, lang)}: ${t(`regime_${s.regime}`)} (${s.d25})`}
						className={REGIME_TONE[s.regime]}
						style={{
							width: `${(100 * Math.max(1, day(s.to) - day(s.from) + 86_400_000)) / total}%`,
						}}
					/>
				))}
			</div>
			<div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
				<span>{formatDate(first.from, lang)}</span>
				<span className="flex flex-wrap gap-3">
					{REGIMES.map((r) => (
						<span key={r} className="inline-flex items-center gap-1.5">
							<span className={`h-2.5 w-2.5 rounded-full ${REGIME_TONE[r]}`} />
							{t(`regime_${r}`)}
						</span>
					))}
				</span>
				<span>{formatDate(last.to, lang)}</span>
			</div>
		</div>
	);
};

const MethodRow = ({ s }: { s: MethodStats }) => {
	const { lang } = useLang();
	const t = useAppT();
	const info = METHOD_INFO[s.methodId];
	const start = s.methodId === "articles" ? t("startBefore") : t("startAfter");
	return (
		<tr
			className="border-b border-line/60 align-top last:border-0"
			data-testid={`method-${s.methodId}`}
		>
			<td className="px-4 py-3">
				<div className="font-semibold">
					<MethodName id={s.methodId} />
				</div>
				<div className="mt-0.5 max-w-xs text-xs text-muted">
					{tl(info.short, lang)}
				</div>
				<div className="mt-1 text-xs text-muted/80">
					{info.skill
						? t("fromSkill", { skill: info.skill })
						: s.methodId === "articles"
							? t("yourTechnique")
							: ""}
				</div>
			</td>
			<td className="px-4 py-3 text-xs text-muted">{start}</td>
			<td className="tabular px-4 py-3 text-right">
				{t("callsOf", { calls: s.opinions, signals: s.signals })}
				{s.pending > 0 && (
					<div className="text-xs text-muted">
						{t("pendingN", { n: s.pending })}
					</div>
				)}
			</td>
			<td className="px-4 py-3 text-right">
				{s.rate.n ? (
					<RateCell r={s.rate} />
				) : (
					<span className="text-muted">{t("noCalls")}</span>
				)}
			</td>
			<td className="tabular px-4 py-3 text-right">
				{s.rate.n ? pct0(s.rate.baseline, lang) : "–"}
			</td>
			<td className="tabular px-4 py-3 text-right">
				{s.rate.n ? (
					<span
						className={
							s.rate.edge > 0 ? "text-up" : s.rate.edge < 0 ? "text-down" : ""
						}
					>
						{formatPct(s.rate.edge, lang, 0)}
					</span>
				) : (
					"–"
				)}
			</td>
			<td className="px-4 py-3 text-right">
				{s.rate.n ? <Pct value={s.rate.meanAbnormal} /> : "–"}
			</td>
			<td className="tabular px-4 py-3 text-right text-xs">
				{s.headToHead
					? t("h2hLine", {
							n: s.headToHead.n,
							method: pct0(s.headToHead.method, lang),
							articles: pct0(s.headToHead.articles, lang),
						})
					: "–"}
			</td>
			<td className="px-4 py-3 text-right text-xs">
				{s.alpha ? (
					<div className="space-y-1">
						<Badge
							tone={
								s.alpha.status === "RESIDUAL_EDGE"
									? "up"
									: s.alpha.status === "INSUFFICIENT_EVIDENCE"
										? "outline"
										: s.alpha.status === "BASELINE_EXPLAINED"
											? "neutral"
											: "warn"
							}
						>
							{s.alpha.status}
						</Badge>
						<div className="tabular text-muted">
							{formatPct(s.alpha.alphaAnnual, lang)}
							{lang === "fr" ? "/an" : "/yr"} · t={s.alpha.tStat.toFixed(1)} ·
							R²=
							{s.alpha.r2.toFixed(2)}
						</div>
					</div>
				) : (
					"–"
				)}
			</td>
		</tr>
	);
};

const RegimeTable = ({ stats }: { stats: MethodStats[] }) => {
	const t = useAppT();
	const { lang } = useLang();
	const rows = stats.filter((s) => s.rate.n > 0);
	if (rows.length === 0) return null;
	return (
		<Card className="overflow-x-auto p-0">
			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-line text-xs text-muted">
						<th className="px-4 py-3 text-left font-medium">
							{t("colMethod")}
						</th>
						{REGIMES.map((r) => (
							<th key={r} className="px-4 py-3 text-right font-medium">
								{t(`regime_${r}`)}
							</th>
						))}
						<th className="px-4 py-3 text-right font-medium">
							<Term id="regime_mismatch" />
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((s) => (
						<tr
							key={s.methodId}
							className="border-b border-line/60 last:border-0"
						>
							<td className="px-4 py-3 font-semibold">
								{tl(METHOD_INFO[s.methodId].name, lang)}
							</td>
							{REGIMES.map((r) => {
								const x = s.byRegime[r];
								return (
									<td key={r} className="px-4 py-3 text-right">
										{x ? (
											<RateCell r={x} />
										) : (
											<span className="text-muted">–</span>
										)}
									</td>
								);
							})}
							<td className="tabular px-4 py-3 text-right text-xs text-muted">
								{s.postmortem
									? `${s.postmortem.regimeMismatch} / ${s.postmortem.falsePositive + s.postmortem.regimeMismatch}`
									: "–"}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</Card>
	);
};

const FailureList = ({ items }: { items: NewsFailure[] }) => {
	const t = useAppT();
	const { lang } = useLang();
	const shown = items.filter((f) => f.verdict !== "INSUFFICIENT_EVIDENCE");
	if (shown.length === 0) return <Muted>{t("newsFailuresNone")}</Muted>;
	return (
		<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
			{shown.map((f) => (
				<Card
					key={`${f.ticker}:${f.period}:${f.newsDirection}`}
					className="space-y-2"
				>
					<div className="flex items-baseline justify-between gap-2">
						<Link
							to={`/stocks/${f.ticker}`}
							className="text-lg font-extrabold hover:underline"
						>
							{f.ticker} · {f.period}
						</Link>
						<Badge tone={f.verdict === "CONFIRMED" ? "down" : "neutral"}>
							{f.actualReaction}
						</Badge>
					</div>
					<p className="text-sm text-muted">
						{t("clustersN", { n: f.n })} ·{" "}
						{f.newsDirection === "up" ? t("newsDirUp") : t("newsDirDown")} ·{" "}
						<Term id="drift_stat">drift</Term>{" "}
						<span className="tabular">
							{(f.driftStat ?? 0)
								.toFixed(2)
								.replace(".", lang === "fr" ? "," : ".")}
						</span>
					</p>
					<ul className="space-y-1 text-xs">
						{f.clusters.map((c) => (
							<li key={c.date} className="flex justify-between gap-2">
								<Link
									to={`/events/${c.eventIds[0]}`}
									className="hover:underline"
								>
									{formatDate(c.date, lang)}
								</Link>
								<span className="tabular text-muted">z3 {c.z3.toFixed(2)}</span>
							</li>
						))}
					</ul>
				</Card>
			))}
		</div>
	);
};

export const Methods = () => {
	const { lang } = useLang();
	const t = useAppT();
	const { reader } = useDataSource();
	const summary = useMethods();
	const [params, setParams] = useSearchParams();
	const scope = params.get("scope") ?? "ALL";
	const horizon = Number(params.get("h") ?? 20);
	const set = (k: string, v: string) => {
		const next = new URLSearchParams(params);
		next.set(k, v);
		setParams(next, { replace: true });
	};
	const tickers = summary.data?.tickers ?? [];
	const files = useQueries({
		queries: tickers.map((tk) => ({
			queryKey: ["signals", tk],
			queryFn: async () => (await reader.signals(tk)) ?? null,
		})),
	});

	if (summary.isPending) return <Loading />;
	const s = summary.data;
	if (!s) {
		return (
			<PageBody>
				<PageHeader title={t("methodsTitle")} subtitle={t("methodsSubtitle")} />
				<Muted>
					<Rich text={t("methodsEmpty")} />
				</Muted>
			</PageBody>
		);
	}
	const rows = s.stats.filter(
		(x) => x.ticker === scope && x.horizon === horizon,
	);
	const failures = files
		.flatMap((f) => f.data?.newsFailures ?? [])
		.filter((f) => scope === "ALL" || f.ticker === scope);
	const notes = s.notes.filter(
		(n) => scope === "ALL" || n.startsWith(`${scope}:`),
	);

	return (
		<PageBody wide>
			<PageHeader
				title={t("methodsTitle")}
				subtitle={t("methodsSubtitle")}
				right={
					<span className="text-sm text-muted">
						{t("methodsJudged", {
							date: formatDate(s.asOf, lang),
							benchmark: s.benchmark,
						})}
					</span>
				}
			/>
			<FilterTabs
				label={t("scope")}
				value={scope}
				onChange={(v) => set("scope", v)}
				tabs={[
					{ id: "ALL", label: t("allStocks") },
					...tickers.map((tk) => ({ id: tk, label: tk })),
				]}
				right={
					<FilterMenu<string>
						label={t("horizonLabel")}
						value={String(horizon)}
						onChange={(v) => set("h", v)}
						options={s.horizons.map((h) => ({
							id: String(h),
							label: t("sessions", { n: h }),
						}))}
					/>
				}
			/>
			<p className="flex items-center gap-2 text-sm text-muted">
				<Info className="h-4 w-4 shrink-0" aria-hidden />
				{t("sampleWarning")} <Term id="confidence_interval" iconOnly />
			</p>
			<Card className="overflow-x-auto p-0">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-line text-xs text-muted">
							<th className="px-4 py-3 text-left font-medium">
								{t("colMethod")}
							</th>
							<th className="px-4 py-3 text-left font-medium">
								{t("colStart")}
							</th>
							<th className="px-4 py-3 text-right font-medium">
								{t("colCalls")}
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="hit_rate">{t("colHitRate")}</Term>
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="base_rate">{t("colBaseRate")}</Term>
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="edge">{t("colEdge")}</Term>
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="abnormal_return">{t("colAbnormal")}</Term>
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="head_to_head">{t("colHeadToHead")}</Term>
							</th>
							<th className="px-4 py-3 text-right font-medium">
								<Term id="alpha">{t("colAlpha")}</Term>
							</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((x) => (
							<MethodRow key={x.methodId} s={x} />
						))}
					</tbody>
				</table>
			</Card>

			<Section
				title={
					<Term id="market_regime">
						{t("regimeTitle", { benchmark: s.benchmark })}
					</Term>
				}
			>
				<p className="text-sm text-muted">
					<Term id="distribution_day">
						{t("regimeNote", { benchmark: s.benchmark })}
					</Term>
				</p>
				<RegimeStrip spans={s.regime} />
			</Section>

			<Section title={t("byRegimeTitle")}>
				<RegimeTable stats={rows} />
			</Section>

			<Section
				title={<Term id="news_reaction_failure">{t("newsFailuresTitle")}</Term>}
			>
				<FailureList items={failures} />
			</Section>

			{notes.length > 0 && (
				<Section title={t("notesTitle")}>
					<ul className="list-disc space-y-1 pl-5 text-sm text-muted">
						{notes.map((n) => (
							<li key={n}>{n}</li>
						))}
					</ul>
				</Section>
			)}
		</PageBody>
	);
};
