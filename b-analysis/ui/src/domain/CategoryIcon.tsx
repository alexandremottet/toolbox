import type { EventCategory } from "@toolbox/b-analysis-core";
import {
	ChartColumn,
	Globe,
	Handshake,
	type LucideIcon,
	Rocket,
	Scale,
	Siren,
	Sparkles,
	Telescope,
	TriangleExclamationPoint,
	UserCheck,
} from "lucide-react";
import { useT } from "../primitives/LangProvider";

export const CATEGORY_ICONS: Record<EventCategory, LucideIcon> = {
	earnings: ChartColumn,
	guidance: Telescope,
	product_launch: Rocket,
	m_and_a: Handshake,
	operational_incident: TriangleExclamationPoint,
	scandal_governance: Siren,
	legal_regulatory: Scale,
	macro: Globe,
	analyst_action: UserCheck,
	other_catalyst: Sparkles,
};

export type CategoryIconProps = {
	category: EventCategory;
	className?: string;
	title?: boolean;
};

export const CategoryIcon = ({
	category,
	className = "h-4 w-4",
	title = true,
}: CategoryIconProps) => {
	const tr = useT();
	const Icon = CATEGORY_ICONS[category];
	return title ? (
		<Icon className={className} role="img" aria-label={tr(`cat_${category}`)} />
	) : (
		<Icon className={className} aria-hidden />
	);
};
