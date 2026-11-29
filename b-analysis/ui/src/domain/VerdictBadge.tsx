import type { Verdict } from "@toolbox/b-analysis-core";
import { Badge, type BadgeTone } from "../primitives/Badge";
import { useT } from "../primitives/LangProvider";

const tone: Record<Verdict, BadgeTone> = {
	right: "up",
	wrong: "down",
	partly: "warn",
	pending: "neutral",
	unscorable: "outline",
};

export const VerdictBadge = ({ verdict }: { verdict: Verdict }) => {
	const tr = useT();
	return <Badge tone={tone[verdict]}>{tr(`verdict_${verdict}`)}</Badge>;
};
