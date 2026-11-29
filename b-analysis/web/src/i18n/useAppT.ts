import { useLang } from "@toolbox/b-analysis-ui";
import { useCallback } from "react";
import { APP_STRINGS, type AppStringKey } from "./strings";

export type AppT = (
	key: AppStringKey,
	vars?: Record<string, string | number>,
) => string;

export const useAppT = (): AppT => {
	const { lang } = useLang();
	return useCallback(
		(key, vars) => {
			const text = APP_STRINGS[lang][key];
			return vars
				? text.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m))
				: text;
		},
		[lang],
	);
};
