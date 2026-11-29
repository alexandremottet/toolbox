import { type Group, t } from "@toolbox/b-analysis-core";
import { createChart } from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../cn";
import { formatDate, formatPct } from "../format";
import { useLang } from "../primitives/LangProvider";
import { Pct } from "../primitives/Pct";
import { Term } from "../primitives/Term";
import { Bands } from "./Bands";
import {
	type BandRect,
	SERIES_PALETTE,
	bandRects,
	normalise,
	themeColor,
} from "./chartTheme";

export type GroupSeries = {
	ticker: string;
	points: { date: string; close: number }[];
};

export type GroupChartProps = {
	group: Group;
	series: GroupSeries[];
	height?: number;
	className?: string;
};

export const GroupChart = ({
	group,
	series,
	height = 320,
	className,
}: GroupChartProps) => {
	const { lang } = useLang();
	const box = useRef<HTMLDivElement>(null);
	const [rects, setRects] = useState<BandRect[]>([]);
	const lines = useMemo(
		() =>
			series.map((s, i) => {
				const values = normalise(s.points.map((p) => p.close));
				return {
					ticker: s.ticker,
					color: SERIES_PALETTE[i % SERIES_PALETTE.length] ?? "#888",
					data: s.points.map((p, j) => ({
						time: p.date,
						value: values[j] ?? 0,
					})),
					last: (values[values.length - 1] ?? 0) / 100,
				};
			}),
		[series],
	);

	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const c = (name: string, a = 1) => themeColor(el, name, a);
		const chart = createChart(el, {
			height,
			autoSize: true,
			layout: { background: { color: "transparent" }, textColor: c("muted") },
			grid: {
				vertLines: { visible: false },
				horzLines: { color: c("line", 0.6) },
			},
			rightPriceScale: { borderVisible: false },
			timeScale: { borderVisible: false },
		});
		const dates = [
			...new Set(lines.flatMap((l) => l.data.map((d) => d.time))),
		].sort();
		for (const line of lines) {
			chart
				.addLineSeries({
					color: line.color,
					lineWidth: 2,
					priceLineVisible: false,
					priceFormat: {
						type: "custom",
						formatter: (v: number) => formatPct(v / 100, lang, 0),
						minMove: 0.01,
					},
				})
				.setData(line.data);
		}
		chart.timeScale().fitContent();
		const layout = () =>
			requestAnimationFrame(() =>
				setRects(bandRects(chart.timeScale(), dates, group.sharedTrends)),
			);
		chart.timeScale().subscribeVisibleLogicalRangeChange(layout);
		chart.timeScale().subscribeSizeChange(layout);
		layout();
		return () => {
			chart.timeScale().unsubscribeVisibleLogicalRangeChange(layout);
			chart.timeScale().unsubscribeSizeChange(layout);
			chart.remove();
		};
	}, [lines, group.sharedTrends, height, lang]);

	return (
		<div className={cn("w-full", className)}>
			<div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
				<span className="text-xs text-muted">
					<Term id="peer_group">{t(group.name, lang)}</Term>
				</span>
				{lines.map((l) => (
					<span key={l.ticker} className="inline-flex items-center gap-2">
						<span
							className="h-2.5 w-2.5 rounded-full"
							style={{ background: l.color }}
						/>
						<span className="font-semibold">{l.ticker}</span>
						<Pct value={l.last} digits={0} />
					</span>
				))}
			</div>
			<div ref={box} className="relative" style={{ height }}>
				<Bands rects={rects} />
			</div>
			{group.sharedTrends.length > 0 && (
				<ul className="mt-4 space-y-2 text-sm">
					{group.sharedTrends.map((st) => (
						<li key={`${st.start}-${st.direction}`} className="flex gap-3">
							<span
								className={cn(
									"mt-1.5 h-2 w-2 shrink-0 rounded-full",
									st.direction === "up" ? "bg-up" : "bg-down",
								)}
							/>
							<span>
								<span className="font-medium">
									<Term id={st.direction === "up" ? "uptrend" : "downtrend"} />
								</span>{" "}
								<span className="text-muted">
									{formatDate(st.start, lang)} – {formatDate(st.end, lang)}
								</span>
								<span className="block text-muted">
									{t(st.commonReason, lang)}
								</span>
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	);
};
