import type { PricesFile, Stock } from "@toolbox/b-analysis-core";
import { Card, Pct, Sparkline, Term } from "@toolbox/b-analysis-ui";
import { Link } from "react-router-dom";
import { weekly, yearChange } from "../data/derive";
import { useAppT } from "../i18n/useAppT";

export const StockTile = ({
	stock,
	prices,
	events,
	predictions,
}: {
	stock: Stock;
	prices?: PricesFile;
	events: number;
	predictions?: number;
}) => {
	const t = useAppT();
	const year = yearChange(prices);
	return (
		<Link
			to={`/stocks/${stock.ticker}`}
			className="group block"
			data-testid={`stock-${stock.ticker}`}
		>
			<Card className="h-full space-y-4 transition group-hover:-translate-y-0.5 group-hover:shadow-pill">
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0">
						<p className="text-2xl font-extrabold tracking-tight">
							{stock.ticker}
						</p>
						<p className="truncate text-sm text-muted">{stock.name}</p>
					</div>
					{year && (
						<div className="text-right">
							<p className="text-xs text-muted">{t("oneYear")}</p>
							<Pct value={year.ret} className="text-lg" />
						</div>
					)}
				</div>
				<Sparkline
					values={weekly(prices?.points.map((p) => p.close) ?? [])}
					className="h-20"
				/>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
					<span>{stock.exchange}</span>
					<span>·</span>
					<span>{stock.currency}</span>
					<span>·</span>
					<span>
						<Term id="benchmark">{stock.benchmark}</Term>
					</span>
					<span className="ml-auto font-medium text-fg/80">
						{t("eventsCount", { n: events })}
						{predictions !== undefined &&
							` · ${t("predictionsCount", { n: predictions })}`}
					</span>
				</div>
			</Card>
		</Link>
	);
};
