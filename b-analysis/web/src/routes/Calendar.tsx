import { t as tl } from "@toolbox/b-analysis-core";
import {
	Card,
	CategoryIcon,
	Money,
	Term,
	formatDate,
	localeOf,
	useLang,
	useT,
} from "@toolbox/b-analysis-ui";
import { Link } from "react-router-dom";
import { PageBody, PageHeader } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { todayIso, uniqueEvents } from "../data/derive";
import { useAllEvents, useIndex } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

export const Calendar = () => {
	const { lang } = useLang();
	const t = useAppT();
	const tr = useT();
	const index = useIndex();
	const copies = useAllEvents();
	if (copies.isPending) return <Loading />;
	const today = todayIso();
	const upcoming = uniqueEvents(copies.data ?? [])
		.filter(
			(e) =>
				e.date >= today &&
				(e.category === "earnings" || e.category === "guidance"),
		)
		.sort((a, b) => a.date.localeCompare(b.date));
	const months = new Map<string, typeof upcoming>();
	for (const e of upcoming)
		months.set(e.date.slice(0, 7), [
			...(months.get(e.date.slice(0, 7)) ?? []),
			e,
		]);
	const currency = (tk: string) =>
		index.data?.stocks.find((s) => s.ticker === tk)?.currency ?? "USD";
	const monthLabel = (ym: string) =>
		new Intl.DateTimeFormat(localeOf(lang), {
			month: "long",
			year: "numeric",
			timeZone: "UTC",
		}).format(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1));

	return (
		<PageBody>
			<PageHeader title={t("calendarTitle")} subtitle={t("calendarSubtitle")} />
			{upcoming.length === 0 ? (
				<Muted>{t("noUpcoming")}</Muted>
			) : (
				[...months.entries()].map(([ym, list]) => (
					<section key={ym} className="space-y-3">
						<h2 className="text-xl font-bold capitalize tracking-tight">
							{monthLabel(ym)}
						</h2>
						<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
							{list.map((e) => {
								const tk = e.tickers[0] ?? "";
								return (
									<Link
										key={e.id}
										to={`/events/${e.id}`}
										className="group block"
									>
										<Card className="flex h-full gap-4 transition group-hover:shadow-pill">
											<div className="grid w-16 shrink-0 place-items-center rounded-2xl bg-subtle py-2 text-center">
												<span className="text-2xl font-extrabold leading-none">
													{Number(e.date.slice(8, 10))}
												</span>
												<span className="text-xs uppercase text-muted">
													{
														formatDate(e.date, lang)
															.replace(/[\d,]/g, "")
															.trim()
															.split(" ")[0]
													}
												</span>
											</div>
											<div className="min-w-0 flex-1 space-y-1">
												<p className="flex items-center gap-2 text-sm text-muted">
													<CategoryIcon
														category={e.category}
														className="h-3.5 w-3.5"
													/>
													<span className="font-bold text-fg">{tk}</span> ·{" "}
													{tr(`cat_${e.category}`)}
												</p>
												<p className="font-semibold leading-snug">
													{tl(e.title, lang)}
												</p>
												{e.expectations.length > 0 && (
													<p className="flex flex-wrap gap-x-3 text-sm">
														<span className="text-muted">
															<Term id="consensus">{t("consensusLabel")}</Term>
														</span>
														{e.expectations.map((x) => (
															<span key={x.kind}>
																{tr(`exp_${x.kind}`)}{" "}
																<Money
																	value={x.expected}
																	currency={currency(tk)}
																	compact={x.kind === "revenue"}
																	className="font-semibold"
																/>
															</span>
														))}
													</p>
												)}
											</div>
										</Card>
									</Link>
								);
							})}
						</div>
					</section>
				))
			)}
		</PageBody>
	);
};
