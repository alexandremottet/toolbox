import { Badge, Card, formatDate, useLang } from "@toolbox/b-analysis-ui";
import { TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { DesktopSettings } from "../components/DesktopSettings";
import { PageBody, PageHeader, Section } from "../components/Page";
import { Loading } from "../components/States";
import { useIndex, useRuns } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

const dateTime = (iso: string, lang: "en" | "fr") =>
	`${formatDate(iso, lang)} ${iso.slice(11, 16)}`;

export const Updates = () => {
	const { lang } = useLang();
	const t = useAppT();
	const index = useIndex();
	const runs = useRuns();
	if (runs.isPending) return <Loading />;
	const all = [...(runs.data ?? [])].sort((a, b) => b.at.localeCompare(a.at));
	const th = "px-4 py-3 text-xs font-medium text-muted";
	return (
		<PageBody>
			<PageHeader title={t("updatesTitle")} subtitle={t("updatesSubtitle")} />
			<DesktopSettings />
			<div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
				{(index.data?.stocks ?? []).map((s) => {
					const last = all.find((r) => r.ticker === s.ticker);
					return (
						<Card
							key={s.ticker}
							className="space-y-3"
							data-testid={`update-${s.ticker}`}
						>
							<div className="flex items-baseline justify-between">
								<Link
									to={`/stocks/${s.ticker}`}
									className="text-xl font-extrabold tracking-tight hover:underline"
								>
									{s.ticker}
								</Link>
								<span className="text-xs text-muted">
									{t("lastAnalyzed")}:{" "}
									{s.lastAnalyzedAt
										? dateTime(s.lastAnalyzedAt, lang)
										: t("never")}
								</span>
							</div>
							{last && (
								<p className="text-sm text-muted">
									{formatDate(last.from, lang)} – {formatDate(last.to, lang)} ·{" "}
									{last.moves} {t("colMoves").toLowerCase()} ·{" "}
									{t("eventsCount", {
										n: last.events.added + last.events.updated,
									})}
								</p>
							)}
							{last && last.warnings.length > 0 ? (
								<ul className="space-y-1.5">
									{last.warnings.map((w) => (
										<li
											key={w}
											className="flex gap-2 rounded-xl bg-warn/10 px-3 py-2 text-sm text-fg"
										>
											<TriangleAlert
												className="mt-0.5 h-4 w-4 shrink-0 text-warn"
												aria-hidden
											/>
											{w}
										</li>
									))}
								</ul>
							) : (
								<Badge tone="up">{t("noWarnings")}</Badge>
							)}
						</Card>
					);
				})}
			</div>
			<Section title={t("runHistory")}>
				<Card className="overflow-x-auto p-0">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b border-line">
								<th className={`${th} text-left`}>{t("colAt")}</th>
								<th className={`${th} text-left`}>{t("colStock")}</th>
								<th className={`${th} text-left`}>{t("colRange")}</th>
								<th className={`${th} text-right`}>{t("colMoves")}</th>
								<th className={`${th} text-right`}>{t("colEvents")}</th>
								<th className={`${th} text-right`}>{t("colPredictions")}</th>
								<th className={`${th} text-right`}>{t("colLlm")}</th>
								<th className={`${th} text-right`}>{t("colFmp")}</th>
								<th className={`${th} text-right`}>{t("warnings")}</th>
							</tr>
						</thead>
						<tbody className="tabular">
							{all.map((r) => (
								<tr
									key={`${r.ticker}:${r.at}`}
									className="border-b border-line/60 last:border-0"
								>
									<td className="px-4 py-3">{dateTime(r.at, lang)}</td>
									<td className="px-4 py-3 font-bold">{r.ticker}</td>
									<td className="px-4 py-3 text-muted">
										{r.from} – {r.to}
									</td>
									<td className="px-4 py-3 text-right">{r.moves}</td>
									<td className="px-4 py-3 text-right">
										{r.events.added} / {r.events.updated}
									</td>
									<td className="px-4 py-3 text-right">
										{r.predictions.added} / {r.predictions.scored}
									</td>
									<td className="px-4 py-3 text-right">
										{r.llmCalls} ({r.llmCacheHits})
									</td>
									<td className="px-4 py-3 text-right">{r.fmpCalls}</td>
									<td className="px-4 py-3 text-right">{r.warnings.length}</td>
								</tr>
							))}
						</tbody>
					</table>
				</Card>
			</Section>
		</PageBody>
	);
};
