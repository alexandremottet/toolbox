import {
	EVENT_CATEGORIES,
	type Event,
	type EventCategory,
	t as tl,
} from "@toolbox/b-analysis-core";
import {
	CATEGORY_ICONS,
	EventCard,
	FilterMenu,
	FilterTabs,
	useLang,
	useT,
} from "@toolbox/b-analysis-ui";
import { LayoutGrid } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AgreementBadge } from "../components/EventRow";
import { PageBody, PageHeader } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { absCar, isFuture, todayIso, uniqueEvents } from "../data/derive";
import { useAllEvents, useIndex } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

type Cat = "all" | EventCategory;

export const Explore = ({ mode }: { mode: "explore" | "events" }) => {
	const { lang } = useLang();
	const t = useAppT();
	const tr = useT();
	const navigate = useNavigate();
	const [params, setParams] = useSearchParams();
	const index = useIndex();
	const copies = useAllEvents();

	const category = (params.get("category") ?? "all") as Cat;
	const scope = params.get("stock") ?? "all";
	const set = (key: string, value: string) => {
		const next = new URLSearchParams(params);
		if (value === "all") next.delete(key);
		else next.set(key, value);
		setParams(next, { replace: true });
	};

	const all = useMemo(() => uniqueEvents(copies.data ?? []), [copies.data]);
	const today = todayIso();

	const visible = useMemo(() => {
		const groups = index.data?.groups ?? [];
		const members = scope.startsWith("group:")
			? (groups.find((g) => g.id === scope.slice(6))?.members ?? [])
			: scope === "all"
				? undefined
				: [scope];
		const list = all.filter(
			(e: Event) =>
				(category === "all" || e.category === category) &&
				(!members || e.tickers.some((tk) => members.includes(tk))) &&
				(mode === "events" || !isFuture(e, today)),
		);
		return mode === "explore"
			? list.sort((a, b) => absCar(b) - absCar(a))
			: list.sort((a, b) => b.date.localeCompare(a.date));
	}, [all, category, scope, mode, index.data, today]);

	if (copies.isPending) return <Loading />;

	const present = EVENT_CATEGORIES.filter((c) =>
		all.some((e) => e.category === c),
	).slice(0, 6);
	const scopes = [
		{ id: "all", label: t("allStocks") },
		...(index.data?.stocks ?? []).map((s) => ({
			id: s.ticker,
			label: `${s.ticker} · ${s.name}`,
		})),
		...(index.data?.groups ?? []).map((g) => ({
			id: `group:${g.id}`,
			label: tl(g.name, lang),
		})),
	];

	return (
		<PageBody>
			<PageHeader
				title={t(mode === "explore" ? "exploreTitle" : "eventsTitle")}
				subtitle={t(mode === "explore" ? "exploreSubtitle" : "eventsSubtitle")}
			/>
			<FilterTabs<Cat>
				label={t("exploreTitle")}
				value={category}
				onChange={(c) => set("category", c)}
				tabs={[
					{ id: "all", label: tr("filterAll"), icon: LayoutGrid },
					...present.map((c) => ({
						id: c,
						label: tr(`cat_${c}`),
						icon: CATEGORY_ICONS[c],
					})),
				]}
				right={
					<FilterMenu
						label={t("stockOrGroup")}
						value={scope}
						onChange={(v) => set("stock", v)}
						options={scopes}
					/>
				}
			/>
			{visible.length === 0 ? (
				<Muted>{t("noEvents")}</Muted>
			) : (
				<div className="grid gap-6 lg:grid-cols-2">
					{visible.map((e) => (
						<div
							key={e.id}
							className="flex flex-col gap-2"
							data-testid="event-card"
						>
							<div className="flex items-center gap-2 px-1">
								{e.tickers.map((tk) => (
									<Link
										key={tk}
										to={`/stocks/${tk}`}
										className="text-sm font-bold tracking-tight hover:underline"
									>
										{tk}
									</Link>
								))}
								<span className="ml-auto">
									<AgreementBadge event={e} />
								</span>
							</div>
							<EventCard
								className="flex-1"
								event={{ ...e, sources: [] }}
								showExpectations={false}
								onSelect={(id) => navigate(`/events/${id}`)}
							/>
						</div>
					))}
				</div>
			)}
		</PageBody>
	);
};
