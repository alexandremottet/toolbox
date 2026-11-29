import {
	METHOD_INFO,
	type MethodsSummary,
	t as tl,
} from "@toolbox/b-analysis-core";
import { Card, formatPct, useLang } from "@toolbox/b-analysis-ui";
import { Link } from "react-router-dom";
import { useAppT } from "../i18n/useAppT";
import { Section } from "./Page";

/** Compact per-method hit rates for one stock at 20 sessions, linking to the full comparison. */
export const StockMethods = ({
	summary,
	ticker,
}: { summary: MethodsSummary; ticker: string }) => {
	const { lang } = useLang();
	const t = useAppT();
	const rows = summary.stats.filter(
		(s) => s.ticker === ticker && s.horizon === 20 && s.rate.n > 0,
	);
	if (rows.length === 0) return null;
	const p = (x: number) => formatPct(x, lang, 0).replace("+", "");
	return (
		<Section
			title={t("methodsOnStock")}
			right={
				<Link
					to={`/methods?scope=${ticker}`}
					className="text-sm font-medium text-accent hover:underline"
				>
					{t("seeComparison")}
				</Link>
			}
		>
			<div
				className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
				data-testid="stock-methods"
			>
				{rows.map((s) => (
					<Card key={s.methodId} className="space-y-1">
						<div className="text-sm font-semibold">
							{tl(METHOD_INFO[s.methodId].name, lang)}
						</div>
						<div className="tabular text-2xl font-extrabold">
							{p(s.rate.hitRate)}
						</div>
						<div className="tabular text-xs text-muted">
							[{p(s.rate.ci[0])}–{p(s.rate.ci[1])}] · n={s.rate.n} ·{" "}
							{t("colBaseRate").toLowerCase()} {p(s.rate.baseline)}
						</div>
					</Card>
				))}
			</div>
		</Section>
	);
};
