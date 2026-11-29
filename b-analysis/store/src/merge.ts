import { EventSchema, applyManual } from "@toolbox/b-analysis-core";
import type { Event } from "@toolbox/b-analysis-core";

// Stored events carry their manual overrides already applied, so readers can use them as is.
export const mergeEvent = (
	incoming: Event,
	existing: Event | undefined,
): Event => {
	const manual = incoming.manual ?? existing?.manual;
	return EventSchema.parse(
		applyManual(manual ? { ...incoming, manual } : incoming),
	);
};
