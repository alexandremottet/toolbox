import { type Event, t as tl } from "@toolbox/b-analysis-core";
import { publisherStats } from "@toolbox/b-analysis-quant";
import {
	Badge,
	Card,
	Eyebrow,
	Money,
	Pct,
	PredictionList,
	PriceChart,
	PublisherStats,
	Term,
	formatDate,
	useLang,
} from "@toolbox/b-analysis-ui";
import { ArrowRight, Star } from "lucide-react";
import { useEffect, useMemo } from "react";
import {
	Link,
	useLocation,
	useNavigate,
	useParams,
	useSearchParams,
} from "react-router-dom";
import { EarningsTable } from "../components/EarningsTable";
import { EventRow } from "../components/EventRow";
import { ExpectedVsHappened } from "../components/ExpectedVsHappened";
import { PageBody, PageHeader, Rich, Section } from "../components/Page";
import { SourceList } from "../components/SourceList";
import { Loading, Muted, NotFound } from "../components/States";
import { StockMethods } from "../components/StockMethods";
import { absCar, predictionsFor, yearChange } from "../data/derive";
import {
	useEvents,
	useIndex,
	useMethods,
	usePredictions,
	usePrices,
	useStock,
	useTrends,
} from "../data/hooks";
import { useAppT } from "../i18n/useAppT";
import { useWatchlist } from "../lib/watchlist";

