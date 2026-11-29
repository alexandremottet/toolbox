import { type Event, type Lang, t as tl } from "@toolbox/b-analysis-core";
import {
	HeroTrend,
	type SpotlightItem,
	SpotlightRow,
	formatDate,
	formatPct,
	localeOf,
	useLang,
	useT,
} from "@toolbox/b-analysis-ui";
import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PageBody } from "../components/Page";
import { Loading } from "../components/States";
import { StockTile } from "../components/StockTile";
import {
	biggestMisses,
	biggestSurprises,
	closesAround,
	closesBetween,
	goodNewsPriceDown,
	heroTrend,
	missOf,
	mostWrongCalls,
	surpriseOf,
	trendEvents,
	uniqueEvents,
	weekly,
} from "../data/derive";
import {
	useAllEvents,
	useAllPredictions,
	useAllPrices,
	useAllTrends,
	useIndex,
} from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

const monthYear = (iso: string, lang: Lang) =>
	new Intl.DateTimeFormat(localeOf(lang), {
		month: "short",
		year: "numeric",
		timeZone: "UTC",
	}).format(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1));

const monthRange = (start: string, end: string, lang: Lang) => {
	if (start.slice(0, 4) !== end.slice(0, 4))
		return `${monthYear(start, lang)} – ${monthYear(end, lang)}`;
	const month = (iso: string) =>
		new Intl.DateTimeFormat(localeOf(lang), {
			month: "short",
			timeZone: "UTC",
		}).format(
			Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1),
		);
	return `${month(start)} – ${month(end)} ${start.slice(0, 4)}`;
};

export const Home = () => {
	const { lang } = useLang();
	const t = useAppT();
	const tr = useT();
	const navigate = useNavigate();
	const index = useIndex();
	const copies = useAllEvents();
	const predictions = useAllPredictions();
	const trends = useAllTrends();
	const prices = useAllPrices();

	const events = useMemo(() => uniqueEvents(copies.data ?? []), [copies.data]);
	const px = prices.data ?? {};
	const toEvent = (id: string) => navigate(`/events/${id}`);

	const rows = useMemo(() => {
		const eventItem = (
			e: Event,
			eyebrow: string,
			metric: "abnormal" | "car",
		): SpotlightItem => {
			const ticker = e.tickers[0] ?? "";
			const session = e.reaction?.sessionDate ?? e.date;
			return {
				id: e.id,
				eyebrow,
				title: tl(e.title, lang),
				ticker,
				subtitle: formatDate(session, lang),
				value:
					metric === "car"
						? (e.reaction?.car ?? 0)
						: (e.reaction?.abnormal.d1 ?? 0),
				...(metric === "car" && { metric: "car" as const }),
				series: closesAround(px[ticker], session, 10, 25),
			};
		};
		const pct = (v: number) => formatPct(Math.abs(v), lang, 0).replace("+", "");
		return [
			{
				key: "surprises",
				title: t("spotSurprises"),
				items: biggestSurprises(events).map((e) =>
					eventItem(
						e,
						t("eyebrowBeat", { pct: pct(surpriseOf(e) ?? 0) }),
						"abnormal",
					),
				),
			},
			{
				key: "misses",
				title: t("spotMisses"),
				items: biggestMisses(events).map((e) =>
					eventItem(
						e,
						t("eyebrowMiss", { pct: pct(missOf(e) ?? 0) }),
						"abnormal",
					),
				),
			},
			{
				key: "good-news",
				title: t("spotGoodNewsDown"),
				items: goodNewsPriceDown(events).map((e) =>
					eventItem(
						e,
						t("eyebrowGoodNews", { category: tr(`cat_${e.category}`) }),
						"car",
					),
				),
			},
			{
				key: "wrong-calls",
				title: t("spotWrongCalls"),
				items: mostWrongCalls(predictions.data ?? []).map(
					(p): SpotlightItem => ({
						id: `pred:${p.id}`,
						eyebrow: t("eyebrowWrong", { publisher: p.source.publisher }),
						title: tl(p.claim, lang),
						ticker: p.ticker,
						subtitle: formatDate(p.source.publishedAt, lang),
						value: p.outcome?.changePct ?? 0,
						metric: "total_return",
						series: closesBetween(
							px[p.ticker],
							p.source.publishedAt.slice(0, 10),
							p.outcome?.measuredAt ?? p.source.publishedAt.slice(0, 10),
						),
					}),
				),
			},
		].filter((r) => r.items.length > 0);
	}, [events, predictions.data, px, lang, t, tr]);

	if (copies.isPending || trends.isPending) return <Loading />;

	const hero = heroTrend(trends.data ?? []);
	const heroStock = index.data?.stocks.find((s) => s.ticker === hero?.ticker);
	const counts = new Map<string, number>();
	for (const c of copies.data ?? [])
		counts.set(c.ticker, (counts.get(c.ticker) ?? 0) + 1);

	return (
		<PageBody>
			{hero && (
				<HeroTrend
					badge={t("heroBadge")}
					title={
						<>
							{hero.ticker}
							<span className="mt-2 block text-2xl font-bold tracking-tight text-white/60 md:text-3xl">
								{monthRange(hero.start, hero.end, lang)}
							</span>
						</>
					}
					subtitle={tl(hero.reason, lang)}
					changePct={hero.changePct}
					sparkline={weekly(
						closesBetween(px[hero.ticker], hero.start, hero.end),
					)}
					events={trendEvents(hero, events)}
					onEventClick={toEvent}
					onSeeAll={() => navigate(`/stocks/${hero.ticker}`)}
					ctaLabel={heroStock ? `${t("seeAll")}: ${heroStock.name}` : undefined}
				/>
			)}

			{rows.map((row) => (
				<SpotlightRow
					key={row.key}
					title={row.title}
					items={row.items}
					onSelect={(id) => {
						const p = id.startsWith("pred:")
							? predictions.data?.find((x) => x.id === id.slice(5))
							: undefined;
						if (!p) toEvent(id);
						else if (p.eventId) toEvent(p.eventId);
						else navigate(`/stocks/${p.ticker}#predictions`);
					}}
				/>
			))}

			<section className="space-y-5">
				<div className="flex items-center justify-between">
					<h2 className="text-3xl font-bold tracking-tight">
						{t("homeStocks")}
					</h2>
					<Link
						to="/stocks"
						className="inline-flex items-center gap-1 text-sm font-semibold hover:underline"
					>
						{t("seeAll")}
						<ChevronRight className="h-4 w-4" aria-hidden />
					</Link>
				</div>
				<div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
					{(index.data?.stocks ?? []).map((s) => (
						<StockTile
							key={s.ticker}
							stock={s}
							prices={px[s.ticker]}
							events={counts.get(s.ticker) ?? 0}
						/>
					))}
				</div>
			</section>
		</PageBody>
	);
};
