// biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colors to measure width
const ANSI = /\u001b\[[0-9;]*m/g;

const width = (s: string) => s.replace(ANSI, "").length;

const pad = (s: string, w: number, right: boolean) => {
	const fill = " ".repeat(Math.max(0, w - width(s)));
	return right ? fill + s : s + fill;
};

/** Plain aligned table; columns after the first are right-aligned when numeric-looking. */
export const table = (head: string[], rows: string[][]): string => {
	const widths = head.map((h, i) =>
		Math.max(width(h), ...rows.map((r) => width(r[i] ?? ""))),
	);
	const numeric = head.map(
		(_, i) => i > 0 && rows.every((r) => /^[\d\s+~/().,-]*$/.test(r[i] ?? "")),
	);
	const line = (r: string[]) =>
		r
			.map((c, i) => pad(c, widths[i] ?? 0, numeric[i] ?? false))
			.join("  ")
			.trimEnd();
	return [
		line(head),
		widths.map((w) => "─".repeat(w)).join("  "),
		...rows.map(line),
	].join("\n");
};

export const bytes = (n: number): string => {
	if (n < 1024) return `${n} B`;
	if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
	if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
	return `${(n / 1024 ** 3).toFixed(2)} GB`;
};
