export { STRINGS, type StringKey } from "./strings";
export {
	formatDate,
	formatMoney,
	formatNumber,
	formatPct,
	localeOf,
} from "./format";

export { AppShell, type AppShellProps, useShell } from "./layout/AppShell";
export {
	Sidebar,
	SIDEBAR_ITEMS,
	type SidebarItemId,
	type SidebarProps,
} from "./layout/Sidebar";
export {
	SearchCommand,
	type SearchCommandProps,
	type SearchItem,
	type SearchItemKind,
	glossarySearchItems,
	rankSearchItems,
} from "./layout/SearchCommand";
export { fuzzyScore } from "./layout/fuzzy";
export {
	FilterMenu,
	type FilterMenuOption,
	type FilterMenuProps,
	type FilterTab,
	FilterTabs,
	type FilterTabsProps,
} from "./layout/FilterTabs";

export {
	LangProvider,
	type LangProviderProps,
	useLang,
	useT,
} from "./primitives/LangProvider";
export { Term, type TermProps } from "./primitives/Term";
export { Pct, type PctProps } from "./primitives/Pct";
export { Money, type MoneyProps } from "./primitives/Money";
export { Badge, type BadgeProps, type BadgeTone } from "./primitives/Badge";
export { Card, type CardProps } from "./primitives/Card";
export { Eyebrow } from "./primitives/Eyebrow";
export { Skeleton } from "./primitives/Skeleton";

export {
	CATEGORY_ICONS,
	CategoryIcon,
	type CategoryIconProps,
} from "./domain/CategoryIcon";
export { Sparkline, type SparklineProps } from "./domain/Sparkline";
export { HeroTrend, type HeroTrendProps } from "./domain/HeroTrend";
export {
	SpotlightCard,
	type SpotlightCardProps,
	type SpotlightItem,
	SpotlightRow,
	type SpotlightRowProps,
} from "./domain/SpotlightRow";
export { PriceChart, type PriceChartProps } from "./domain/PriceChart";
export {
	GroupChart,
	type GroupChartProps,
	type GroupSeries,
} from "./domain/GroupChart";
export { EventCard, type EventCardProps } from "./domain/EventCard";
export {
	ExpectationTable,
	type ExpectationTableProps,
	surpriseOf,
} from "./domain/ExpectationTable";
export {
	PredictionList,
	type PredictionListProps,
} from "./domain/PredictionList";
export {
	PublisherStats,
	type PublisherStatRow,
	type PublisherStatsProps,
} from "./domain/PublisherStats";
export { VerdictBadge } from "./domain/VerdictBadge";
