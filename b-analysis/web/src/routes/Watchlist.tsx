import { PageBody, PageHeader } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { StockTile } from "../components/StockTile";
import { useAllEvents, useAllPrices, useIndex } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";
import { useWatchlist } from "../lib/watchlist";

export const Watchlist = () => {
	const t = useAppT();
	const index = useIndex();
	const events = useAllEvents();
	const prices = useAllPrices();
	const { list } = useWatchlist();
	if (events.isPending) return <Loading />;
	const stocks = (index.data?.stocks ?? []).filter((s) =>
		list.includes(s.ticker),
	);
	return (
		<PageBody>
			<PageHeader
				title={t("watchlistTitle")}
				subtitle={t("watchlistSubtitle")}
			/>
			{stocks.length === 0 ? (
				<Muted>{t("watchlistEmpty")}</Muted>
			) : (
				<div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
					{stocks.map((s) => (
						<StockTile
							key={s.ticker}
							stock={s}
							prices={prices.data?.[s.ticker]}
							events={
								(events.data ?? []).filter((c) => c.ticker === s.ticker).length
							}
						/>
					))}
				</div>
			)}
		</PageBody>
	);
};
