import * as Popover from "@radix-ui/react-popover";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
	type TermId,
	glossaryTerm,
	isTermId,
	t,
} from "@toolbox/b-analysis-core";
import { CircleQuestionMark, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../cn";
import { useLang, useT } from "./LangProvider";

const isDev = (): boolean =>
	(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ?? true;

export type TermProps = {
	id: TermId;
	children?: ReactNode;
	iconOnly?: boolean;
	className?: string;
};

export const Term = ({ id, children, iconOnly, className }: TermProps) => {
	const { lang, glossaryHref } = useLang();
	const tr = useT();
	if (!isTermId(id)) {
		if (isDev()) glossaryTerm(id);
		return <span className={className}>{children}</span>;
	}
	const entry = glossaryTerm(id);
	const label = children ?? t(entry.term, lang);
	const short = t(entry.short, lang);

	return (
		<span className={cn("inline-flex items-center gap-1", className)}>
			{!iconOnly && <span>{label}</span>}
			<Tooltip.Provider delayDuration={150}>
				<Popover.Root>
					<Tooltip.Root>
						<Tooltip.Trigger asChild>
							<Popover.Trigger asChild>
								<button
									type="button"
									aria-label={`${tr("whatIsThis")} ${t(entry.term, lang)}`}
									className="inline-flex shrink-0 text-muted/70 hover:text-fg focus-visible:text-fg focus-visible:outline-none"
								>
									<CircleQuestionMark className="h-3.5 w-3.5" aria-hidden />
								</button>
							</Popover.Trigger>
						</Tooltip.Trigger>
						<Tooltip.Portal>
							<Tooltip.Content
								sideOffset={6}
								className="z-50 max-w-xs rounded-lg bg-fg px-3 py-2 text-xs font-normal normal-case tracking-normal text-bg shadow-soft"
							>
								{short}
								<Tooltip.Arrow className="fill-fg" />
							</Tooltip.Content>
						</Tooltip.Portal>
					</Tooltip.Root>
					<Popover.Portal>
						<Popover.Content
							sideOffset={8}
							className="z-50 w-80 rounded-2xl border border-line bg-card p-4 text-sm font-normal normal-case tracking-normal text-fg shadow-pill"
						>
							<p className="font-semibold">{t(entry.term, lang)}</p>
							<p className="mt-1 text-muted">{short}</p>
							{entry.long && (
								<p className="mt-2 leading-relaxed">{t(entry.long, lang)}</p>
							)}
							<a
								href={glossaryHref(id)}
								className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
							>
								{tr("openGlossary")}
								<ExternalLink className="h-3.5 w-3.5" aria-hidden />
							</a>
						</Popover.Content>
					</Popover.Portal>
				</Popover.Root>
			</Tooltip.Provider>
		</span>
	);
};
