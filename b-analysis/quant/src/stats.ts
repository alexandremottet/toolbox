/** Wilson score interval for k successes out of n (k may be fractional, e.g. half-credit for "partly"). */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
	if (n <= 0) return [0, 1];
	const p = k / n;
	const z2 = z * z;
	const denom = 1 + z2 / n;
	const center = (p + z2 / (2 * n)) / denom;
	const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
	return [Math.max(0, center - half), Math.min(1, center + half)];
}

export const mean = (xs: readonly number[]): number =>
	xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0;

/** Simple moving average of `values` over the `n` values ending at index i; undefined without enough history. */
export function sma(
	values: readonly number[],
	i: number,
	n: number,
): number | undefined {
	if (i < n - 1 || i >= values.length) return undefined;
	let s = 0;
	for (let j = i - n + 1; j <= i; j++) s += values[j] as number;
	return s / n;
}

export interface HacOls {
	alpha: number;
	beta: number;
	/** Newey-West standard error of alpha */
	seAlpha: number;
	tAlpha: number;
	r2: number;
	n: number;
	lags: number;
}

/** Newey-West automatic lag: floor(4 (n/100)^(2/9)). */
export const neweyWestLags = (n: number): number =>
	Math.floor(4 * (n / 100) ** (2 / 9));

/** OLS y = alpha + beta·x with Newey-West (Bartlett kernel) HAC standard errors. */
export function olsHac(
	xs: readonly number[],
	ys: readonly number[],
	lags?: number,
): HacOls | undefined {
	const n = Math.min(xs.length, ys.length);
	if (n < 10) return undefined;
	let sx = 0;
	let sy = 0;
	let sxx = 0;
	for (let i = 0; i < n; i++) {
		const x = xs[i] as number;
		sx += x;
		sy += ys[i] as number;
		sxx += x * x;
	}
	const mx = sx / n;
	const my = sy / n;
	let cxx = 0;
	let cxy = 0;
	for (let i = 0; i < n; i++) {
		const dx = (xs[i] as number) - mx;
		cxx += dx * dx;
		cxy += dx * ((ys[i] as number) - my);
	}
	if (!(cxx > 0)) return undefined;
	const beta = cxy / cxx;
	const alpha = my - beta * mx;
	const e: number[] = [];
	let ssr = 0;
	let sst = 0;
	for (let i = 0; i < n; i++) {
		const r = (ys[i] as number) - alpha - beta * (xs[i] as number);
		e.push(r);
		ssr += r * r;
		sst += ((ys[i] as number) - my) ** 2;
	}
	const L = lags ?? neweyWestLags(n);
	// S = Σ_l w_l Σ_t e_t e_{t-l} (x_t x_{t-l}ᵀ + x_{t-l} x_tᵀ), with x_t = (1, x_t)
	let s00 = 0;
	let s01 = 0;
	let s11 = 0;
	for (let l = 0; l <= L; l++) {
		const w = l === 0 ? 1 : 1 - l / (L + 1);
		let a00 = 0;
		let a01 = 0;
		let a11 = 0;
		for (let t = l; t < n; t++) {
			const ee = (e[t] as number) * (e[t - l] as number);
			const xt = xs[t] as number;
			const xl = xs[t - l] as number;
			a00 += ee;
			a01 += (ee * (xt + xl)) / 2;
			a11 += ee * xt * xl;
		}
		const f = l === 0 ? 1 : 2;
		s00 += w * f * a00;
		s01 += w * f * a01;
		s11 += w * f * a11;
	}
	// (XᵀX)⁻¹ for X = [1, x]
	const det = n * sxx - sx * sx;
	if (!(det > 0)) return undefined;
	const i00 = sxx / det;
	const i01 = -sx / det;
	// V = (XᵀX)⁻¹ S (XᵀX)⁻¹ ; only V00 is needed
	const r0 = i00 * s00 + i01 * s01;
	const r1 = i00 * s01 + i01 * s11;
	const v00 = r0 * i00 + r1 * i01;
	const seAlpha = Math.sqrt(Math.max(0, v00));
	return {
		alpha,
		beta,
		seAlpha,
		tAlpha: seAlpha > 0 ? alpha / seAlpha : 0,
		r2: sst > 0 ? 1 - ssr / sst : 0,
		n,
		lags: L,
	};
}
