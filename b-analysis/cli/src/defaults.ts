import type { Stock } from "@toolbox/b-analysis-core";
import {
	type FmpClient,
	FmpPlanError,
	type FmpProfile,
} from "@toolbox/b-analysis-fmp";
import { addDays } from "./dates";

export type Listing = {
	ticker: string;
	fmpSymbol: string;
	name: string;
	exchange: string;
	currency: string;
	timezone: string;
	benchmark: string;
	sectorBenchmark?: string;
};

const US_TZ = "America/New_York";

/** Free-plan defaults (tasks/FREE-TIER.md); ASML.AS is the Premium listing. */
export const STATIC_LISTINGS: Record<string, Listing> = {
	AAPL: {
		ticker: "AAPL",
		fmpSymbol: "AAPL",
		name: "Apple Inc.",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: US_TZ,
		benchmark: "SPY",
	},
	NVDA: {
		ticker: "NVDA",
		fmpSymbol: "NVDA",
		name: "NVIDIA Corporation",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: US_TZ,
		benchmark: "SPY",
	},
	ASML: {
		ticker: "ASML",
		fmpSymbol: "ASML",
		name: "ASML Holding N.V.",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: US_TZ,
		benchmark: "SPY",
	},
	"ASML.AS": {
		ticker: "ASML.AS",
		fmpSymbol: "ASML.AS",
		name: "ASML Holding N.V.",
		exchange: "EURONEXT",
		currency: "EUR",
		timezone: "Europe/Amsterdam",
		benchmark: "^AEX",
		sectorBenchmark: "^SOX",
	},
};

type Venue = { timezone: string; benchmark: string };

const US: Venue = { timezone: US_TZ, benchmark: "SPY" };
const AMSTERDAM: Venue = { timezone: "Europe/Amsterdam", benchmark: "^AEX" };

const VENUES: Record<string, Venue> = {
	NASDAQ: US,
	NYSE: US,
	AMEX: US,
	NYSEARCA: US,
	"NYSE ARCA": US,
	BATS: US,
	CBOE: US,
	OTC: US,
	EURONEXT: AMSTERDAM,
	AMS: AMSTERDAM,
	PAR: { timezone: "Europe/Paris", benchmark: "^FCHI" },
	XETRA: { timezone: "Europe/Berlin", benchmark: "^GDAXI" },
	LSE: { timezone: "Europe/London", benchmark: "^FTSE" },
	SIX: { timezone: "Europe/Zurich", benchmark: "^SSMI" },
};

const SUFFIXES: Record<string, Venue> = {
	AS: AMSTERDAM,
	PA: VENUES.PAR as Venue,
	DE: VENUES.XETRA as Venue,
	L: VENUES.LSE as Venue,
	SW: VENUES.SIX as Venue,
};

export const venueOf = (
	exchange: string,
	symbol: string,
): Venue | undefined => {
	const suffix = /\.([A-Z]+)$/.exec(symbol.toUpperCase())?.[1];
	return (
		VENUES[exchange.toUpperCase()] ?? (suffix ? SUFFIXES[suffix] : undefined)
	);
};

export type AddFlags = {
	fmpSymbol?: string;
	benchmark?: string;
	sector?: string;
};

export type ResolveDeps = {
	fmp: FmpClient;
	today: string;
	note: (m: string) => void;
};

const ASML_LISTINGS = new Set(["ASML", "ASML.AS"]);

const tryProfile = async (
	fmp: FmpClient,
	symbol: string,
): Promise<FmpProfile | FmpPlanError> => {
	try {
		return await fmp.profile(symbol);
	} catch (e) {
		if (e instanceof FmpPlanError) return e;
		throw e;
	}
};

const available = async (
	fmp: FmpClient,
	symbol: string,
	today: string,
): Promise<boolean> => {
	try {
		await fmp.dailyPrices(symbol, addDays(today, -10), today);
		return true;
	} catch (e) {
		if (e instanceof FmpPlanError) return false;
		throw e;
	}
};

/** ASML: the Euronext listing when the plan has it, the Nasdaq ADR otherwise. */
const pickAsml = async (deps: ResolveDeps, ticker: string) => {
	const ams = await tryProfile(deps.fmp, "ASML.AS");
	if (!(ams instanceof FmpPlanError)) {
		if (ticker === "ASML")
			deps.note("ASML.AS is on your FMP plan: using the Euronext listing");
		return { listing: STATIC_LISTINGS["ASML.AS"] as Listing, profile: ams };
	}
	deps.note(
		"ASML.AS needs a paid FMP plan: using the Nasdaq listing ASML (USD, benchmark SPY)",
	);
	return {
		listing: STATIC_LISTINGS.ASML as Listing,
		profile: await tryProfile(deps.fmp, "ASML"),
	};
};

/** Stock for `bana add`: flags, then the static defaults, then what the FMP profile says. */
export const resolveStock = async (
	input: string,
	flags: AddFlags,
	deps: ResolveDeps,
): Promise<Stock> => {
	const ticker = input.toUpperCase();
	let base: Listing | undefined;
	let profile: FmpProfile | FmpPlanError;
	if (!flags.fmpSymbol && ASML_LISTINGS.has(ticker)) {
		const picked = await pickAsml(deps, ticker);
		base = picked.listing;
		profile = picked.profile;
	} else {
		base = STATIC_LISTINGS[ticker];
		profile = await tryProfile(
			deps.fmp,
			flags.fmpSymbol ?? base?.fmpSymbol ?? ticker,
		);
	}
	const fmpSymbol = flags.fmpSymbol ?? base?.fmpSymbol ?? ticker;

	if (profile instanceof FmpPlanError) {
		if (!base)
			throw new Error(
				`FMP profile for ${fmpSymbol} is not on your plan: ${profile.message}`,
			);
		deps.note(
			`${fmpSymbol}: no FMP profile on this plan, using the built-in defaults`,
		);
	}
	const p = profile instanceof FmpPlanError ? undefined : profile;
	const exchange = p?.exchange ?? base?.exchange ?? "UNKNOWN";
	const venue = venueOf(exchange, fmpSymbol);
	if (!base && !venue)
		deps.note(
			`${fmpSymbol}: unknown exchange ${exchange}, assuming New York hours and SPY`,
		);

	let benchmark =
		flags.benchmark ?? base?.benchmark ?? venue?.benchmark ?? US.benchmark;
	if (!flags.benchmark && benchmark.startsWith("^")) {
		if (!(await available(deps.fmp, benchmark, deps.today))) {
			deps.note(`${benchmark} is not on your FMP plan: benchmark SPY instead`);
			benchmark = US.benchmark;
		}
	}
	let sectorBenchmark = flags.sector ?? base?.sectorBenchmark;
	if (!flags.sector && sectorBenchmark?.startsWith("^")) {
		if (!(await available(deps.fmp, sectorBenchmark, deps.today))) {
			deps.note(
				`${sectorBenchmark} is not on your FMP plan: no sector benchmark`,
			);
			sectorBenchmark = undefined;
		}
	}

	return {
		ticker: base?.ticker ?? ticker,
		fmpSymbol: base && !flags.fmpSymbol ? base.fmpSymbol : fmpSymbol,
		name: p?.companyName ?? base?.name ?? ticker,
		exchange,
		currency: p?.currency ?? base?.currency ?? "USD",
		timezone: base?.timezone ?? venue?.timezone ?? US.timezone,
		benchmark,
		...(sectorBenchmark ? { sectorBenchmark } : {}),
		groups: [],
	};
};