export const StockPage = () => {
	const { ticker = "" } = useParams();
	const { lang } = useLang();
	const t = useAppT();
	const navigate = useNavigate();
	const { hash } = useLocation();
	const [params, setParams] = useSearchParams();
	const stock = useStock(ticker);
	const index = useIndex();
	const events = useEvents(ticker);
	const predictions = usePredictions(ticker);
	const trends = useTrends(ticker);
	const prices = usePrices(ticker);
	const methods = useMethods();
	const watch = useWatchlist();

	const all = events.data ?? [];
	const preds = predictions.data ?? [];
	const charted = useMemo(() => all.filter((e) => e.reaction), [all]);
	const fallback = useMemo(
		() => [...charted].sort((a, b) => absCar(b) - absCar(a))[0],
		[charted],
	);
	const selectedId = params.get("event") ?? fallback?.id;
	const selected = all.find((e) => e.id === selectedId);
	const select = (id: string) => {
		const next = new URLSearchParams(params);
		next.set("event", id);
		setParams(next, { replace: true });
	};
	const selectAndShow = (id: string) => {
		select(id);
		document
			.getElementById("selected-event")
			?.scrollIntoView({ behavior: "smooth", block: "start" });
	};

	const publishers = useMemo(
		() =>
			publisherStats(preds).map((s) => ({
				publisher: s.publisher,
				n: s.n,
				hitRate: s.hitRate,
				baseline: s.baseline,
				edge: s.edge,
			})),
		[preds],
	);

	const ready =
		!stock.isPending &&
		!events.isPending &&
		!predictions.isPending &&
		!prices.isPending;
	useEffect(() => {
		if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
	}, [ready, hash]);

	if (!ready) return <Loading />;
	if (!stock.data) return <NotFound />;
	const s = stock.data;
	const px = prices.data ?? undefined;
	const last = px?.points[px.points.length - 1];
	const year = yearChange(px);
	const groups = (index.data?.groups ?? []).filter((g) =>
		g.members.includes(s.ticker),
	);
	const verdicts = (v: string) => preds.filter((p) => p.verdict === v).length;
	const watching = watch.has(s.ticker);

	return (
		<PageBody>
			<PageHeader
				eyebrow={`${s.exchange} · ${s.currency} · ${s.timezone}`}
				title={
					<span className="flex flex-wrap items-baseline gap-x-4">
						{s.ticker}
						<span className="text-2xl font-semibold text-muted md:text-3xl">
							{s.name}
						</span>
					</span>
				}
				subtitle={
					<span className="flex flex-wrap items-center gap-2 text-base">
						{s.analyzedFrom && (
							<span>
								{t("analysedFrom", { date: formatDate(s.analyzedFrom, lang) })}
							</span>
						)}
						{groups.map((g) => (
							<Link key={g.id} to={`/groups/${g.id}`}>
								<Badge tone="outline">{tl(g.name, lang)}</Badge>
							</Link>
						))}
					</span>
				}
				right={
					<div className="flex items-end gap-6">
						{last && (
							<div className="text-right">
								<p className="text-xs text-muted">
									<Term id="adjusted_price">{t("lastClose")}</Term>
								</p>
								<Money
									value={last.close}
									currency={s.currency}
									className="text-2xl font-bold"
								/>
								<p className="text-xs text-muted">
									{formatDate(last.date, lang)}
								</p>
							</div>
						)}
						{year && (
							<div className="text-right">
								<p className="text-xs text-muted">{t("oneYear")}</p>
								<Pct
									value={year.ret}
									{...(year.bench !== undefined && {
										vsIndex: year.ret - year.bench,
									})}
									className="text-2xl"
								/>
							</div>
						)}
						<button
							type="button"
							aria-pressed={watching}
							onClick={() => watch.toggle(s.ticker)}
							className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${watching ? "border-accent bg-accent/10 text-accent" : "border-line hover:border-fg/30"}`}
						>
							<Star
								className={`h-4 w-4 ${watching ? "fill-current" : ""}`}
								aria-hidden
							/>
							{t(watching ? "watching" : "watch")}
						</button>
					</div>
				}
			/>

			<Section
				title={t("priceTitle")}
				right={<p className="text-sm text-muted">{t("clickMarker")}</p>}
			>
				<Card>
					{px ? (
						<PriceChart
							prices={px}
							events={charted}
							trends={trends.data ?? []}
							selectedEventId={selected?.id}
							onMarkerClick={selectAndShow}
						/>
					) : (
						<Muted>
							<Rich text={t("noPrices", { ticker: s.ticker })} />
						</Muted>
					)}
				</Card>
				{(trends.data ?? []).length > 0 && (
					<div className="grid gap-3 md:grid-cols-3">
						{(trends.data ?? []).map((tr) => (
							<div
								key={tr.id}
								className="rounded-2xl border border-line bg-subtle/40 px-4 py-3"
							>
								<div className="flex items-center justify-between gap-2">
									<span className="text-xs text-muted">
										<Term
											id={tr.direction === "up" ? "uptrend" : "downtrend"}
										/>{" "}
										· {formatDate(tr.start, lang)} – {formatDate(tr.end, lang)}
									</span>
									<Pct value={tr.changePct} />
								</div>
								<p className="mt-1 text-sm leading-snug">
									{tl(tr.reason, lang)}
								</p>
							</div>
						))}
					</div>
				)}
			</Section>

			{selected && (
				<section
					id="selected-event"
					className="scroll-mt-24 space-y-4"
					data-testid="selected-event"
				>
					<div className="flex flex-wrap items-end justify-between gap-3">
						<div>
							<Eyebrow>{formatDate(selected.date, lang, "long")}</Eyebrow>
							<h2 className="mt-1 text-2xl font-bold tracking-tight">
								{tl(selected.title, lang)}
							</h2>
						</div>
						<Link
							to={`/events/${selected.id}`}
							className="inline-flex items-center gap-1.5 rounded-full bg-fg px-4 py-2 text-sm font-semibold text-bg"
						>
							{t("openEvent")}
							<ArrowRight className="h-4 w-4" aria-hidden />
						</Link>
					</div>
					<ExpectedVsHappened
						event={selected}
						predictions={predictionsFor(selected, preds)}
						currency={s.currency}
					/>
					<div className="grid gap-4 lg:grid-cols-2">
						<Card className="space-y-3">
							<Eyebrow>{t("reasoningTitle")}</Eyebrow>
							<p className="text-[15px] leading-relaxed text-fg/80">
								{tl(selected.summary, lang)}
							</p>
							<p className="text-[15px] leading-relaxed">
								{tl(selected.reasoning, lang)}
							</p>
						</Card>
						<Card className="py-3">
							<Eyebrow className="pt-2">{t("sourcesTitle")}</Eyebrow>
							<SourceList sources={selected.sources} compact />
						</Card>
					</div>
				</section>
			)}

			<EarningsSection
				events={all}
				currency={s.currency}
				onSelect={selectAndShow}
			/>

			{methods.data && <StockMethods summary={methods.data} ticker={ticker} />}

			<Section title={t("stockEventsTitle")}>
				<Card className="space-y-0.5 p-2">
					{[...all].reverse().map((e) => (
						<EventRow
							key={e.id}
							event={e}
							selected={e.id === selected?.id}
							onSelect={e.reaction ? selectAndShow : undefined}
						/>
					))}
				</Card>
			</Section>

			<Section
				id="predictions"
				title={t("predictionsTitle")}
				right={
					<span className="text-sm text-muted">
						{t("verdictSummary", {
							right: verdicts("right"),
							partly: verdicts("partly"),
							wrong: verdicts("wrong"),
						})}
					</span>
				}
				className="scroll-mt-24"
			>
				<Card className="py-0">
					{preds.length ? (
						<PredictionList
							predictions={[...preds].reverse()}
							onSelect={(id) => {
								const p = preds.find((x) => x.id === id);
								if (p?.eventId) navigate(`/events/${p.eventId}`);
							}}
						/>
					) : (
						<p className="py-6 text-center text-muted">{t("noPredictions")}</p>
					)}
				</Card>
			</Section>

			{publishers.length > 0 && (
				<Section title={t("publishersTitle")}>
					<Card>
						<PublisherStats rows={publishers} />
					</Card>
				</Section>
			)}
		</PageBody>
	);
};

const EarningsSection = ({
	events,
	currency,
	onSelect,
}: { events: Event[]; currency: string; onSelect: (id: string) => void }) => {
	const t = useAppT();
	const rows = events.filter(
		(e) =>
			e.reaction &&
			e.expectations.some((x) => x.kind === "eps" || x.kind === "revenue"),
	);
	if (rows.length === 0) return null;
	return (
		<Section title={t("earningsTitle")}>
			<Card className="overflow-x-auto p-0">
				<EarningsTable events={rows} currency={currency} onSelect={onSelect} />
			</Card>
		</Section>
	);
};
