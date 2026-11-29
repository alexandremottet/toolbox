import { PageBody, PageHeader } from "../components/Page";
import { Loading } from "../components/States";
import { StockTile } from "../components/StockTile";
import {
	useAllEvents,
	useAllPredictions,
	useAllPrices,
	useIndex,
} from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

export const Stocks = () => {
	const t = useAppT();
	const index = useIndex();
	const events = useAllEvents();
	const predictions = useAllPredictions();
	const prices = useAllPrices();
	if (events.isPending || prices.isPending) return <Loading />;
	const count = (ticker: string) =>
		(events.data ?? []).filter((c) => c.ticker === ticker).length;
	const preds = (ticker: string) =>
		(predictions.data ?? []).filter((p) => p.ticker === ticker).length;
	return (
		<PageBody>
			<PageHeader title={t("stocksTitle")} subtitle={t("stocksSubtitle")} />
			<div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
				{(index.data?.stocks ?? []).map((s) => (
					<StockTile
						key={s.ticker}
						stock={s}
						prices={prices.data?.[s.ticker]}
						events={count(s.ticker)}
						predictions={preds(s.ticker)}
					/>
				))}
			</div>
		</PageBody>
	);
};
