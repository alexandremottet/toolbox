const rotl = (n: number, s: number) => (n << s) | (n >>> (32 - s));

export const sha1 = (input: string): string => {
	const bytes = new TextEncoder().encode(input);
	const len = bytes.length;
	const words = new Uint32Array((((len + 8) >> 6) + 1) * 16);
	for (let i = 0; i < len; i++)
		words[i >> 2]! |= bytes[i]! << (24 - (i % 4) * 8);
	words[len >> 2]! |= 0x80 << (24 - (len % 4) * 8);
	words[words.length - 1] = len * 8;
	let [h0, h1, h2, h3, h4] = [
		0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0,
	];
	const w = new Uint32Array(80);
	for (let i = 0; i < words.length; i += 16) {
		for (let j = 0; j < 16; j++) w[j] = words[i + j]!;
		for (let j = 16; j < 80; j++)
			w[j] = rotl(w[j - 3]! ^ w[j - 8]! ^ w[j - 14]! ^ w[j - 16]!, 1);
		let [a, b, c, d, e] = [h0, h1, h2, h3, h4];
		for (let j = 0; j < 80; j++) {
			const [f, k] =
				j < 20
					? [(b & c) | (~b & d), 0x5a827999]
					: j < 40
						? [b ^ c ^ d, 0x6ed9eba1]
						: j < 60
							? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
							: [b ^ c ^ d, 0xca62c1d6];
			const tmp = (rotl(a, 5) + f + e + k + w[j]!) | 0;
			e = d;
			d = c;
			c = rotl(b, 30);
			b = a;
			a = tmp;
		}
		h0 = (h0 + a) | 0;
		h1 = (h1 + b) | 0;
		h2 = (h2 + c) | 0;
		h3 = (h3 + d) | 0;
		h4 = (h4 + e) | 0;
	}
	return [h0, h1, h2, h3, h4]
		.map((h) => (h >>> 0).toString(16).padStart(8, "0"))
		.join("");
};

const shortHash = (...parts: string[]): string =>
	sha1(parts.join("|")).slice(0, 12);

export const eventId = (
	ticker: string,
	date: string,
	category: string,
	firstSourceUrl = "",
): string => `ev_${shortHash(ticker, date, category, firstSourceUrl)}`;

export const predictionId = (sourceUrl: string, quote: string): string =>
	`pr_${shortHash(sourceUrl, quote.trim().toLowerCase())}`;

export const trendId = (
	ticker: string,
	start: string,
	direction: string,
): string => `tr_${shortHash(ticker, start, direction)}`;
