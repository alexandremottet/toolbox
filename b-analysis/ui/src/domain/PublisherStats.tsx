import { cn } from "../cn";
import { formatPct } from "../format";
import { useLang, useT } from "../primitives/LangProvider";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";

export type PublisherStatRow = {
	publisher: string;
	n: number;
	hitRate: number;
	baseline: number;
	edge?: number;
};

export type PublisherStatsProps = {
	rows: PublisherStatRow[];
	className?: string;
};

export const PublisherStats = ({ rows, className }: PublisherStatsProps) => {
	const { lang } = useLang();
	const tr = useT();
	const rate = (v: number) => formatPct(v, lang, 0).replace("+", "");
	const th = "px-3 py-2 text-xs font-medium text-muted";
	return (
		<div className={cn("overflow-x-auto", className)}>
			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-line">
						<th className={cn(th, "text-left")}>{tr("publisher")}</th>
						<th className={cn(th, "text-right")}>{tr("predictions")}</th>
						<th className={cn(th, "text-right")}>
							<Term id="hit_rate" />
						</th>
						<th className={cn(th, "text-right")}>
							<Term id="base_rate" />
						</th>
						<th className={cn(th, "text-right")}>
							<Term id="edge" />
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((r) => (
						<tr
							key={r.publisher}
							className="border-b border-line/60 last:border-0"
						>
							<td className="px-3 py-2.5 font-medium">{r.publisher}</td>
							<td className="tabular px-3 py-2.5 text-right text-muted">
								{r.n}
							</td>
							<td className="tabular px-3 py-2.5 text-right">
								{rate(r.hitRate)}
							</td>
							<td className="tabular px-3 py-2.5 text-right text-muted">
								{rate(r.baseline)}
							</td>
							<td className="px-3 py-2.5 text-right">
								<Pct value={r.edge ?? r.hitRate - r.baseline} digits={0} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
};
