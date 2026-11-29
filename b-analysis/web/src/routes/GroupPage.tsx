import { t as tl } from "@toolbox/b-analysis-core";
import {
	Badge,
	Card,
	CategoryIcon,
	GroupChart,
	Term,
	formatDate,
	useLang,
} from "@toolbox/b-analysis-ui";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { PageBody, PageHeader, Section } from "../components/Page";
import { Loading, Muted, NotFound } from "../components/States";
import { StockTile } from "../components/StockTile";
import { uniqueEvents } from "../data/derive";
import { useAllEvents, useAllPrices, useGroup, useIndex } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

export const GroupPage = () => {
	const { id = "" } = useParams();
	const { lang } = useLang();
	const t = useAppT();
	const group = useGroup(id);
	const index = useIndex();
	const copies = useAllEvents();
	const prices = useAllPrices(group.data?.members ?? []);
	const events = useMemo(
		() => new Map(uniqueEvents(copies.data ?? []).map((e) => [e.id, e])),
		[copies.data],
	);

	if (group.isPending || prices.isPending || copies.isPending)
		return <Loading />;
	if (!group.data) return <NotFound />;
	const g = group.data;
	const series = g.members.flatMap((m) => {
		const p = prices.data?.[m];
		return p ? [{ ticker: m, points: p.points }] : [];
	});
	const stocks = (index.data?.stocks ?? []).filter((s) =>
		g.members.includes(s.ticker),
	);

	return (
		<PageBody>
			<PageHeader
				eyebrow={<Term id="peer_group" />}
				title={tl(g.name, lang)}
				subtitle={`${t("members")}: ${g.members.join(", ")}`}
			/>
			<Card>
				{series.length ? (
					<GroupChart group={g} series={series} />
				) : (
					<Muted>{t("noPrices", { ticker: g.members.join(", ") })}</Muted>
				)}
			</Card>

			<Section title={t("sharedTrends")}>
				{g.sharedTrends.length === 0 ? (
					<Muted>{t("noSharedTrends")}</Muted>
				) : (
					<div className="grid gap-4 lg:grid-cols-3">
						{g.sharedTrends.map((st) => (
							<Card key={`${st.start}:${st.direction}`} className="space-y-3">
								<div className="flex items-center justify-between gap-2">
									<Badge tone={st.direction === "up" ? "up" : "down"}>
										{st.direction === "up" ? (
											<ArrowUpRight className="h-3.5 w-3.5" />
										) : (
											<ArrowDownRight className="h-3.5 w-3.5" />
										)}
										<Term
											id={st.direction === "up" ? "uptrend" : "downtrend"}
										/>
									</Badge>
									<span className="text-xs text-muted">
										{formatDate(st.start, lang)} – {formatDate(st.end, lang)}
									</span>
								</div>
								<p className="text-[15px] font-medium leading-snug">
									{tl(st.commonReason, lang)}
								</p>
								{st.eventIds.length > 0 && (
									<div className="space-y-1.5 border-t border-line pt-3">
										<p className="text-xs text-muted">{t("linkedEvents")}</p>
										{st.eventIds.map((eid) => {
											const e = events.get(eid);
											return (
												<Link
													key={eid}
													to={`/events/${eid}`}
													className="flex items-center gap-2 text-sm hover:underline"
												>
													{e && (
														<CategoryIcon
															category={e.category}
															className="h-3.5 w-3.5 text-muted"
														/>
													)}
													<span className="truncate">
														{e ? tl(e.title, lang) : eid}
													</span>
												</Link>
											);
										})}
									</div>
								)}
							</Card>
						))}
					</div>
				)}
			</Section>

			<Section title={t("members")}>
				<div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
					{stocks.map((s) => (
						<StockTile
							key={s.ticker}
							stock={s}
							prices={prices.data?.[s.ticker]}
							events={
								(copies.data ?? []).filter((c) => c.ticker === s.ticker).length
							}
						/>
					))}
				</div>
			</Section>
		</PageBody>
	);
};
