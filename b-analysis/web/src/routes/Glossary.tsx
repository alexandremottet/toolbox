import { GLOSSARY, type TermId, t as tl } from "@toolbox/b-analysis-core";
import { Card, useLang } from "@toolbox/b-analysis-ui";
import { Link as LinkIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { PageBody, PageHeader } from "../components/Page";
import { useAppT } from "../i18n/useAppT";

export const Glossary = () => {
	const { lang } = useLang();
	const t = useAppT();
	const { hash } = useLocation();
	const target = decodeURIComponent(hash.slice(1));
	const [flash, setFlash] = useState(target);
	const ids = (Object.keys(GLOSSARY) as TermId[]).sort((a, b) =>
		tl(GLOSSARY[a].term, lang).localeCompare(tl(GLOSSARY[b].term, lang), lang),
	);

	useEffect(() => {
		if (!target) return;
		setFlash(target);
		document.getElementById(target)?.scrollIntoView({ block: "center" });
		const timer = window.setTimeout(() => setFlash(""), 2400);
		return () => window.clearTimeout(timer);
	}, [target]);

	return (
		<PageBody>
			<PageHeader title={t("glossaryTitle")} subtitle={t("glossarySubtitle")} />
			<div className="grid gap-4 md:grid-cols-2">
				{ids.map((id) => {
					const e = GLOSSARY[id];
					const long = "long" in e ? e.long : undefined;
					return (
						<Card
							key={id}
							id={id}
							className={`scroll-mt-24 space-y-2 transition ${flash === id ? "ring-2 ring-accent" : ""}`}
						>
							<h2 className="flex items-center justify-between gap-2 text-lg font-bold">
								{tl(e.term, lang)}
								<a
									href={`#${id}`}
									aria-label={tl(e.term, lang)}
									className="text-muted hover:text-fg"
								>
									<LinkIcon className="h-4 w-4" aria-hidden />
								</a>
							</h2>
							<p className="text-muted">{tl(e.short, lang)}</p>
							{long && (
								<p className="text-[15px] leading-relaxed">{tl(long, lang)}</p>
							)}
						</Card>
					);
				})}
			</div>
		</PageBody>
	);
};
