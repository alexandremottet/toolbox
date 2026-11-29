import { cn } from "../cn";
import { formatMoney } from "../format";
import { useLang } from "./LangProvider";

export type MoneyProps = {
	value: number;
	currency?: string;
	compact?: boolean;
	digits?: number;
	className?: string;
};

export const Money = ({
	value,
	currency = "USD",
	compact,
	digits,
	className,
}: MoneyProps) => {
	const { lang } = useLang();
	const opts = {
		...(compact !== undefined && { compact }),
		...(digits !== undefined && { digits }),
	};
	return (
		<span className={cn("tabular", className)}>
			{formatMoney(value, currency, lang, opts)}
		</span>
	);
};
