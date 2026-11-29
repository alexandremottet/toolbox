import { cn } from "../cn";
import { formatPct, signTone } from "../format";
import { useLang, useT } from "./LangProvider";
import { Term } from "./Term";

export type PctProps = {
	value: number;
	vsIndex?: number;
	digits?: number;
	colored?: boolean;
	className?: string;
};

const toneClass = {
	up: "text-up",
	down: "text-down",
	flat: "text-muted",
} as const;

export const Pct = ({
	value,
	vsIndex,
	digits = 1,
	colored = true,
	className,
}: PctProps) => {
	const { lang } = useLang();
	const tr = useT();
	const main = (
		<span
			data-tone={signTone(value)}
			className={cn(
				"tabular font-semibold",
				colored && toneClass[signTone(value)],
				className,
			)}
		>
			{formatPct(value, lang, digits)}
		</span>
	);
	if (vsIndex === undefined) return main;
	return (
		<span className="inline-flex flex-col leading-tight">
			{main}
			<span className="text-xs text-muted">
				<Term id="abnormal_return">{tr("vsIndex")}</Term>{" "}
				<span
					className={cn(
						"tabular font-medium",
						colored && toneClass[signTone(vsIndex)],
					)}
				>
					{formatPct(vsIndex, lang, digits)}
				</span>
			</span>
		</span>
	);
};
