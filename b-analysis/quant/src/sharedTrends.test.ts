import type { Group, Trend } from "@toolbox/b-analysis-core";
import { describe, expect, it } from "vitest";
import { type DriverEvent, overlapShare, sharedTrends } from "./sharedTrends";

const group: Group = {
	id: "semis",
	name: { en: "Semis", fr: "Semis" },
	members: ["NVDA", "ASML", "AMD"],
	sharedTrends: [],
};

const trend = (
	id: string,
	ticker: string,
	start: string,
	end: string,
	drivers: string[],
	direction: "up" | "down" = "down",
): Trend => ({
	id,
	ticker,
	start,
	end,
	direction,
	changePct: direction === "up" ? 0.3 : -0.3,
	maxDrawdownPct: 0.05,
	drivers,
	reason: { en: "", fr: "" },
});

const ev = (
	id: string,
	date: string,
	category: DriverEvent["category"],
	title = id,
): DriverEvent => ({
	id,
	date,
	category,
	title: { en: title, fr: title },
});

describe("overlapShare", () => {
	it("is the overlap as a share of the longer trend", () => {
		const a = { start: "2024-01-01", end: "2024-01-11" };
		expect(overlapShare(a, a)).toBe(1);
		expect(
			overlapShare(a, { start: "2024-01-05", end: "2024-01-15" }),
		).toBeCloseTo(0.6, 12);
		expect(
			overlapShare(a, { start: "2024-01-01", end: "2024-03-01" }),
		).toBeLessThan(0.2);
		expect(overlapShare(a, { start: "2024-02-01", end: "2024-03-01" })).toBe(0);
	});
});

