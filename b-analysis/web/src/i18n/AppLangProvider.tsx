import { LANGS, type Lang } from "@toolbox/b-analysis-core";
import { LangProvider } from "@toolbox/b-analysis-ui";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { readStorage, writeStorage } from "../lib/storage";

const KEY = "bana.lang";

const isLang = (v: unknown): v is Lang =>
	typeof v === "string" && (LANGS as readonly string[]).includes(v);

export const initialLang = (): Lang => {
	const saved = readStorage(KEY);
	if (isLang(saved)) return saved;
	const nav =
		typeof navigator === "undefined"
			? ""
			: navigator.language.slice(0, 2).toLowerCase();
	return isLang(nav) ? nav : "en";
};

const glossaryHref = (id: string) => `/glossary#${id}`;

export const AppLangProvider = ({ children }: { children: ReactNode }) => {
	const [lang, setLang] = useState<Lang>(initialLang);
	useEffect(() => {
		document.documentElement.lang = lang;
	}, [lang]);
	const onLangChange = useCallback((next: Lang) => {
		setLang(next);
		writeStorage(KEY, next);
	}, []);
	return (
		<LangProvider
			lang={lang}
			onLangChange={onLangChange}
			glossaryHref={glossaryHref}
		>
			{children}
		</LangProvider>
	);
};
