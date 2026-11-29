import * as Dialog from "@radix-ui/react-dialog";
import { GLOSSARY, type Lang, type TermId, t } from "@toolbox/b-analysis-core";
import { Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { cn } from "../cn";
import { useT } from "../primitives/LangProvider";
import type { StringKey } from "../strings";
import { fuzzyScore } from "./fuzzy";

export type SearchItemKind = "ticker" | "event" | "term" | "group";

export type SearchItem = {
	id: string;
	kind: SearchItemKind;
	label: string;
	sublabel?: string;
	keywords?: string[];
};

export type SearchCommandProps = {
	items: SearchItem[];
	onSelect: (item: SearchItem) => void;
	placeholder?: string;
	limit?: number;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	className?: string;
};

const kindLabel: Record<SearchItemKind, StringKey> = {
	ticker: "searchKindTicker",
	event: "searchKindEvent",
	term: "searchKindTerm",
	group: "searchKindGroup",
};

export const glossarySearchItems = (lang: Lang): SearchItem[] =>
	(Object.keys(GLOSSARY) as TermId[]).map((id) => ({
		id,
		kind: "term",
		label: t(GLOSSARY[id].term, lang),
		sublabel: t(GLOSSARY[id].short, lang),
	}));

export const rankSearchItems = (
	items: SearchItem[],
	query: string,
	limit = 8,
): SearchItem[] =>
	items
		.map((item) => ({
			item,
			score: Math.max(
				fuzzyScore(query, item.label) * 1.2,
				fuzzyScore(query, item.sublabel ?? "") * 0.6,
				...(item.keywords ?? []).map((k) => fuzzyScore(query, k)),
			),
		}))
		.filter((r) => r.score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map((r) => r.item);

const isMac = () =>
	typeof navigator !== "undefined" &&
	/Mac|iPhone|iPad/.test(navigator.platform);

export const SearchCommand = ({
	items,
	onSelect,
	placeholder,
	limit = 8,
	open: controlled,
	onOpenChange,
	className,
}: SearchCommandProps) => {
	const tr = useT();
	const [inner, setInner] = useState(false);
	const open = controlled ?? inner;
	const setOpen = (next: boolean) => {
		setInner(next);
		onOpenChange?.(next);
	};
	const [query, setQuery] = useState("");
	const [active, setActive] = useState(0);
	const results = useMemo(
		() => rankSearchItems(items, query, limit),
		[items, query, limit],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: setOpen only closes over `open`
	useEffect(() => {
		const onKey = (e: globalThis.KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setOpen(!open);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [open]);

	useEffect(() => {
		if (!open) {
			setQuery("");
			setActive(0);
		}
	}, [open]);

	const choose = (item: SearchItem | undefined) => {
		if (!item) return;
		onSelect(item);
		setOpen(false);
	};

	const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setActive((i) => Math.min(i + 1, results.length - 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActive((i) => Math.max(i - 1, 0));
		} else if (e.key === "Enter") {
			e.preventDefault();
			choose(results[active]);
		}
	};

	const text = placeholder ?? tr("searchPlaceholder");

	return (
		<Dialog.Root open={open} onOpenChange={setOpen}>
			<Dialog.Trigger asChild>
				<button
					type="button"
					className={cn(
						"flex w-full max-w-xl items-center gap-3 rounded-full border border-line bg-card px-5 py-3 text-left text-muted shadow-pill transition hover:border-fg/20",
						className,
					)}
				>
					<Search className="h-5 w-5 shrink-0" aria-hidden />
					<span className="flex-1 truncate text-[15px]">{text}</span>
					<kbd className="rounded-md border border-line px-2 py-0.5 font-sans text-xs text-muted">
						{isMac() ? "⌘ K" : "Ctrl K"}
					</kbd>
				</button>
			</Dialog.Trigger>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" />
				<Dialog.Content
					aria-describedby={undefined}
					className="fixed left-1/2 top-[12vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-card text-fg shadow-pill"
				>
					<Dialog.Title className="sr-only">{text}</Dialog.Title>
					<div className="flex items-center gap-3 border-b border-line px-5">
						<Search className="h-5 w-5 text-muted" aria-hidden />
						<input
							// biome-ignore lint/a11y/noAutofocus: a command palette must take focus when it opens
							autoFocus
							role="combobox"
							aria-expanded
							aria-controls="bana-search-results"
							aria-activedescendant={
								results[active] ? `bana-search-${active}` : undefined
							}
							value={query}
							onChange={(e) => {
								setQuery(e.target.value);
								setActive(0);
							}}
							onKeyDown={onInputKey}
							placeholder={text}
							className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
						/>
					</div>
					<div
						id="bana-search-results"
						// biome-ignore lint/a11y/useSemanticElements: combobox listbox driven by aria-activedescendant
						role="listbox"
						tabIndex={-1}
						className="max-h-96 overflow-y-auto p-2"
					>
						{results.length === 0 && (
							<p className="px-3 py-6 text-center text-sm text-muted">
								{tr("searchNoResults")}
							</p>
						)}
						{results.map((item, i) => (
							<div
								key={`${item.kind}:${item.id}`}
								id={`bana-search-${i}`}
								// biome-ignore lint/a11y/useSemanticElements: option of the listbox above
								role="option"
								aria-selected={i === active}
								onMouseMove={() => setActive(i)}
								onClick={() => choose(item)}
								onKeyDown={() => {}}
								tabIndex={-1}
								className={cn(
									"flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5",
									i === active && "bg-subtle",
								)}
							>
								<span className="min-w-0 flex-1">
									<span className="block truncate font-medium">
										{item.label}
									</span>
									{item.sublabel && (
										<span className="block truncate text-sm text-muted">
											{item.sublabel}
										</span>
									)}
								</span>
								<span className="text-xs font-semibold uppercase tracking-wider text-muted">
									{tr(kindLabel[item.kind])}
								</span>
							</div>
						))}
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
};
