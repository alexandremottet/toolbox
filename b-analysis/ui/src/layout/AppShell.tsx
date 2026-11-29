import {
	type ReactNode,
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";
import { cn } from "../cn";

type ShellContextValue = {
	collapsed: boolean;
	toggle: (() => void) | undefined;
};

const ShellContext = createContext<ShellContextValue>({
	collapsed: false,
	toggle: undefined,
});

export const useShell = () => useContext(ShellContext);

export type AppShellProps = {
	sidebar: ReactNode;
	topbar?: ReactNode;
	children: ReactNode;
	collapsed?: boolean;
	defaultCollapsed?: boolean;
	onCollapsedChange?: (collapsed: boolean) => void;
	className?: string;
};

export const AppShell = ({
	sidebar,
	topbar,
	children,
	collapsed: controlled,
	defaultCollapsed = false,
	onCollapsedChange,
	className,
}: AppShellProps) => {
	const [inner, setInner] = useState(defaultCollapsed);
	const collapsed = controlled ?? inner;
	const toggle = useCallback(() => {
		setInner(!collapsed);
		onCollapsedChange?.(!collapsed);
	}, [collapsed, onCollapsedChange]);
	const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle]);

	return (
		<ShellContext.Provider value={value}>
			<div className={cn("flex min-h-screen bg-bg text-fg", className)}>
				<aside
					className={cn(
						"sticky top-0 h-screen shrink-0 border-r border-line bg-sidebar transition-[width] duration-200",
						collapsed ? "w-[72px]" : "w-64",
					)}
				>
					{sidebar}
				</aside>
				<div className="flex min-w-0 flex-1 flex-col">
					{topbar && (
						<header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
							{topbar}
						</header>
					)}
					<main className="min-w-0 flex-1">{children}</main>
				</div>
			</div>
		</ShellContext.Provider>
	);
};
