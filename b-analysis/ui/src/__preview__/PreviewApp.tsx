import {
	EVENT_CATEGORIES,
	type EventCategory,
	type Lang,
} from "@toolbox/b-analysis-core";
import { LayoutGrid, Moon, Sun } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
	asmlPrices,
	augustEarnings,
	exportCurbs,
	guidanceShock,
	novemberEarnings,
	nvdaBars,
	nvdaEvents,
	nvdaPredictions,
	nvdaPrices,
	nvdaTrends,
	publisherStats,
	searchItems,
	semis,
	weekly,
} from "../__fixtures__";
import { CATEGORY_ICONS, CategoryIcon } from "../domain/CategoryIcon";
import { EventCard } from "../domain/EventCard";
import { ExpectationTable } from "../domain/ExpectationTable";
import { GroupChart } from "../domain/GroupChart";
import { HeroTrend } from "../domain/HeroTrend";
import { PredictionList } from "../domain/PredictionList";
import { PriceChart } from "../domain/PriceChart";
import { PublisherStats } from "../domain/PublisherStats";
import { type SpotlightItem, SpotlightRow } from "../domain/SpotlightRow";
import { formatDate } from "../format";
import { AppShell } from "../layout/AppShell";
import { FilterMenu, FilterTabs } from "../layout/FilterTabs";
import { SearchCommand } from "../layout/SearchCommand";
import { Sidebar, type SidebarItemId } from "../layout/Sidebar";
import { Badge } from "../primitives/Badge";
import { Card } from "../primitives/Card";
import { Eyebrow } from "../primitives/Eyebrow";
import { LangProvider, useLang } from "../primitives/LangProvider";
import { Money } from "../primitives/Money";
import { Pct } from "../primitives/Pct";
import { Skeleton } from "../primitives/Skeleton";
import { Term } from "../primitives/Term";

type Filter = "all" | "earnings" | "guidance" | "legal_regulatory";

const copy = {
	en: {
		badge: "Picked from your watchlist",
		title: "NVDA in 2023",
		subtitle: "The year generative AI repriced a chipmaker.",
		spotlight: "Spotlight",
		surprise: "Biggest surprise",
		shock: "Biggest shock",
		sellNews: "Sell the news",
		calls: "Analyst calls",
		year: "Year",
	},
	fr: {
		badge: "Choisi dans votre liste",
		title: "NVDA en 2023",
		subtitle: "L’année où l’IA générative a réévalué un fabricant de puces.",
		spotlight: "À la une",
		surprise: "Plus grosse surprise",
		shock: "Plus gros choc",
		sellNews: "Vendre la nouvelle",
		calls: "Avis d’analystes",
		year: "Année",
	},
} satisfies Record<Lang, Record<string, string>>;

const Section = ({
	title,
	children,
}: { title: string; children: ReactNode }) => (
	<section className="space-y-4">
		<h2 className="text-2xl font-bold tracking-tight">{title}</h2>
		{children}
	</section>
);

const around = (date: string, before = 10, after = 30) => {
	const i = nvdaPrices.points.findIndex((p) => p.date >= date);
	return nvdaPrices.points
		.slice(Math.max(0, i - before), i + after)
		.map((p) => p.close);
};

