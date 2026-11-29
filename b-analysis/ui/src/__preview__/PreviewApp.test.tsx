import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PreviewApp } from "./PreviewApp";

vi.mock("lightweight-charts", () => {
	const series = () => ({ setData: vi.fn(), priceToCoordinate: () => 100 });
	const createChart = () => ({
		addHistogramSeries: series,
		addLineSeries: series,
		addAreaSeries: series,
		addCandlestickSeries: series,
		priceScale: () => ({ applyOptions: vi.fn() }),
		timeScale: () => ({
			fitContent: vi.fn(),
			timeToCoordinate: () => 50,
			subscribeVisibleLogicalRangeChange: vi.fn(),
			unsubscribeVisibleLogicalRangeChange: vi.fn(),
			subscribeSizeChange: vi.fn(),
			unsubscribeSizeChange: vi.fn(),
		}),
		remove: vi.fn(),
	});
	return { createChart };
});

describe("preview page", () => {
	const errors: unknown[] = [];
	beforeEach(() => {
		errors.length = 0;
		vi.spyOn(console, "error").mockImplementation((...args) =>
			errors.push(args),
		);
		vi.spyOn(console, "warn").mockImplementation((...args) =>
			errors.push(args),
		);
	});
	afterEach(() => vi.restoreAllMocks());

	it("renders every component without console errors", async () => {
		render(<PreviewApp />);
		for (const name of [
			"PriceChart",
			"EventCard",
			"ExpectationTable",
			"PublisherStats",
			"PredictionList",
			"GroupChart",
			"Primitives",
		]) {
			expect(screen.getByRole("heading", { name })).toBeTruthy();
		}
		expect(screen.getByText("NVDA in 2023")).toBeTruthy();
		expect(screen.getByRole("heading", { name: "Spotlight" })).toBeTruthy();
		expect(screen.getAllByRole("tab").length).toBe(4);
		await new Promise((r) => setTimeout(r, 50));
		expect(errors).toEqual([]);
	});
});
