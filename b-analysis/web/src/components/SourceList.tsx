import type { Source } from "@toolbox/b-analysis-core";
import {
	Badge,
	type BadgeTone,
	Term,
	formatDate,
	useLang,
} from "@toolbox/b-analysis-ui";
import { ExternalLink, FileText, Globe, Newspaper, Radio } from "lucide-react";
import { useAppT } from "../i18n/useAppT";

const KIND_ICON = {
	sec_filing: FileText,
	gdelt: Globe,
	fmp_article: Newspaper,
	fmp_news: Radio,
	fmp_press: Newspaper,
	other: Globe,
} as const;

const BODY_TONE: Record<NonNullable<Source["bodySource"]>, BadgeTone> = {
	fmp: "neutral",
	publisher: "up",
	snippet: "warn",
	filing: "accent",
};

export const SourceKindBadge = ({ kind }: { kind: Source["kind"] }) => {
	const t = useAppT();
	const label = t(`kind_${kind}`);
	return (
		<Badge tone={kind === "sec_filing" ? "accent" : "outline"}>
			{kind === "sec_filing" ? <Term id="filing">{label}</Term> : label}
		</Badge>
	);
};

export const BodySourceBadge = ({ body }: { body: Source["bodySource"] }) => {
	const t = useAppT();
	return (
		<Badge tone={body ? BODY_TONE[body] : "outline"}>
			{t(body ? `body_${body}` : "body_unknown")}
		</Badge>
	);
};

export const SourceList = ({
	sources,
	compact,
}: { sources: Source[]; compact?: boolean }) => {
	const { lang } = useLang();
	return (
		<ul className="divide-y divide-line">
			{sources.map((s) => {
				const Icon = KIND_ICON[s.kind];
				return (
					<li
						key={s.url}
						className={`flex gap-3 ${compact ? "py-2.5" : "py-3.5"}`}
						data-source-kind={s.kind}
					>
						<span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-subtle text-muted">
							<Icon className="h-4 w-4" aria-hidden />
						</span>
						<div className="min-w-0 flex-1 space-y-1.5">
							<a
								href={s.url}
								target="_blank"
								rel="noreferrer"
								className="group flex items-start gap-1.5 font-medium leading-snug hover:underline"
							>
								<span className="min-w-0">{s.title}</span>
								<ExternalLink
									className="mt-1 h-3 w-3 shrink-0 text-muted"
									aria-hidden
								/>
							</a>
							<div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
								<span className="font-semibold text-fg/80">{s.publisher}</span>
								<span>· {formatDate(s.publishedAt, lang)}</span>
								{s.language && s.language !== lang && (
									<span className="uppercase">· {s.language}</span>
								)}
								<span className="ml-1 inline-flex flex-wrap gap-1.5">
									<SourceKindBadge kind={s.kind} />
									<BodySourceBadge body={s.bodySource} />
								</span>
							</div>
						</div>
					</li>
				);
			})}
		</ul>
	);
};