const Page = ({
	dark,
	setDark,
}: { dark: boolean; setDark: (v: boolean) => void }) => {
	const { lang } = useLang();
	const c = copy[lang];
	const [nav, setNav] = useState<SidebarItemId>("explore");
	const [filter, setFilter] = useState<Filter>("all");
	const [year, setYear] = useState("2023");
	const [selected, setSelected] = useState<string | undefined>(
		guidanceShock.id,
	);
	const [category, setCategory] = useState<EventCategory>("earnings");

	const spotlight: SpotlightItem[] = [
		{
			id: guidanceShock.id,
			eyebrow: c.surprise,
			title: guidanceShock.title[lang],
			ticker: "NVDA",
			subtitle: formatDate("2023-05-25", lang),
			value: guidanceShock.reaction?.abnormal.d1 ?? 0,
			series: around("2023-05-25"),
		},
		{
			id: exportCurbs.id,
			eyebrow: c.shock,
			title: exportCurbs.title[lang],
			ticker: "NVDA",
			subtitle: formatDate("2023-10-17", lang),
			value: exportCurbs.reaction?.abnormal.d1 ?? 0,
			series: around("2023-10-17", 20, 8),
		},
		{
			id: augustEarnings.id,
			eyebrow: c.sellNews,
			title: augustEarnings.title[lang],
			ticker: "NVDA",
			subtitle: formatDate("2023-08-24", lang),
			value: augustEarnings.reaction?.car ?? 0,
			metric: "car",
			series: around("2023-08-24", 5, 25),
		},
	];

	const visible = nvdaEvents.filter(
		(e) => filter === "all" || e.category === filter,
	);

	return (
		<AppShell
			sidebar={
				<Sidebar active={nav} onNavigate={setNav} counts={{ updates: 3 }} />
			}
			topbar={
				<div className="flex items-center justify-center gap-4 px-8 py-3">
					<SearchCommand
						items={searchItems(lang)}
						onSelect={(item) => setSelected(item.id)}
					/>
					<button
						type="button"
						aria-label="Toggle dark mode"
						onClick={() => setDark(!dark)}
						className="absolute right-8 grid h-9 w-9 place-items-center rounded-full bg-subtle text-muted hover:text-fg"
					>
						{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
					</button>
				</div>
			}
		>
			<div className="mx-auto max-w-[1280px] space-y-12 px-8 pb-24 pt-6">
				<FilterTabs<Filter>
					value={filter}
					onChange={setFilter}
					tabs={[
						{
							id: "all",
							label: lang === "fr" ? "Tout" : "All",
							icon: LayoutGrid,
						},
						{
							id: "earnings",
							label: <CatLabel c="earnings" />,
							icon: CATEGORY_ICONS.earnings,
						},
						{
							id: "guidance",
							label: <CatLabel c="guidance" />,
							icon: CATEGORY_ICONS.guidance,
						},
						{
							id: "legal_regulatory",
							label: <CatLabel c="legal_regulatory" />,
							icon: CATEGORY_ICONS.legal_regulatory,
						},
					]}
					right={
						<FilterMenu
							label={c.year}
							value={year}
							onChange={setYear}
							options={["2023", "2024", "2025"].map((y) => ({
								id: y,
								label: y,
							}))}
						/>
					}
				/>

				<HeroTrend
					badge={c.badge}
					title={c.title}
					subtitle={c.subtitle}
					changePct={2.459}
					sparkline={weekly(nvdaPrices.points)}
					events={[
						guidanceShock,
						augustEarnings,
						exportCurbs,
						novemberEarnings,
					]}
					onEventClick={setSelected}
					onSeeAll={() => setNav("stocks")}
				/>

				<SpotlightRow
					title={c.spotlight}
					items={spotlight}
					onSelect={setSelected}
				/>

				<Section title="PriceChart">
					<Card>
						<PriceChart
							prices={nvdaPrices}
							bars={nvdaBars}
							events={nvdaEvents}
							trends={nvdaTrends}
							selectedEventId={selected}
							onMarkerClick={setSelected}
						/>
					</Card>
				</Section>

				<Section title="EventCard">
					<div className="grid gap-6 lg:grid-cols-2">
						{visible.map((e) => (
							<EventCard
								key={e.id}
								event={e}
								selected={e.id === selected}
								onSelect={setSelected}
							/>
						))}
					</div>
				</Section>

				<div className="grid gap-6 lg:grid-cols-2">
					<Section title="ExpectationTable">
						<Card>
							<ExpectationTable expectations={augustEarnings.expectations} />
						</Card>
					</Section>
					<Section title="PublisherStats">
						<Card>
							<PublisherStats rows={publisherStats} />
						</Card>
					</Section>
				</div>

				<Section title="PredictionList">
					<Card className="py-0">
						<PredictionList predictions={nvdaPredictions} onSelect={() => {}} />
					</Card>
				</Section>

				<Section title="GroupChart">
					<Card>
						<GroupChart
							group={semis}
							series={[
								{ ticker: "NVDA", points: nvdaPrices.points },
								{ ticker: "ASML", points: asmlPrices.points },
							]}
						/>
					</Card>
				</Section>

				<Section title="Primitives">
					<Card className="space-y-5">
						<div className="flex flex-wrap items-center gap-6">
							<Term id="abnormal_return" />
							<Term id="car">CAR</Term>
							<Pct value={0.2437} vsIndex={0.2358} />
							<Pct value={-0.0468} />
							<Pct value={0} />
							<Money value={11_000_000_000} compact />
							<Money value={493.55} />
							<Money value={756.9} currency="EUR" />
						</div>
						<div className="flex flex-wrap items-center gap-2">
							<Badge>Neutral</Badge>
							<Badge tone="up">Up</Badge>
							<Badge tone="down">Down</Badge>
							<Badge tone="warn">Warn</Badge>
							<Badge tone="accent">Accent</Badge>
							<Badge tone="outline">Outline</Badge>
						</div>
						<div className="flex flex-wrap gap-2">
							{EVENT_CATEGORIES.map((cat) => (
								<button
									key={cat}
									type="button"
									onClick={() => setCategory(cat)}
									className={`grid h-10 w-10 place-items-center rounded-xl ${cat === category ? "bg-fg text-bg" : "bg-subtle"}`}
								>
									<CategoryIcon category={cat} />
								</button>
							))}
						</div>
						<div className="space-y-2">
							<Eyebrow>{c.calls}</Eyebrow>
							<Skeleton className="h-4 w-2/3" />
							<Skeleton className="h-4 w-1/2" />
						</div>
					</Card>
				</Section>
			</div>
		</AppShell>
	);
};

const CatLabel = ({ c }: { c: EventCategory }) => {
	const { lang } = useLang();
	const labels: Partial<Record<EventCategory, Record<Lang, string>>> = {
		earnings: { en: "Earnings", fr: "Résultats" },
		guidance: { en: "Guidance", fr: "Prévisions" },
		legal_regulatory: { en: "Regulatory", fr: "Réglementaire" },
	};
	return <>{labels[c]?.[lang] ?? c}</>;
};

export const PreviewApp = () => {
	const [dark, setDark] = useState(false);
	const toggle = (v: boolean) => {
		setDark(v);
		document.documentElement.classList.toggle("dark", v);
	};
	return (
		<LangProvider defaultLang="en">
			<Page dark={dark} setDark={toggle} />
		</LangProvider>
	);
};
