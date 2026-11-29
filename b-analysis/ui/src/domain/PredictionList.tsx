import { type Prediction, t } from "@toolbox/b-analysis-core";
import { cn } from "../cn";
import { formatDate, formatPct } from "../format";
import { useLang, useT } from "../primitives/LangProvider";
import { Money } from "../primitives/Money";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";
import { VerdictBadge } from "./VerdictBadge";

export type PredictionListProps = {
	predictions: Prediction[];
	onSelect?: (predictionId: string) => void;
	className?: string;
};

export const PredictionList = ({
	predictions,
	onSelect,
	className,
}: PredictionListProps) => {
	const { lang } = useLang();
	const tr = useT();
	return (
		<ul className={cn("divide-y divide-line", className)}>
			{predictions.map((p) => (
				<li
					key={p.id}
					className="flex flex-col gap-3 py-5 md:flex-row md:items-start md:gap-6"
				>
					<div className="min-w-0 flex-1 space-y-2">
						<p className="text-xs text-muted">
							<span className="font-semibold text-fg">
								{p.source.publisher}
							</span>{" "}
							· {formatDate(p.source.publishedAt, lang)} · {p.ticker}
						</p>
						<h4 className="text-base font-semibold leading-snug">
							{onSelect ? (
								<button
									type="button"
									onClick={() => onSelect(p.id)}
									className="text-left hover:underline"
								>
									{t(p.claim, lang)}
								</button>
							) : (
								t(p.claim, lang)
							)}
						</h4>
						<blockquote className="border-l-2 border-line pl-3 text-sm italic text-muted">
							“{p.quote}”
						</blockquote>
						<dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
							<div className="flex gap-1">
								<dt>
									<Term id="horizon" />
								</dt>
								<dd className="font-medium text-fg">
									{p.horizonDays} {tr("sessions")}
								</dd>
							</div>
							{p.target && (
								<div className="flex gap-1">
									<dt>
										<Term
											id={
												p.target.metric === "price"
													? "price_target"
													: p.target.metric === "eps"
														? "eps"
														: "revenue"
											}
										>
											{tr("target")}
										</Term>
									</dt>
									<dd className="font-medium text-fg">
										<Money
											value={p.target.value}
											currency={p.target.currency ?? "USD"}
											digits={0}
										/>
									</dd>
								</div>
							)}
						</dl>
					</div>
					<div className="flex shrink-0 flex-col items-start gap-2 md:w-56 md:items-end">
						<span className="inline-flex items-center gap-2 text-xs text-muted">
							<Term id="verdict" />
							<VerdictBadge verdict={p.verdict} />
						</span>
						{p.outcome && (
							<div className="space-y-1 text-xs text-muted md:text-right">
								<div className="flex items-center gap-2 md:justify-end">
									<Term id="total_return">{tr("outcome")}</Term>
									<Pct
										value={p.outcome.changePct}
										vsIndex={p.outcome.abnormalPct}
									/>
								</div>
								<div className="flex items-center gap-1 md:justify-end">
									<Term id="base_rate" />
									<span className="tabular font-medium text-fg">
										{formatPct(p.outcome.baselineHitRate, lang, 0).replace(
											"+",
											"",
										)}
									</span>
								</div>
							</div>
						)}
					</div>
				</li>
			))}
		</ul>
	);
};