describe("sharedTrends", () => {
	const exportBan = ev(
		"ev_export",
		"2024-04-10",
		"legal_regulatory",
		"US export controls",
	);
	const events = new Map<string, DriverEvent[]>([
		["NVDA", [exportBan, ev("ev_nv_earn", "2024-05-22", "earnings")]],
		["ASML", [exportBan, ev("ev_asml_earn", "2024-05-24", "earnings")]],
		["AMD", [ev("ev_amd_prod", "2024-04-12", "product_launch")]],
	]);

	it("links overlapping same-direction trends with a shared event", () => {
		const trends = new Map([
			[
				"NVDA",
				[trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
			[
				"ASML",
				[trend("t_as", "ASML", "2024-04-03", "2024-05-03", ["ev_export"])],
			],
		]);
		expect(sharedTrends(group, trends, events)).toEqual([
			{
				trendIds: ["t_as", "t_nv"],
				start: "2024-04-03",
				end: "2024-05-01",
				direction: "down",
				commonReason: { en: "US export controls", fr: "US export controls" },
				eventIds: ["ev_export"],
			},
		]);
	});
	it("links same-category drivers within ±5 days", () => {
		const trends = new Map([
			[
				"NVDA",
				[
					trend(
						"t_nv",
						"NVDA",
						"2024-05-10",
						"2024-06-20",
						["ev_nv_earn"],
						"up",
					),
				],
			],
			[
				"ASML",
				[
					trend(
						"t_as",
						"ASML",
						"2024-05-12",
						"2024-06-22",
						["ev_asml_earn"],
						"up",
					),
				],
			],
		]);
		const [s] = sharedTrends(group, trends, events);
		expect(s?.eventIds).toEqual(["ev_asml_earn", "ev_nv_earn"]);
		expect(s?.direction).toBe("up");
	});
	it("ignores same category more than 5 days apart", () => {
		const far = new Map(events);
		far.set("ASML", [ev("ev_asml_earn", "2024-05-30", "earnings")]);
		const trends = new Map([
			[
				"NVDA",
				[
					trend(
						"t_nv",
						"NVDA",
						"2024-05-10",
						"2024-06-20",
						["ev_nv_earn"],
						"up",
					),
				],
			],
			[
				"ASML",
				[
					trend(
						"t_as",
						"ASML",
						"2024-05-12",
						"2024-06-22",
						["ev_asml_earn"],
						"up",
					),
				],
			],
		]);
		expect(sharedTrends(group, trends, far)).toEqual([]);
	});
	it("requires the same direction", () => {
		const trends = new Map([
			[
				"NVDA",
				[
					trend(
						"t_nv",
						"NVDA",
						"2024-04-01",
						"2024-05-01",
						["ev_export"],
						"up",
					),
				],
			],
			[
				"ASML",
				[
					trend(
						"t_as",
						"ASML",
						"2024-04-01",
						"2024-05-01",
						["ev_export"],
						"down",
					),
				],
			],
		]);
		expect(sharedTrends(group, trends, events)).toEqual([]);
	});
	it("requires >= 60% overlap", () => {
		const trends = new Map([
			[
				"NVDA",
				[trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
			[
				"ASML",
				[trend("t_as", "ASML", "2024-04-09", "2024-08-01", ["ev_export"])],
			],
		]);
		expect(sharedTrends(group, trends, events)).toEqual([]);
	});
	it("requires a shared driver", () => {
		const trends = new Map([
			[
				"NVDA",
				[trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
			[
				"AMD",
				[trend("t_amd", "AMD", "2024-04-01", "2024-05-01", ["ev_amd_prod"])],
			],
		]);
		expect(sharedTrends(group, trends, events)).toEqual([]);
	});
	it("clusters three members into one shared trend", () => {
		const amdEvents = new Map(events);
		amdEvents.set("AMD", [exportBan]);
		const trends = new Map([
			[
				"NVDA",
				[trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
			[
				"ASML",
				[trend("t_as", "ASML", "2024-04-03", "2024-05-03", ["ev_export"])],
			],
			[
				"AMD",
				[trend("t_amd", "AMD", "2024-04-05", "2024-05-02", ["ev_export"])],
			],
		]);
		const out = sharedTrends(group, trends, amdEvents);
		expect(out).toHaveLength(1);
		expect(out[0]?.trendIds).toEqual(["t_amd", "t_as", "t_nv"]);
		expect(out[0]?.start).toBe("2024-04-05");
		expect(out[0]?.end).toBe("2024-05-01");
	});
	it("only looks at group members", () => {
		const trends = new Map([
			[
				"NVDA",
				[trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
			[
				"INTC",
				[trend("t_in", "INTC", "2024-04-01", "2024-05-01", ["ev_export"])],
			],
		]);
		expect(sharedTrends(group, trends, events)).toEqual([]);
	});
	it("works without event details (shared ids only) and leaves commonReason empty", () => {
		const trends = new Map([
			["NVDA", [trend("t_nv", "NVDA", "2024-04-01", "2024-05-01", ["ev_x"])]],
			["ASML", [trend("t_as", "ASML", "2024-04-01", "2024-05-01", ["ev_x"])]],
		]);
		const [s] = sharedTrends(group, trends, new Map());
		expect(s?.eventIds).toEqual(["ev_x"]);
		expect(s?.commonReason).toEqual({ en: "", fr: "" });
	});
	it("returns separate shared trends sorted by start", () => {
		const trends = new Map([
			[
				"NVDA",
				[
					trend(
						"t_nv2",
						"NVDA",
						"2024-05-10",
						"2024-06-20",
						["ev_nv_earn"],
						"up",
					),
					trend("t_nv1", "NVDA", "2024-04-01", "2024-05-01", ["ev_export"]),
				],
			],
			[
				"ASML",
				[
					trend("t_as1", "ASML", "2024-04-03", "2024-05-03", ["ev_export"]),
					trend(
						"t_as2",
						"ASML",
						"2024-05-12",
						"2024-06-22",
						["ev_asml_earn"],
						"up",
					),
				],
			],
		]);
		expect(sharedTrends(group, trends, events).map((s) => s.trendIds)).toEqual([
			["t_as1", "t_nv1"],
			["t_as2", "t_nv2"],
		]);
	});
});
