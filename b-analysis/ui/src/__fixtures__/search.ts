import { type Lang, t } from "@toolbox/b-analysis-core";
import { type SearchItem, glossarySearchItems } from "../layout/SearchCommand";
import { nvdaEvents } from "./events";
import { semis } from "./groups";

export const searchItems = (lang: Lang): SearchItem[] => [
	{
		id: "NVDA",
		kind: "ticker",
		label: "NVDA",
		sublabel: "NVIDIA Corporation",
		keywords: ["nvidia"],
	},
	{
		id: "ASML",
		kind: "ticker",
		label: "ASML",
		sublabel: "ASML Holding N.V.",
		keywords: ["asml"],
	},
	{
		id: semis.id,
		kind: "group",
		label: t(semis.name, lang),
		sublabel: semis.members.join(", "),
	},
	...nvdaEvents.map((e) => ({
		id: e.id,
		kind: "event" as const,
		label: t(e.title, lang),
		sublabel: e.date,
	})),
	...glossarySearchItems(lang),
];
