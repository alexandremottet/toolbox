import { fireEvent, render, screen } from "@testing-library/react";
import type { TermId } from "@toolbox/b-analysis-core";
import { describe, expect, it, vi } from "vitest";
import { LangProvider } from "./LangProvider";
import { Term } from "./Term";

const renderTerm = (lang: "en" | "fr", id: TermId = "abnormal_return") =>
	render(
		<LangProvider defaultLang={lang}>
			<Term id={id} />
		</LangProvider>,
	);

describe("Term", () => {
	it("renders the glossary label and the short definition in English", async () => {
		renderTerm("en");
		expect(screen.getByText("Abnormal return")).toBeTruthy();
		fireEvent.focus(screen.getByRole("button"));
		const tip = await screen.findByRole("tooltip");
		expect(tip.textContent).toContain(
			"The part of a stock move that the market does not explain.",
		);
	});

	it("renders the French label and definition", async () => {
		renderTerm("fr");
		expect(screen.getByText("Rendement anormal")).toBeTruthy();
		fireEvent.focus(screen.getByRole("button"));
		const tip = await screen.findByRole("tooltip");
		expect(tip.textContent).toContain("La part du mouvement");
	});

	it("keeps custom children as the label", () => {
		render(<Term id="car">CAR</Term>);
		expect(screen.getByText("CAR")).toBeTruthy();
	});

	it("opens a popover with the long text and a glossary link on click", async () => {
		render(
			<LangProvider glossaryHref={(id) => `/g/${id}`}>
				<Term id="beta" />
			</LangProvider>,
		);
		fireEvent.click(screen.getByRole("button"));
		const link = await screen.findByRole("link", { name: /open in glossary/i });
		expect(link.getAttribute("href")).toBe("/g/beta");
		expect(screen.getByText(/Beta 1.5 means/)).toBeTruthy();
	});

	it("throws on an unknown id in dev", () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(() => render(<Term id={"not_a_term" as TermId} />)).toThrow(
			/Unknown glossary term/,
		);
		spy.mockRestore();
	});
});
