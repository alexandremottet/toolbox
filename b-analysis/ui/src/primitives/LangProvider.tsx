import type { Lang } from "@toolbox/b-analysis-core";
import {
	type ReactNode,
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";
import { STRINGS, type StringKey } from "../strings";

type LangContextValue = {
	lang: Lang;
	setLang: (lang: Lang) => void;
	glossaryHref: (id: string) => string;
};

const defaultHref = (id: string) => `/glossary#${id}`;

const LangContext = createContext<LangContextValue>({
	lang: "en",
	setLang: () => {},
	glossaryHref: defaultHref,
});

export type LangProviderProps = {
	children: ReactNode;
	lang?: Lang;
	defaultLang?: Lang;
	onLangChange?: (lang: Lang) => void;
	glossaryHref?: (id: string) => string;
};

export const LangProvider = ({
	children,
	lang: controlled,
	defaultLang = "en",
	onLangChange,
	glossaryHref = defaultHref,
}: LangProviderProps) => {
	const [inner, setInner] = useState<Lang>(defaultLang);
	const lang = controlled ?? inner;
	const setLang = useCallback(
		(next: Lang) => {
			setInner(next);
			onLangChange?.(next);
		},
		[onLangChange],
	);
	const value = useMemo(
		() => ({ lang, setLang, glossaryHref }),
		[lang, setLang, glossaryHref],
	);
	return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
};

export const useLang = () => useContext(LangContext);

export const useT = () => {
	const { lang } = useLang();
	return useCallback((key: StringKey) => STRINGS[lang][key], [lang]);
};
