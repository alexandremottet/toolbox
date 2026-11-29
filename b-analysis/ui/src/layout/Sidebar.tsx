import { LANGS } from "@toolbox/b-analysis-core";
import {
	Bell,
	Calendar,
	ChartCandlestick,
	Compass,
	House,
	Layers,
	type LucideIcon,
	Newspaper,
	PanelLeft,
	Scale,
	Star,
	Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";
import { useLang, useT } from "../primitives/LangProvider";
import type { StringKey } from "../strings";
import { useShell } from "./AppShell";

export const SIDEBAR_ITEMS = [
	"home",
	"explore",
	"moves",
	"stocks",
	"groups",
	"events",
	"methods",
	"watchlist",
	"calendar",
	"updates",
] as const;
export type SidebarItemId = (typeof SIDEBAR_ITEMS)[number];

type Item = { id: SidebarItemId; label: StringKey; icon: LucideIcon };
type Section = { title?: StringKey; items: Item[] };

const SECTIONS: Section[] = [
	{
		items: [
			{ id: "home", label: "navHome", icon: House },
			{ id: "explore", label: "navExplore", icon: Compass },
			{ id: "moves", label: "navMoves", icon: Zap },
		],
	},
	{
		title: "sectionLibrary",
		items: [
			{ id: "stocks", label: "navStocks", icon: ChartCandlestick },
			{ id: "groups", label: "navGroups", icon: Layers },
			{ id: "events", label: "navEvents", icon: Newspaper },
			{ id: "methods", label: "navMethods", icon: Scale },
		],
	},
	{
		title: "sectionYourStuff",
		items: [
			{ id: "watchlist", label: "navWatchlist", icon: Star },
			{ id: "calendar", label: "navCalendar", icon: Calendar },
			{ id: "updates", label: "navUpdates", icon: Bell },
		],
	},
];

export type SidebarProps = {
	active?: SidebarItemId;
	onNavigate?: (id: SidebarItemId) => void;
	hrefFor?: (id: SidebarItemId) => string;
	brand?: ReactNode;
	counts?: Partial<Record<SidebarItemId, number>>;
};

const Logo = () => (
	<svg viewBox="0 0 24 24" className="h-7 w-7 shrink-0" aria-hidden="true">
		<path d="M12 2 22 12 12 22 2 12Z" className="fill-accent" />
		<path d="M12 2 22 12 12 12Z" className="fill-fg" />
		<path d="M7 12h10l-5 5Z" className="fill-bg" />
	</svg>
);

export const Sidebar = ({
	active,
	onNavigate,
	hrefFor,
	brand,
	counts,
}: SidebarProps) => {
	const { collapsed, toggle } = useShell();
	const { lang, setLang } = useLang();
	const tr = useT();

	return (
		<nav className="flex h-full flex-col px-3 py-4" aria-label="Main">
			<div
				className={cn(
					"mb-6 flex items-center gap-2 px-2",
					collapsed && "flex-col",
				)}
			>
				<Logo />
				{!collapsed && (
					<span className="flex-1 truncate text-lg font-bold tracking-tight">
						{brand ?? tr("appName")}
					</span>
				)}
				{toggle && (
					<button
						type="button"
						onClick={toggle}
						aria-label={tr(collapsed ? "expandSidebar" : "collapseSidebar")}
						className="grid h-9 w-9 place-items-center rounded-full bg-subtle text-muted hover:text-fg"
					>
						<PanelLeft className="h-4 w-4" />
					</button>
				)}
			</div>

			<div className="flex-1 space-y-6 overflow-y-auto">
				{SECTIONS.map((section) => (
					<div key={section.title ?? "main"}>
						{section.title && !collapsed && (
							<p className="mb-1 px-3 text-sm font-medium text-muted">
								{tr(section.title)}
							</p>
						)}
						<ul className="space-y-0.5">
							{section.items.map(({ id, label, icon: Icon }) => {
								const isActive = id === active;
								const count = counts?.[id];
								const body = (
									<>
										<Icon
											className={cn(
												"h-5 w-5 shrink-0",
												isActive ? "text-accent" : "text-muted",
											)}
											aria-hidden
										/>
										{!collapsed && (
											<span className="flex-1 truncate">{tr(label)}</span>
										)}
										{!collapsed && count !== undefined && count > 0 && (
											<span className="tabular rounded-full bg-accent px-1.5 text-xs text-accent-fg">
												{count}
											</span>
										)}
									</>
								);
								const cls = cn(
									"flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium transition-colors",
									collapsed && "justify-center px-0",
									isActive
										? "bg-subtle text-fg"
										: "text-fg/80 hover:bg-subtle/70 hover:text-fg",
								);
								return (
									<li key={id}>
										{hrefFor ? (
											<a
												href={hrefFor(id)}
												onClick={() => onNavigate?.(id)}
												aria-current={isActive ? "page" : undefined}
												title={collapsed ? tr(label) : undefined}
												className={cls}
											>
												{body}
											</a>
										) : (
											<button
												type="button"
												onClick={() => onNavigate?.(id)}
												aria-current={isActive ? "page" : undefined}
												title={collapsed ? tr(label) : undefined}
												className={cls}
											>
												{body}
											</button>
										)}
									</li>
								);
							})}
						</ul>
					</div>
				))}
			</div>

			<div className="mt-4 border-t border-line pt-4">
				<fieldset
					className={cn(
						"flex rounded-full bg-subtle p-1 text-xs font-semibold",
						collapsed && "flex-col rounded-2xl",
					)}
				>
					<legend className="sr-only">{tr("language")}</legend>
					{LANGS.map((l) => (
						<button
							key={l}
							type="button"
							aria-pressed={lang === l}
							onClick={() => setLang(l)}
							className={cn(
								"flex-1 rounded-full px-3 py-1.5 uppercase transition-colors",
								lang === l
									? "bg-card text-fg shadow-soft"
									: "text-muted hover:text-fg",
							)}
						>
							{l}
						</button>
					))}
				</fieldset>
			</div>
		</nav>
	);
};
