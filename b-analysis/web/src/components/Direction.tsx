import type { Event } from "@toolbox/b-analysis-core";
import { Badge } from "@toolbox/b-analysis-ui";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useAppT } from "../i18n/useAppT";

export const DirectionBadge = ({
	direction,
}: { direction: Event["expectedImpact"] }) => {
	const t = useAppT();
	const Icon =
		direction === "up"
			? ArrowUpRight
			: direction === "down"
				? ArrowDownRight
				: ArrowRight;
	return (
		<Badge
			tone={
				direction === "up" ? "up" : direction === "down" ? "down" : "neutral"
			}
		>
			<Icon className="h-3.5 w-3.5" aria-hidden />
			{t(`direction_${direction}`)}
		</Badge>
	);
};
