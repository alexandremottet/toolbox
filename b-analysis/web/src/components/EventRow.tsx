import { type Event, t as tl } from "@toolbox/b-analysis-core";
import {
	Badge,
	CategoryIcon,
	Pct,
	formatDate,
	useLang,
} from "@toolbox/b-analysis-ui";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { agreement } from "../data/derive";
import { useAppT } from "../i18n/useAppT";

export const AgreementBadge = ({ event }: { event: Event }) => {
	const t = useAppT();
	const a = agreement(event);
	if (a === "match") return <Badge tone="up">{t("matched")}</Badge>;
	if (a === "mismatch") return <Badge tone="down">{t("against")}</Badge>;
	return null;
};

/** One line per event: selectable in place (stock page) or a link to the event page. */
export const EventRow = ({
	event,
	ticker,
	selected,
	onSelect,
}: {
	event: Event;
	ticker?: string;
	selected?: boolean;
	onSelect?: (id: string) => void;
}) => {
	const { lang } = useLang();
	const t = useAppT();
	const r = event.reaction;
	const body = (
		<>
			<span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-subtle">
				<CategoryIcon category={event.category} />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate font-semibold">
					{tl(event.title, lang)}
				</span>
				<span className="block text-xs text-muted">
					{ticker && (
						<span className="font-semibold text-fg/70">{ticker} · </span>
					)}
					{formatDate(event.date, lang)} ·{" "}
					{t(`direction_${event.expectedImpact}`)}
					{event.confounded && ` · ${t("confoundedBy")}…`}
				</span>
			</span>
			<AgreementBadge event={event} />
			{r ? (
				<span className="w-20 text-right">
					<Pct value={r.car} />
				</span>
			) : (
				<Badge tone="outline">{t("futureEvents")}</Badge>
			)}
			<ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
		</>
	);
	const cls = `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-subtle/70 ${selected ? "bg-subtle" : ""}`;
	return onSelect ? (
		<button
			type="button"
			className={cls}
			onClick={() => onSelect(event.id)}
			aria-pressed={selected}
		>
			{body}
		</button>
	) : (
		<Link to={`/events/${event.id}`} className={cls}>
			{body}
		</Link>
	);
};
