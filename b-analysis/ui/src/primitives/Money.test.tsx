import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LangProvider } from "./LangProvider";
import { Money } from "./Money";

const norm = (s: string | null) => (s ?? "").replace(/\s/g, " ");

describe("Money", () => {
	it("formats USD in English and EUR in French", () => {
		const { container } = render(
			<>
				<Money value={493.55} />
				<LangProvider defaultLang="fr">
					<Money value={756.9} currency="EUR" />
				</LangProvider>
			</>,
		);
		const [usd, eur] = container.querySelectorAll("span");
		expect(norm(usd?.textContent ?? null)).toBe("$493.55");
		expect(norm(eur?.textContent ?? null)).toBe("756,90 €");
	});

	it("supports compact notation", () => {
		render(<Money value={11_000_000_000} compact />);
		expect(screen.getByText("$11B")).toBeTruthy();
	});
});
