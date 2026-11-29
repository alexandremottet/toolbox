import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
	SearchCommand,
	type SearchItem,
	glossarySearchItems,
	rankSearchItems,
} from "./SearchCommand";
import { fuzzyScore } from "./fuzzy";

const items: SearchItem[] = [
	{ id: "NVDA", kind: "ticker", label: "NVDA", sublabel: "NVIDIA Corporation" },
	{ id: "ASML", kind: "ticker", label: "ASML", sublabel: "ASML Holding" },
	{
		id: "ev1",
		kind: "event",
		label: "US tightens AI-chip export rules to China",
	},
	{ id: "abnormal_return", kind: "term", label: "Abnormal return" },
];

const openPalette = () =>
	fireEvent.keyDown(window, { key: "k", ctrlKey: true });

describe("fuzzy matching", () => {
	it("ranks prefix above substring above subsequence", () => {
		expect(fuzzyScore("nv", "NVDA")).toBeGreaterThan(fuzzyScore("nv", "ANVIL"));
		expect(fuzzyScore("nda", "NVDA")).toBeGreaterThan(0);
		expect(fuzzyScore("xyz", "NVDA")).toBe(0);
		expect(fuzzyScore("etude", "Étude d’événement")).toBeGreaterThan(0);
	});

	it("finds tickers, events and terms", () => {
		expect(rankSearchItems(items, "nvda")[0]?.id).toBe("NVDA");
		expect(rankSearchItems(items, "export")[0]?.id).toBe("ev1");
		expect(rankSearchItems(items, "abn ret")[0]?.id).toBe("abnormal_return");
		expect(
			glossarySearchItems("fr").some((i) => i.label === "Rendement anormal"),
		).toBe(true);
	});
});

describe("SearchCommand", () => {
	it("shows the Ctrl K hint on the search pill", () => {
		render(<SearchCommand items={items} onSelect={() => {}} />);
		expect(screen.getByText("Ctrl K")).toBeTruthy();
	});

	it("opens with Ctrl+K, moves with arrows and selects with Enter", async () => {
		const onSelect = vi.fn();
		render(<SearchCommand items={items} onSelect={onSelect} />);
		expect(screen.queryByRole("combobox")).toBeNull();
		openPalette();
		const input = await screen.findByRole("combobox");
		fireEvent.change(input, { target: { value: "a" } });
		const options = screen.getAllByRole("option");
		expect(options.length).toBeGreaterThan(1);
		expect(options[0]?.getAttribute("aria-selected")).toBe("true");
		fireEvent.keyDown(input, { key: "ArrowDown" });
		expect(
			screen.getAllByRole("option")[1]?.getAttribute("aria-selected"),
		).toBe("true");
		fireEvent.keyDown(input, { key: "ArrowUp" });
		fireEvent.keyDown(input, { key: "ArrowDown" });
		const expected = screen.getAllByRole("option")[1]?.textContent;
		fireEvent.keyDown(input, { key: "Enter" });
		expect(onSelect).toHaveBeenCalledTimes(1);
		expect(expected).toContain(onSelect.mock.calls[0]?.[0].label);
		expect(screen.queryByRole("combobox")).toBeNull();
	});

	it("narrows results as you type", async () => {
		render(<SearchCommand items={items} onSelect={() => {}} />);
		openPalette();
		const input = await screen.findByRole("combobox");
		fireEvent.change(input, { target: { value: "asml" } });
		const options = screen.getAllByRole("option");
		expect(options[0]?.textContent).toContain("ASML");
	});
});
