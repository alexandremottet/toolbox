import { Card, Skeleton } from "@toolbox/b-analysis-ui";
import { Database, SearchX, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAppT } from "../i18n/useAppT";
import { PageBody, Rich } from "./Page";

export const Loading = () => {
	const t = useAppT();
	return (
		<PageBody>
			<span className="sr-only">{t("loading")}</span>
			<Skeleton className="h-12 w-1/3" />
			<Skeleton className="h-72 w-full rounded-3xl" />
			<div className="grid gap-6 md:grid-cols-3">
				<Skeleton className="h-40" />
				<Skeleton className="h-40" />
				<Skeleton className="h-40" />
			</div>
		</PageBody>
	);
};

const Panel = ({
	icon,
	title,
	children,
}: { icon: ReactNode; title: ReactNode; children?: ReactNode }) => (
	<Card className="mx-auto mt-16 max-w-xl space-y-4 p-10 text-center">
		<span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-subtle text-accent">
			{icon}
		</span>
		<h1 className="text-2xl font-bold tracking-tight">{title}</h1>
		{children}
	</Card>
);

export const EmptyDictionary = () => {
	const t = useAppT();
	return (
		<PageBody>
			<Panel icon={<Database className="h-6 w-6" />} title={t("emptyTitle")}>
				<p className="text-muted">
					<Rich text={t("emptyBody")} />
				</p>
				<pre className="rounded-xl bg-hero px-4 py-3 text-left font-mono text-sm text-hero-fg">
					<span className="select-none text-hero-fg/50">$ </span>pnpm bana add
					NVDA
				</pre>
				<p className="text-sm text-muted">
					<Rich
						text={t("emptyHint").replace(
							"DICTIONARY_PATH",
							"`DICTIONARY_PATH`",
						)}
					/>
				</p>
			</Panel>
		</PageBody>
	);
};

export const ErrorState = ({
	error,
	url,
}: { error: unknown; url?: string }) => {
	const t = useAppT();
	return (
		<PageBody>
			<Panel
				icon={<TriangleAlert className="h-6 w-6" />}
				title={t("errorTitle")}
			>
				<p className="text-muted">{t("errorBody", { url: url ?? "/data" })}</p>
				<p className="break-words font-mono text-xs text-muted">
					{String(error)}
				</p>
				<button
					type="button"
					onClick={() => window.location.reload()}
					className="rounded-full bg-fg px-5 py-2 text-sm font-semibold text-bg"
				>
					{t("retry")}
				</button>
			</Panel>
		</PageBody>
	);
};

export const NotFound = () => {
	const t = useAppT();
	return (
		<PageBody>
			<Panel icon={<SearchX className="h-6 w-6" />} title={t("notFoundTitle")}>
				<p className="text-muted">{t("notFoundBody")}</p>
				<Link
					to="/"
					className="inline-block rounded-full bg-fg px-5 py-2 text-sm font-semibold text-bg"
				>
					{t("backHome")}
				</Link>
			</Panel>
		</PageBody>
	);
};

export const Muted = ({ children }: { children: ReactNode }) => (
	<p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-muted">
		{children}
	</p>
);
