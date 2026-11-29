import { z } from "zod";

const ConfigSchema = z.object({
	FMP_API_KEY: z.string().optional(),
	DATA_PATH: z.string().default("./data"),
	DICTIONARY_PATH: z.string().optional(),
	BANA_LLM: z
		.enum(["claude-cli", "anthropic-api", "fake"])
		.default("claude-cli"),
	BANA_OFFLINE: z
		.enum(["0", "1", "true", "false"])
		.default("0")
		.transform((v) => v === "1" || v === "true"),
	BANA_ARTICLE_BODY: z.enum(["fmp-only", "auto", "always"]).default("auto"),
	BANA_MIN_FMP_WORDS: z.coerce.number().int().positive().default(150),
	BANA_FMP_DAILY_LIMIT: z.coerce.number().int().positive().default(250),
	ANTHROPIC_API_KEY: z.string().optional(),
	SEC_USER_AGENT: z.string().optional(),
	BANA_FMP_ARTICLES_PAGES: z.coerce.number().int().min(0).default(40),
});

export type Config = {
	fmpApiKey?: string;
	dataPath: string;
	dictionaryPath: string;
	cachePath: string;
	llm: "claude-cli" | "anthropic-api" | "fake";
	offline: boolean;
	articleBody: "fmp-only" | "auto" | "always";
	minFmpWords: number;
	fmpDailyLimit: number;
	anthropicApiKey?: string;
	secUserAgent?: string;
	fmpArticlesPagesPerRun: number;
};

export const loadConfig = (
	env: Record<string, string | undefined> = process.env,
): Config => {
	const c = ConfigSchema.parse(env);
	const dataPath = c.DATA_PATH.replace(/\/$/, "");
	return {
		fmpApiKey: c.FMP_API_KEY || undefined,
		dataPath,
		dictionaryPath: c.DICTIONARY_PATH ?? `${dataPath}/dictionary`,
		cachePath: `${dataPath}/cache`,
		llm: c.BANA_LLM,
		offline: c.BANA_OFFLINE,
		articleBody: c.BANA_ARTICLE_BODY,
		minFmpWords: c.BANA_MIN_FMP_WORDS,
		fmpDailyLimit: c.BANA_FMP_DAILY_LIMIT,
		anthropicApiKey: c.ANTHROPIC_API_KEY || undefined,
		secUserAgent: c.SEC_USER_AGENT || undefined,
		fmpArticlesPagesPerRun: c.BANA_FMP_ARTICLES_PAGES,
	};
};
