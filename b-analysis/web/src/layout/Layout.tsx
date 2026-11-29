import { t as tl } from "@toolbox/b-analysis-core";
import {
	AppShell,
	SearchCommand,
	type SearchItem,
	Sidebar,
	type SidebarItemId,
	glossarySearchItems,
	useLang,
} from "@toolbox/b-analysis-ui";
import { launcherUrl } from "@toolbox/platform";
import { House, Moon, Sun } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { EmptyDictionary, ErrorState, Loading } from "../components/States";
import { uniqueEvents } from "../data/derive";
import { useAllEvents, useIndex, useRuns } from "../data/hooks";
import { useDataSource } from "../data/source";
import { useAppT } from "../i18n/useAppT";
import { useDarkMode } from "../lib/theme";
import { useLinkInterceptor } from "../lib/useLinkInterceptor";

const ROUTES: Record<SidebarItemId, string> = {
	home: "/",
	explore: "/explore",
	moves: "/moves",
	stocks: "/stocks",
	groups: "/groups",
	events: "/events",
	methods: "/methods",
	watchlist: "/watchlist",
	calendar: "/calendar",
	updates: "/updates",
};

const activeFor = (path: string): SidebarItemId | undefined => {
	const first = path.split("/")[1] ?? "";
	if (first === "") return "home";
	return (Object.keys(ROUTES) as SidebarItemId[]).find((id) => id === first);
};

const useSearchItems = (): SearchItem[] => {
	const { lang } = useLang();
	const index = useIndex();
	const events = useAllEvents();
	return useMemo(() => {
		const stocks: SearchItem[] = (index.data?.stocks ?? []).map((s) => ({
			id: s.ticker,
			kind: "ticker",
			label: s.ticker,
			sublabel: s.name,
			keywords: [s.name, s.fmpSymbol],
		}));
		const groups: SearchItem[] = (index.data?.groups ?? []).map((g) => ({
			id: g.id,
			kind: "group",
			label: tl(g.name, lang),
			sublabel: g.members.join(", "),
			keywords: [g.id, g.name.en, g.name.fr],
		}));
		const evs: SearchItem[] = uniqueEvents(events.data ?? []).map((e) => ({
			id: e.id,
			kind: "event",
			label: tl(e.title, lang),
			sublabel: `${e.tickers.join(", ")} · ${e.date}`,
			keywords: [...e.tickers, e.title.en, e.title.fr],
		}));
		return [...stocks, ...groups, ...evs, ...glossarySearchItems(lang)];
	}, [index.data, events.data, lang]);
};

const hrefFor = (id: SidebarItemId) => ROUTES[id];

const LAUNCHER = launcherUrl();

export const Layout = () => {
	useLinkInterceptor();
	const t = useAppT();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const [dark, setDark] = useDarkMode();
	const index = useIndex();
	const runs = useRuns();
	const items = useSearchItems();
	const { baseUrl } = useDataSource();
	const [dataUrl, setDataUrl] = useState<string>();

	useEffect(() => {
		void baseUrl.then(setDataUrl);
	}, [baseUrl]);

	useEffect(() => {
		if (!window.location.hash) window.scrollTo(0, 0);
	}, [pathname]);

	const warned = useMemo(() => {
		const last = new Map<string, number>();
		for (const r of runs.data ?? []) last.set(r.ticker, r.warnings.length);
		return [...last.values()].filter((n) => n > 0).length;
	}, [runs.data]);

	const onSelect = (item: SearchItem) => {
		const to =
			item.kind === "ticker"
				? `/stocks/${item.id}`
				: item.kind === "group"
					? `/groups/${item.id}`
					: item.kind === "event"
						? `/events/${item.id}`
						: `/glossary#${item.id}`;
		navigate(to);
	};

	const allowEmpty = pathname.startsWith("/glossary");
	let body = (
		<Suspense fallback={<Loading />}>
			<Outlet />
		</Suspense>
	);
	if (index.isPending && !allowEmpty) body = <Loading />;
	else if (index.isError && !allowEmpty)
		body = <ErrorState error={index.error} url={dataUrl} />;
	else if (index.data && index.data.stocks.length === 0 && !allowEmpty)
		body = <EmptyDictionary />;

	return (
		<AppShell
			sidebar={
				<Sidebar
					active={activeFor(pathname)}
					hrefFor={hrefFor}
					counts={{ updates: warned }}
				/>
			}
			topbar={
				<div className="relative flex items-center justify-center gap-4 px-8 py-3">
					{LAUNCHER && (
						<a
							href={LAUNCHER}
							aria-label="Toolbox"
							title="Toolbox"
							className="absolute left-8 grid h-9 w-9 place-items-center rounded-full bg-subtle text-muted hover:text-fg"
						>
							<House className="h-4 w-4" />
						</a>
					)}
					<SearchCommand items={items} onSelect={onSelect} />
					<button
						type="button"
						aria-label={t("toggleTheme")}
						onClick={() => setDark(!dark)}
						className="absolute right-8 grid h-9 w-9 place-items-center rounded-full bg-subtle text-muted hover:text-fg"
					>
						{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
					</button>
				</div>
			}
		>
			{body}
		</AppShell>
	);
};
