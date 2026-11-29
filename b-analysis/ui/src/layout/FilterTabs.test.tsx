import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { FilterTabs } from "./FilterTabs";

const tabs = [
	{ id: "all", label: "All" },
	{ id: "earnings", label: "Earnings" },
	{ id: "macro", label: "Macro" },
];

const Controlled = ({ onChange }: { onChange: (id: string) => void }) => {
	const [value, setValue] = useState("all");
	return (
		<FilterTabs
			tabs={tabs}
			value={value}
			onChange={(id) => {
				setValue(id);
				onChange(id);
			}}
			right={<span>slot</span>}
		/>
	);
};

describe("FilterTabs", () => {
	it("marks the selected tab and reports clicks", () => {
		const onChange = vi.fn();
		render(<Controlled onChange={onChange} />);
		expect(
			screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected"),
		).toBe("true");
		fireEvent.click(screen.getByRole("tab", { name: "Earnings" }));
		expect(onChange).toHaveBeenCalledWith("earnings");
		expect(
			screen
				.getByRole("tab", { name: "Earnings" })
				.getAttribute("aria-selected"),
		).toBe("true");
		expect(
			screen.getByRole("tab", { name: "All" }).getAttribute("aria-selected"),
		).toBe("false");
	});

	it("moves with arrow keys and wraps around", () => {
		const onChange = vi.fn();
		render(<Controlled onChange={onChange} />);
		fireEvent.keyDown(screen.getByRole("tab", { name: "All" }), {
			key: "ArrowLeft",
		});
		expect(onChange).toHaveBeenLastCalledWith("macro");
		fireEvent.keyDown(screen.getByRole("tab", { name: "Macro" }), {
			key: "ArrowRight",
		});
		expect(onChange).toHaveBeenLastCalledWith("all");
	});

	it("renders the right-side slot", () => {
		render(<Controlled onChange={() => {}} />);
		expect(screen.getByText("slot")).toBeTruthy();
	});
});
