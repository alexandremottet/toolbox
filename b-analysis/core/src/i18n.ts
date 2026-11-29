import { z } from "zod";

export const LANGS = ["en", "fr"] as const;
export type Lang = (typeof LANGS)[number];

export const LocalizedSchema = z.object({ en: z.string(), fr: z.string() });
export type Localized = z.infer<typeof LocalizedSchema>;

export const t = (l: Localized, lang: Lang): string => l[lang] || l.en;

export const loc = (en: string, fr = en): Localized => ({ en, fr });
