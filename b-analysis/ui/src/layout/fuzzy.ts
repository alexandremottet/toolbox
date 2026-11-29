const norm = (s: string) =>
	s
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();

export const fuzzyScore = (query: string, text: string): number => {
	const q = norm(query.trim());
	const s = norm(text);
	if (!q) return 1;
	if (s === q) return 1000;
	if (s.startsWith(q)) return 500 - s.length;
	const at = s.indexOf(q);
	if (at >= 0) return 300 - at;
	let score = 0;
	let pos = 0;
	let streak = 0;
	for (const ch of q) {
		const found = s.indexOf(ch, pos);
		if (found < 0) return 0;
		streak = found === pos ? streak + 1 : 0;
		score += 1 + streak * 2;
		pos = found + 1;
	}
	return score;
};
