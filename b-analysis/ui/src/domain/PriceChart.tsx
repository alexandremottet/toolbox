import type {
	Event,
	PriceBar,
	PricesFile,
	TermId,
	Trend,
} from "@toolbox/b-analysis-core";
import { type IChartApi, type Time, createChart } from "lightweight-charts";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../cn";
import { formatPct } from "../format";
import { useLang, useT } from "../primitives/LangProvider";
import { Term } from "../primitives/Term";
import { Bands } from "./Bands";
import { CategoryIcon } from "./CategoryIcon";
import { type BandRect, bandRects, normalise, themeColor } from "./chartTheme";

export type PriceChartProps = {
	prices: PricesFile;
	bars?: PriceBar[];
	events?: Event[];
	trends?: Trend[];
	onMarkerClick?: (eventId: string) => void;
	selectedEventId?: string;
	defaultShowBenchmark?: boolean;
	defaultShowVolume?: boolean;
	defaultType?: "line" | "candles";
	height?: number;
	className?: string;
};

type Pin = { id: string; x: number; y: number; event: Event };

const Toggle = ({
	on,
	onClick,
	term,
	children,
}: {
	on: boolean;
	onClick: () => void;
	term?: TermId;
	children: ReactNode;
}) => (
	<span
		className={cn(
			"inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition",
			on ? "border-fg bg-fg text-bg" : "border-line text-muted hover:text-fg",
		)}
	>
		<button type="button" aria-pressed={on} onClick={onClick}>
			{children}
		</button>
		{term && <Term id={term} iconOnly className="[&_button]:text-current" />}
	</span>
);

const sessionFor = (dates: string[], e: Event): string | undefined => {
	const target = e.reaction?.sessionDate ?? e.date;
	return dates.find((d) => d >= target);
};

