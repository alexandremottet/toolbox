import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { cn } from "../cn";

export type FilterTab<T extends string = string> = {
	id: T;
	label: ReactNode;
	icon?: LucideIcon;
};

export type FilterTabsProps<T extends string = string> = {
	tabs: FilterTab<T>[];
	value: T;
	onChange: (id: T) => void;
	right?: ReactNode;
	label?: string;
	className?: string;
};

export const FilterTabs = <T extends string>({
	tabs,
	value,
	onChange,
	right,
	label = "Filter",
	className,
}: FilterTabsProps<T>) => {
	const refs = useRef<(HTMLButtonElement | null)[]>([]);
	const onKey = (e: KeyboardEvent, index: number) => {
		const delta = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
		if (!delta) return;
		e.preventDefault();
		const next = (index + delta + tabs.length) % tabs.length;
		const tab = tabs[next];
		if (!tab) return;
		onChange(tab.id);
		refs.current[next]?.focus();
	};

	return (
		<div
			className={cn(
				"flex flex-wrap items-center justify-center gap-4",
				className,
			)}
		>
			<div
				role="tablist"
				aria-label={label}
				className="inline-flex rounded-2xl border border-line bg-subtle/70 p-1 shadow-soft"
			>
				{tabs.map(({ id, label: tabLabel, icon: Icon }, i) => {
					const selected = id === value;
					return (
						<button
							key={id}
							ref={(el) => {
								refs.current[i] = el;
							}}
							type="button"
							role="tab"
							aria-selected={selected}
							tabIndex={selected ? 0 : -1}
							onClick={() => onChange(id)}
							onKeyDown={(e) => onKey(e, i)}
							className={cn(
								"inline-flex min-w-[7rem] items-center justify-center gap-2 rounded-xl px-5 py-2 text-[15px] font-medium transition",
								selected
									? "bg-card text-fg shadow-soft"
									: "text-muted hover:text-fg",
							)}
						>
							{Icon && <Icon className="h-4 w-4" aria-hidden />}
							{tabLabel}
						</button>
					);
				})}
			</div>
			{right}
		</div>
	);
};

export type FilterMenuOption<T extends string = string> = {
	id: T;
	label: ReactNode;
};

export type FilterMenuProps<T extends string = string> = {
	label: ReactNode;
	options: FilterMenuOption<T>[];
	value?: T;
	onChange: (id: T) => void;
};

export const FilterMenu = <T extends string>({
	label,
	options,
	value,
	onChange,
}: FilterMenuProps<T>) => {
	const current = options.find((o) => o.id === value);
	return (
		<DropdownMenu.Root>
			<DropdownMenu.Trigger className="inline-flex items-center gap-2 rounded-2xl border border-line bg-card px-4 py-2.5 text-[15px] font-semibold shadow-soft outline-none hover:border-fg/20">
				{current?.label ?? label}
				<ChevronDown className="h-4 w-4 text-muted" aria-hidden />
			</DropdownMenu.Trigger>
			<DropdownMenu.Portal>
				<DropdownMenu.Content
					align="end"
					sideOffset={8}
					className="z-50 min-w-[12rem] rounded-2xl border border-line bg-card p-1.5 text-fg shadow-pill"
				>
					{options.map((o) => (
						<DropdownMenu.Item
							key={o.id}
							onSelect={() => onChange(o.id)}
							className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm outline-none data-[highlighted]:bg-subtle"
						>
							{o.label}
							{o.id === value && (
								<Check className="h-4 w-4 text-accent" aria-hidden />
							)}
						</DropdownMenu.Item>
					))}
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	);
};
