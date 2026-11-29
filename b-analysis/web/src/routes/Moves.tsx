import { type Event, t as tl } from "@toolbox/b-analysis-core";
import {
	Card,
	CategoryIcon,
	FilterMenu,
	FilterTabs,
	Pct,
	Term,
	formatDate,
	formatNumber,
	useLang,
} from "@toolbox/b-analysis-ui";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DirectionBadge } from "../components/Direction";
import { AgreementBadge } from "../components/EventRow";
import { PageBody, PageHeader } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { useAllEvents } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

type Measure = "d1" | "d5" | "car";

const minusMonths = (iso: string, months: number) => {
	const y = Number(iso.slice(0, 4));
	const m = Number(iso.slice(5, 7)) - months;
	const yy = y + Math.floor((m - 1) / 12);
	const mm = ((((m - 1) % 12) + 12) % 12) + 1;
	return `${yy}-${String(mm).padStart(2, "0")}${iso.slice(7, 10)}`;
};

export const Moves = () => {
	const { lang } = useLang();
	const t = useAppT();
	const copies = useAllEvents();
	const [params, setParams] = useSearchParams();
	const period = params.get("period") ?? "all";
	const measure = (params.get("measure") ?? "d1") as Measure;
	const set = (k: string, v: string) => {
		const next = new URLSearchParams(params);
		next.set(k, v);
		setParams(next, { replace: true });
	};

	// One row per stock reaction: a multi-stock event appears once per stock it moved.
	const rows = useMemo(() => {
		const withReaction = (copies.data ?? []).filter((c) => c.event.reaction);
		const latest = withReaction.reduce(
			(m, c) => (c.event.date > m ? c.event.date : m),
			"",
		);
		const from =
			period === "12m"
				? minusMonths(latest, 12)
				: period === "all"
					? ""
					: `${period}-01-01`;
		const to =
			period === "12m" || period === "all" ? "9999" : `${period}-12-31`;
		const value = ({ reaction: r }: Event) =>
			!r ? 0 : measure === "car" ? r.car : r.abnormal[measure];
		return withReaction
			.filter((c) => c.event.date >= from && c.event.date <= to)
			.sort((a, b) => Math.abs(value(b.event)) - Math.abs(value(a.event)))
			.slice(0, 50)
			.map((c) => ({ ...c, value: value(c.event) }));
	}, [copies.data, period, measure]);

	if (copies.isPending) return <Loading />;

	const years = [
		...new Set(
			(copies.data ?? [])
				.filter((c) => c.event.reaction)
				.map((c) => c.event.date.slice(0, 4)),
		),
	]
		.sort()
		.reverse();

	return (
		<PageBody>
			<PageHeader title={t("movesTitle")} subtitle={t("movesSubtitle")} />
			<FilterTabs
				label={t("period")}
				value={period}
				onChange={(v) => set("period", v)}
				tabs={[
					{ id: "all", label: t("allTime") },
					{ id: "12m", label: t("last12m") },
					...years.map((y) => ({ id: y, label: y })),
				]}
				right={
					<FilterMenu<Measure>
						label={t("measure")}
						value={measure}
						onChange={(v) => set("measure", v)}
						options={[
							{ id: "d1", label: <Term id="abnormal_return">AR 1d</Term> },
							{ id: "d5", label: "AR 5d" },
							{ id: "car", label: "CAR" },
						]}
					/>
				}
			/>
			{rows.length === 0 ? (
				<Muted>{t("noEvents")}</Muted>
			) : (
				<Card className="overflow-x-auto p-0">
					<table className="w-full text-sm">
						<thead>
							<tr className="border-b border-line text-xs text-muted">
								<th className="px-4 py-3 text-left font-medium">#</th>
								<th className="px-4 py-3 text-left font-medium">
									{t("colEvent")}
								</th>
								<th className="px-4 py-3 text-left font-medium">
									{t("expectedCol")}
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="abnormal_return">
										{measure === "car" ? "CAR" : `AR ${measure}`}
									</Term>
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="z_score" />
								</th>
								<th className="px-4 py-3 text-right font-medium">
									<Term id="volume_ratio" />
								</th>
								<th className="px-4 py-3 text-right font-medium">
									{t("happenedCol")}
								</th>
							</tr>
						</thead>
						<tbody>
							{rows.map(({ event: e, ticker, value }, i) => (
								<tr
									key={`${e.id}:${ticker}`}
									className="border-b border-line/60 last:border-0 hover:bg-subtle/50"
								>
									<td className="tabular px-4 py-3 text-muted">{i + 1}</td>
									<td className="px-4 py-3">
										<Link
											to={`/events/${e.id}`}
											className="flex items-center gap-3"
										>
											<span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-subtle">
												<CategoryIcon category={e.category} />
											</span>
											<span className="min-w-0">
												<span className="block font-semibold hover:underline">
													{tl(e.title, lang)}
												</span>
												<span className="text-xs text-muted">
													<span className="font-semibold text-fg/70">
														{ticker}
													</span>{" "}
													·{" "}
													{formatDate(e.reaction?.sessionDate ?? e.date, lang)}
												</span>
											</span>
										</Link>
									</td>
									<td className="px-4 py-3">
										<DirectionBadge direction={e.expectedImpact} />
									</td>
									<td className="px-4 py-3 text-right">
										<Pct value={value} className="text-base" />
									</td>
									<td className="tabular px-4 py-3 text-right">
										{formatNumber(e.reaction?.zScore ?? 0, lang)}
									</td>
									<td className="tabular px-4 py-3 text-right">
										×{formatNumber(e.reaction?.volumeRatio ?? 0, lang)}
									</td>
									<td className="px-4 py-3 text-right">
										<AgreementBadge event={e} />
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</Card>
			)}
		</PageBody>
	);
};
