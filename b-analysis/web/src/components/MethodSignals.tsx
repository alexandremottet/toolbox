import {
	METHOD_IDS,
	METHOD_INFO,
	type Signal,
	type TermId,
	isTermId,
	t as tl,
} from "@toolbox/b-analysis-core";
import {
	Badge,
	Pct,
	Term,
	VerdictBadge,
	formatPct,
	useLang,
} from "@toolbox/b-analysis-ui";
import { useAppT } from "../i18n/useAppT";
import { DirectionBadge } from "./Direction";

export const MethodName = ({ id }: { id: Signal["methodId"] }) => {
	const { lang } = useLang();
	const info = METHOD_INFO[id];
	const name = tl(info.name, lang);
	return info.term && isTermId(info.term) ? (
		<Term id={info.term as TermId}>{name}</Term>
	) : (
		<span>{name}</span>
	);
};

/** One line per method: its call on this event and how it turned out. */
export const MethodSignals = ({
	signals,
	horizon = 20,
}: { signals: Signal[]; horizon?: number }) => {
	const { lang } = useLang();
	const t = useAppT();
	const rows = METHOD_IDS.flatMap((m) => {
		const s = signals.find((x) => x.methodId === m && x.horizon === horizon);
		return s ? [s] : [];
	});
	if (rows.length === 0)
		return <p className="text-sm text-muted">{t("methodsOnEventNone")}</p>;
	return (
		<ul className="divide-y divide-line/60">
			{rows.map((s) => (
				<li
					key={s.id}
					className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3"
					data-testid={`signal-${s.methodId}`}
				>
					<span className="w-56 shrink-0 font-semibold">
						<MethodName id={s.methodId} />
					</span>
					<DirectionBadge direction={s.direction} />
					{s.grade && <Badge tone="outline">{s.grade}</Badge>}
					{s.label && !s.grade && <Badge tone="outline">{s.label}</Badge>}
					<span className="min-w-0 flex-1 text-sm text-muted">
						{tl(s.rationale, lang)}
					</span>
					{s.outcome && (
						<span className="tabular text-sm">
							<Term id="abnormal_return" iconOnly />{" "}
							<Pct value={s.outcome.abnormal} />{" "}
							<span className="text-xs text-muted">
								{t("mfeMae", {
									mfe: formatPct(s.outcome.mfe, lang),
									mae: formatPct(s.outcome.mae, lang),
								})}
							</span>
						</span>
					)}
					{s.direction !== "neutral" && <VerdictBadge verdict={s.verdict} />}
				</li>
			))}
		</ul>
	);
};
