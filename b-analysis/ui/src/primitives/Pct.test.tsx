import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { formatPct } from "../format";
import { LangProvider } from "./LangProvider";
import { Pct } from "./Pct";

describe("formatPct", () => {
	it("formats signed percentages from decimals", () => {
		expect(formatPct(0.034, "en")).toBe("+3.4%");
		expect(formatPct(-0.0468, "en")).toBe("−4.7%");
		expect(formatPct(0, "en")).toBe("0.0%");
		expect(formatPct(0.2437, "en", 2)).toBe("+24.37%");
	});

	it("uses French conventions", () => {
		expect(formatPct(0.034, "fr").replace(/\s/g, " ")).toBe("+3,4 %");
	});
});

describe("Pct", () => {
	it("colours up, down and flat values", () => {
		render(
			<>
				<Pct value={0.1} />
				<Pct value={-0.1} />
				<Pct value={0} />
			</>,
		);
		expect(screen.getByText("+10.0%").className).toContain("text-up");
		expect(screen.getByText("−10.0%").className).toContain("text-down");
		expect(screen.getByText("0.0%").className).toContain("text-muted");
	});

	it("can be rendered without colour", () => {
		render(<Pct value={0.1} colored={false} />);
		expect(screen.getByText("+10.0%").className).not.toContain("text-up");
	});

	it("shows a vs-index sub-line with a glossary term", () => {
		render(
			<LangProvider defaultLang="fr">
				<Pct value={0.2437} vsIndex={0.2358} />
			</LangProvider>,
		);
		expect(screen.getByText("vs indice")).toBeTruthy();
		expect(
			screen.getByRole("button", { name: /Rendement anormal/ }),
		).toBeTruthy();
	});
});
