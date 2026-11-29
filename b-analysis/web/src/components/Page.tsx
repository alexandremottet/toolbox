import { Eyebrow } from "@toolbox/b-analysis-ui";
import type { ReactNode } from "react";

export const PageBody = ({
	children,
	wide,
}: { children: ReactNode; wide?: boolean }) => (
	<div
		className={`mx-auto ${wide ? "max-w-[1440px]" : "max-w-[1280px]"} space-y-12 px-8 pb-24 pt-8`}
	>
		{children}
	</div>
);

export const PageHeader = ({
	eyebrow,
	title,
	subtitle,
	right,
}: {
	eyebrow?: ReactNode;
	title: ReactNode;
	subtitle?: ReactNode;
	right?: ReactNode;
}) => (
	<header className="flex flex-wrap items-end justify-between gap-6">
		<div className="min-w-0">
			{eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
			<h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">
				{title}
			</h1>
			{subtitle && (
				<p className="mt-3 max-w-2xl text-lg text-muted">{subtitle}</p>
			)}
		</div>
		{right}
	</header>
);

export const Section = ({
	title,
	right,
	children,
	id,
	className,
}: {
	title: ReactNode;
	right?: ReactNode;
	children: ReactNode;
	id?: string;
	className?: string;
}) => (
	<section id={id} className={`min-w-0 space-y-4 ${className ?? ""}`}>
		<div className="flex flex-wrap items-baseline justify-between gap-3">
			<h2 className="text-2xl font-bold tracking-tight">{title}</h2>
			{right}
		</div>
		{children}
	</section>
);

/** Renders `code` spans in translated strings. */
export const Rich = ({ text }: { text: string }) => (
	<>
		{text.split(/(`[^`]+`)/g).map((part, i) =>
			part.startsWith("`") ? (
				// biome-ignore lint/suspicious/noArrayIndexKey: static split of one string
				<code
					key={i}
					className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-[0.9em] text-fg"
				>
					{part.slice(1, -1)}
				</code>
			) : (
				part
			),
		)}
	</>
);
