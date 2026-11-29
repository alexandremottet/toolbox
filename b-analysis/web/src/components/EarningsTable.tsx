import {
	type Event,
	type Expectation,
	t as tl,
} from "@toolbox/b-analysis-core";
import {
	Money,
	Pct,
	Term,
	formatDate,
	surpriseOf,
	useLang,
	useT,
} from "@toolbox/b-analysis-ui";
import { useAppT } from "../i18n/useAppT";
import { DirectionBadge } from "./Direction";
import { AgreementBadge } from "./EventRow";

const Cell = ({
	x,
	currency,
}: { x: Expectation | undefined; currency: string }) => {
	if (!x) return <span className="text-muted">–</span>;
	const compact = x.kind === "revenue";
	const s = surpriseOf(x);
	return (
		<span className="inline-flex flex-col items-end leading-tight">
			<span className="tabular">
				<Money
					value={x.expected}
					currency={currency}
					compact={compact}
					className="text-muted"
				/>
				{x.actual !== undefined && (
					<>
						{" → "}
						<Money
							value={x.actual}
							currency={currency}
							compact={compact}
							className="font-semibold"
						/>
					</>
				)}
			</span>
			{s !== undefined && <Pct value={s} className="text-xs" />}
		</span>
	);
};

export const EarningsTable = ({
	events,
	currency,
	onSelect,
}: { events: Event[]; currency: string; onSelect?: (id: string) => void }) => {
	const { lang } = useLang();
	const t = useAppT();
	const tr = useT();
	const th = "px-4 py-3 font-medium text-xs text-muted";
	return (
		<table className="w-full text-sm" data-testid="earnings-table">
			<thead>
				<tr className="border-b border-line">
					<th className={`${th} text-left`}>{t("colDate")}</th>
					<th className={`${th} text-left`}>{t("colEvent")}</th>
					<th className={`${th} text-right`}>
						<Term id="eps">{tr("exp_eps")}</Term>
					</th>
					<th className={`${th} text-right`}>
						<Term id="revenue">{tr("exp_revenue")}</Term>
					</th>
					<th className={`${th} text-left`}>{t("expectedCol")}</th>
					<th className={`${th} text-right`}>
						<Term id="abnormal_return">{tr("session1")}</Term>
					</th>
					<th className={`${th} text-right`}>
						<Term id="car">CAR</Term>
					</th>
					<th className={`${th} text-right`}>{t("happenedCol")}</th>
				</tr>
			</thead>
			<tbody>
				{[...events].reverse().map((e) => (
					<tr
						key={e.id}
						className="border-b border-line/60 last:border-0 hover:bg-subtle/50"
					>
						<td className="whitespace-nowrap px-4 py-3 text-muted">
							{formatDate(e.date, lang)}
						</td>
						<td className="px-4 py-3">
							<button
								type="button"
								onClick={() => onSelect?.(e.id)}
								className="text-left font-semibold hover:underline"
							>
								{tl(e.title, lang)}
							</button>
						</td>
						<td className="px-4 py-3 text-right">
							<Cell
								x={e.expectations.find((x) => x.kind === "eps")}
								currency={currency}
							/>
						</td>
						<td className="px-4 py-3 text-right">
							<Cell
								x={e.expectations.find((x) => x.kind === "revenue")}
								currency={currency}
							/>
						</td>
						<td className="px-4 py-3">
							<DirectionBadge direction={e.expectedImpact} />
						</td>
						<td className="px-4 py-3 text-right">
							{e.reaction && <Pct value={e.reaction.abnormal.d1} />}
						</td>
						<td className="px-4 py-3 text-right">
							{e.reaction && <Pct value={e.reaction.car} />}
						</td>
						<td className="px-4 py-3 text-right">
							<AgreementBadge event={e} />
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
};