export const PriceChart = ({
	prices,
	bars,
	events = [],
	trends = [],
	onMarkerClick,
	selectedEventId,
	defaultShowBenchmark = false,
	defaultShowVolume = true,
	defaultType = "line",
	height = 380,
	className,
}: PriceChartProps) => {
	const { lang } = useLang();
	const tr = useT();
	const box = useRef<HTMLDivElement>(null);
	const [showBenchmark, setShowBenchmark] = useState(defaultShowBenchmark);
	const [showVolume, setShowVolume] = useState(defaultShowVolume);
	const [type, setType] = useState<"line" | "candles">(
		bars ? defaultType : "line",
	);
	const [pins, setPins] = useState<Pin[]>([]);
	const [rects, setRects] = useState<BandRect[]>([]);
	const hasBenchmark = prices.points.some((p) => p.benchmark !== undefined);

	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const points = prices.points;
		const dates = points.map((p) => p.date);
		const c = (name: string, a = 1) => themeColor(el, name, a);
		const chart: IChartApi = createChart(el, {
			height,
			autoSize: true,
			layout: {
				background: { color: "transparent" },
				textColor: c("muted"),
				fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
			},
			grid: {
				vertLines: { visible: false },
				horzLines: { color: c("line", 0.6) },
			},
			rightPriceScale: { borderVisible: false },
			timeScale: { borderVisible: false },
			crosshair: {
				vertLine: { labelBackgroundColor: c("fg") },
				horzLine: { labelBackgroundColor: c("fg") },
			},
			handleScroll: { vertTouchDrag: false },
		});

		if (showVolume) {
			const vol = chart.addHistogramSeries({
				priceScaleId: "vol",
				priceLineVisible: false,
				lastValueVisible: false,
				priceFormat: { type: "volume" },
			});
			chart
				.priceScale("vol")
				.applyOptions({
					scaleMargins: { top: 0.82, bottom: 0 },
					visible: false,
				});
			vol.setData(
				points.map((p) => ({
					time: p.date,
					value: p.volume,
					color: c("muted", 0.25),
				})),
			);
		}

		let main: { priceToCoordinate: (price: number) => number | null };
		let valueAt: (date: string) => number | undefined;
		if (showBenchmark && hasBenchmark) {
			const pctFormat = {
				type: "custom" as const,
				formatter: (v: number) => formatPct(v / 100, lang),
				minMove: 0.01,
			};
			const own = normalise(points.map((p) => p.close));
			const firstBench =
				points.find((p) => p.benchmark !== undefined)?.benchmark ?? 1;
			const bench = points.map(
				(p) => ((p.benchmark ?? firstBench) / firstBench - 1) * 100,
			);
			const benchSeries = chart.addLineSeries({
				color: c("muted", 0.8),
				lineWidth: 2,
				lineStyle: 2,
				priceFormat: pctFormat,
				priceLineVisible: false,
			});
			benchSeries.setData(
				points.map((p, i) => ({ time: p.date, value: bench[i] ?? 0 })),
			);
			const line = chart.addLineSeries({
				color: c("accent"),
				lineWidth: 2,
				priceFormat: pctFormat,
			});
			line.setData(
				points.map((p, i) => ({ time: p.date, value: own[i] ?? 0 })),
			);
			main = line;
			valueAt = (d) => own[dates.indexOf(d)];
		} else if (type === "candles" && bars) {
			const candles = chart.addCandlestickSeries({
				upColor: c("up"),
				downColor: c("down"),
				wickUpColor: c("up"),
				wickDownColor: c("down"),
				borderVisible: false,
			});
			const adj = bars.map((b) => {
				const k = b.close ? b.adjClose / b.close : 1;
				return {
					time: b.date,
					open: b.open * k,
					high: b.high * k,
					low: b.low * k,
					close: b.adjClose,
				};
			});
			candles.setData(adj);
			main = candles;
			valueAt = (d) => adj.find((b) => b.time === d)?.high;
		} else {
			const line = chart.addAreaSeries({
				lineColor: c("accent"),
				topColor: c("accent", 0.18),
				bottomColor: c("accent", 0),
				lineWidth: 2,
			});
			line.setData(points.map((p) => ({ time: p.date, value: p.close })));
			main = line;
			valueAt = (d) => points.find((p) => p.date === d)?.close;
		}
		chart.timeScale().fitContent();

		const layout = () => {
			const next: Pin[] = [];
			for (const event of events) {
				const session = sessionFor(dates, event);
				if (!session) continue;
				const x = chart.timeScale().timeToCoordinate(session as Time);
				const v = valueAt(session);
				const y = v === undefined ? null : main.priceToCoordinate(v);
				if (x === null || y === null) continue;
				const stacked = next.filter((p) => Math.abs(p.x - x) < 4).length;
				next.push({ id: event.id, x, y: y - stacked * 32, event });
			}
			setPins(next);
			setRects(bandRects(chart.timeScale(), dates, trends));
		};
		const raf = () => requestAnimationFrame(layout);
		chart.timeScale().subscribeVisibleLogicalRangeChange(raf);
		chart.timeScale().subscribeSizeChange(raf);
		raf();

		return () => {
			chart.timeScale().unsubscribeVisibleLogicalRangeChange(raf);
			chart.timeScale().unsubscribeSizeChange(raf);
			chart.remove();
		};
	}, [
		prices,
		bars,
		events,
		trends,
		showBenchmark,
		showVolume,
		type,
		height,
		hasBenchmark,
		lang,
	]);

	return (
		<div className={cn("w-full", className)}>
			<div className="mb-3 flex flex-wrap items-center gap-2">
				{bars && (
					<>
						<Toggle on={type === "line"} onClick={() => setType("line")}>
							{tr("line")}
						</Toggle>
						<Toggle on={type === "candles"} onClick={() => setType("candles")}>
							{tr("candles")}
						</Toggle>
						<span className="mx-1 h-4 w-px bg-line" />
					</>
				)}
				{hasBenchmark && (
					<Toggle
						on={showBenchmark}
						onClick={() => setShowBenchmark((v) => !v)}
						term="benchmark"
					>
						{tr("benchmarkToggle")} ({prices.benchmark})
					</Toggle>
				)}
				<Toggle
					on={showVolume}
					onClick={() => setShowVolume((v) => !v)}
					term="volume"
				>
					{tr("volumeToggle")}
				</Toggle>
				<span className="ml-auto text-xs text-muted">
					<Term id="adjusted_price">{prices.ticker}</Term>
				</span>
			</div>
			<div ref={box} className="relative" style={{ height }}>
				<Bands rects={rects} />
				{pins.map(({ id, x, y, event }) => {
					const r = event.reaction?.abnormal.d1 ?? 0;
					return (
						<button
							key={id}
							type="button"
							onClick={() => onMarkerClick?.(id)}
							title={event.title[lang] || event.title.en}
							style={{ left: x, top: Math.max(14, y - 22) }}
							className={cn(
								"absolute z-10 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-card text-fg shadow-soft transition hover:scale-110",
								r > 0 ? "border-up" : r < 0 ? "border-down" : "border-line",
								selectedEventId === id &&
									"ring-2 ring-accent ring-offset-2 ring-offset-bg",
							)}
						>
							<CategoryIcon category={event.category} className="h-3.5 w-3.5" />
						</button>
					);
				})}
			</div>
		</div>
	);
};
