import { type Event, applyManual, t as tl } from "@toolbox/b-analysis-core";
import {
	Badge,
	Card,
	CategoryIcon,
	EventCard,
	Eyebrow,
	Pct,
	PredictionList,
	PriceChart,
	Term,
	formatDate,
	formatNumber,
	useLang,
	useT,
} from "@toolbox/b-analysis-ui";
import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ExpectedVsHappened } from "../components/ExpectedVsHappened";
import { MethodSignals } from "../components/MethodSignals";
import { PageBody, PageHeader, Section } from "../components/Page";
import { SourceList } from "../components/SourceList";
import { Loading, Muted, NotFound } from "../components/States";
import {
	copiesOf,
	estimateReaction,
	predictionsFor,
	sliceAround,
	uniqueEvents,
} from "../data/derive";
import {
	useAllEvents,
	useAllPredictions,
	useAllPrices,
	useIndex,
	useSignals,
} from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

export const EventPage = () => {
	const { id = "" } = useParams();
	const { lang } = useLang();
	const t = useAppT();
	const tr = useT();
	const navigate = useNavigate();
	const index = useIndex();
	const copies = useAllEvents();
	const predictions = useAllPredictions();

	const mine = useMemo(
		() => copiesOf(copies.data ?? [], id),
		[copies.data, id],
	);
	const raw = uniqueEvents(mine)[0];
	const event = raw ? applyManual(raw) : undefined;
	const prices = useAllPrices(event?.tickers ?? []);
	const byId = useMemo(
		() => new Map(uniqueEvents(copies.data ?? []).map((e) => [e.id, e])),
		[copies.data],
	);
	const signals = useSignals(event?.tickers[0]);

	if (copies.isPending || predictions.isPending) return <Loading />;
	if (!event) return <NotFound />;

	const primary = event.tickers[0] ?? "";
	const stock = index.data?.stocks.find((s) => s.ticker === primary);
	const currency = stock?.currency ?? "USD";
	const preds = predictionsFor(
		event,
		(predictions.data ?? []).filter((p) => event.tickers.includes(p.ticker)),
	);
	const px = prices.data?.[primary];
	const session = event.reaction?.sessionDate ?? event.date;

	return (
		<PageBody>
			<PageHeader
				eyebrow={
					<span className="inline-flex items-center gap-2">
						<CategoryIcon category={event.category} className="h-3.5 w-3.5" />
						{tr(`cat_${event.category}`)} ·{" "}
						{formatDate(event.date, lang, "long")}
						{event.timestamp && ` · ${event.timestamp.slice(11, 16)}`}
					</span>
				}
				title={tl(event.title, lang)}
				subtitle={
					<span className="flex flex-wrap items-center gap-2 text-base">
						{event.tickers.map((tk) => (
							<Link key={tk} to={`/stocks/${tk}?event=${event.id}`}>
								<Badge tone="neutral" className="text-sm font-bold">
									{tk}
								</Badge>
							</Link>
						))}
						{event.analysis && (
							<span className="text-sm">
								{t("analysedBy", {
									date: formatDate(event.analysis.at, lang),
									model: event.analysis.model,
								})}
							</span>
						)}
					</span>
				}
			/>

			<ExpectedVsHappened
				event={event}
				predictions={preds}
				currency={currency}
			/>

			<div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
				<div className="min-w-0 space-y-6">
					<EventCard
						event={{ ...event, sources: [] }}
						currency={currency}
						showExpectations={false}
					/>
					<Card className="space-y-3">
						<Eyebrow>{t("reasoningTitle")}</Eyebrow>
						<p className="text-[15px] leading-relaxed">
							{tl(event.reasoning, lang)}
						</p>
						{event.confoundedBy.length > 0 && (
							<div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
								<span className="text-muted">
									<Term id="confounded_event">{t("confoundedBy")}</Term>
								</span>
								{event.confoundedBy.map((cid) => (
									<Link
										key={cid}
										to={`/events/${cid}`}
										className="font-medium text-accent hover:underline"
									>
										{byId.get(cid)
											? tl((byId.get(cid) as Event).title, lang)
											: cid}
									</Link>
								))}
							</div>
						)}
					</Card>
				</div>
				<div className="min-w-0 space-y-6">
					<Card className="py-3" data-testid="sources">
						<Eyebrow className="pt-2">{t("sourcesTitle")}</Eyebrow>
						<SourceList sources={event.sources} />
					</Card>
					{px && (
						<Card className="space-y-3">
							<Eyebrow>{t("priceAround")}</Eyebrow>
							<PriceChart
								prices={sliceAround(px, session, 30, 30)}
								events={event.reaction ? [event] : []}
								selectedEventId={event.id}
								height={240}
								defaultShowVolume={false}
							/>
						</Card>
					)}
				</div>
			</div>

			{signals.data && (
				<Section
					title={t("methodsOnEvent")}
					right={
						<Link
							to="/methods"
							className="text-sm font-medium text-accent hover:underline"
						>
							{t("seeComparison")}
						</Link>
					}
				>
					<Card className="py-1" data-testid="event-methods">
						<MethodSignals
							signals={signals.data.signals.filter(
								(x) => x.eventId === event.id,
							)}
						/>
					</Card>
				</Section>
			)}

			<Section title={t("reactionsTitle")}>
				<Card className="overflow-x-auto p-0">
					<table className="w-full text-sm" data-testid="reactions">
						<thead>
							<tr className="border-b border-line text-xs text-muted">
								<th className="px-4 py-3 text-left font-medium">
									{t("colStock")}
								</th>
								<th className="px-4 py-3 text-left font-medium">
									<Term id="trading_session" />
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="abnormal_return">{tr("session1")}</Term>
								</th>
								<th className="px-4 py-3 text-right font-medium">
									{tr("session5")}
								</th>
								<th className="px-4 py-3 text-right font-medium">
									{tr("session20")}
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="car">CAR</Term>
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="z_score" />
								</th>
							</tr>
						</thead>
						<tbody>
							{event.tickers.map((tk) => {
								const own = mine.find((c) => c.ticker === tk)?.event.reaction;
								const est =
									!own && prices.data?.[tk]
										? estimateReaction(prices.data[tk], session)
										: undefined;
								const r = own ?? est;
								return (
									<tr
										key={tk}
										className="border-b border-line/60 last:border-0"
									>
										<td className="px-4 py-3">
											<Link
												to={`/stocks/${tk}?event=${event.id}`}
												className="font-bold hover:underline"
											>
												{tk}
											</Link>
											{est && (
												<span className="ml-2 text-xs text-muted">
													{t("reactionEstimate")}
												</span>
											)}
										</td>
										<td className="px-4 py-3 text-muted">
											{r ? formatDate(r.sessionDate, lang) : "–"}
										</td>
										{r ? (
											<>
												<td className="px-4 py-3 text-right">
													<Pct value={r.abnormal.d1} />
												</td>
												<td className="px-4 py-3 text-right">
													<Pct value={r.abnormal.d5} />
												</td>
												<td className="px-4 py-3 text-right">
													<Pct value={r.abnormal.d20} />
												</td>
												<td className="px-4 py-3 text-right">
													<Pct value={r.car} />
												</td>
												<td className="tabular px-4 py-3 text-right">
													{own ? formatNumber(own.zScore, lang) : "–"}
												</td>
											</>
										) : (
											<td
												colSpan={5}
												className="px-4 py-3 text-right text-muted"
											>
												{t("evhNoReaction")}
											</td>
										)}
									</tr>
								);
							})}
						</tbody>
					</table>
				</Card>
			</Section>

			<Section title={t("predictionsWindow")}>
				{preds.length ? (
					<Card className="py-0">
						<PredictionList
							predictions={preds}
							onSelect={(pid) => {
								const p = preds.find((x) => x.id === pid);
								if (p) navigate(`/stocks/${p.ticker}#predictions`);
							}}
						/>
					</Card>
				) : (
					<Muted>{t("evhNoPredictions")}</Muted>
				)}
			</Section>
		</PageBody>
	);
};
