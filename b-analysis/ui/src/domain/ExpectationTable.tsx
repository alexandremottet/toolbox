import type { Expectation, TermId } from "@toolbox/b-analysis-core";
import { cn } from "../cn";
import { Badge } from "../primitives/Badge";
import { useT } from "../primitives/LangProvider";
import { Money } from "../primitives/Money";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";

const kindTerm: Record<Expectation["kind"], TermId> = {
	eps: "eps",
	revenue: "revenue",
	guidance: "guidance",
	price_target: "price_target",
};

const IN_LINE = 0.005;

export const surpriseOf = (e: Expectation): number | undefined =>
	e.surprisePct ??
	(e.actual !== undefined && e.expected
		? (e.actual - e.expected) / Math.abs(e.expected)
		: undefined);

const Value = ({
	kind,
	value,
	currency,
}: { kind: Expectation["kind"]; value: number; currency: string }) =>
	kind === "eps" || kind === "price_target" ? (
		<Money value={value} currency={currency} />
	) : (
		<Money value={value} currency={currency} compact />
	);

export type ExpectationTableProps = {
	expectations: Expectation[];
	currency?: string;
	className?: string;
};

export const ExpectationTable = ({
	expectations,
	currency = "USD",
	className,
}: ExpectationTableProps) => {
	const tr = useT();
	const th = "px-3 py-2 text-left text-xs font-medium text-muted";
	return (
		<div className={cn("overflow-x-auto", className)}>
			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-line">
						<th className={th}>{tr("metric")}</th>
						<th className={cn(th, "text-right")}>
							<Term id="consensus">{tr("expected")}</Term>
						</th>
						<th className={cn(th, "text-right")}>{tr("actual")}</th>
						<th className={cn(th, "text-right")}>
							<Term id="earnings_surprise" />
						</th>
						<th className={cn(th, "text-right")}>
							<Term id="beat_miss" />
						</th>
					</tr>
				</thead>
				<tbody>
					{expectations.map((e) => {
						const s = surpriseOf(e);
						return (
							<tr
								key={e.kind}
								className="border-b border-line/60 last:border-0"
							>
								<td className="px-3 py-2.5 font-medium">
									<Term id={kindTerm[e.kind]}>{tr(`exp_${e.kind}`)}</Term>
								</td>
								<td className="px-3 py-2.5 text-right text-muted">
									<Value kind={e.kind} value={e.expected} currency={currency} />
								</td>
								<td className="px-3 py-2.5 text-right font-medium">
									{e.actual === undefined ? (
										"—"
									) : (
										<Value kind={e.kind} value={e.actual} currency={currency} />
									)}
								</td>
								<td className="px-3 py-2.5 text-right">
									{s === undefined ? "—" : <Pct value={s} />}
								</td>
								<td className="px-3 py-2.5 text-right">
									{s === undefined ? (
										"—"
									) : s > IN_LINE ? (
										<Badge tone="up">{tr("beat")}</Badge>
									) : s < -IN_LINE ? (
										<Badge tone="down">{tr("miss")}</Badge>
									) : (
										<Badge>{tr("inLine")}</Badge>
									)}
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
};
