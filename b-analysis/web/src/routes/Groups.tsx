import { t as tl } from "@toolbox/b-analysis-core";
import { Card, Pct, Sparkline, useLang } from "@toolbox/b-analysis-ui";
import { Link } from "react-router-dom";
import { PageBody, PageHeader, Rich } from "../components/Page";
import { Loading, Muted } from "../components/States";
import { weekly, yearChange } from "../data/derive";
import { useAllPrices, useIndex } from "../data/hooks";
import { useAppT } from "../i18n/useAppT";

export const Groups = () => {
	const { lang } = useLang();
	const t = useAppT();
	const index = useIndex();
	const prices = useAllPrices();
	if (prices.isPending) return <Loading />;
	const groups = index.data?.groups ?? [];
	return (
		<PageBody>
			<PageHeader title={t("groupsTitle")} subtitle={t("groupsSubtitle")} />
			{groups.length === 0 ? (
				<Muted>
					<Rich text={t("noGroups")} />
				</Muted>
			) : (
				<div className="grid gap-6 md:grid-cols-2">
					{groups.map((g) => (
						<Link key={g.id} to={`/groups/${g.id}`} className="group block">
							<Card className="space-y-4 transition group-hover:-translate-y-0.5 group-hover:shadow-pill">
								<div>
									<p className="text-2xl font-extrabold tracking-tight">
										{tl(g.name, lang)}
									</p>
									<p className="text-sm text-muted">
										{t("members")}: {g.members.join(", ")}
									</p>
								</div>
								<div className="grid grid-cols-2 gap-3">
									{g.members.map((m) => {
										const p = prices.data?.[m];
										const y = yearChange(p);
										return (
											<div key={m} className="rounded-xl bg-subtle/60 p-3">
												<div className="flex items-baseline justify-between">
													<span className="font-bold">{m}</span>
													{y && <Pct value={y.ret} />}
												</div>
												<Sparkline
													values={weekly(p?.points.map((x) => x.close) ?? [])}
													className="mt-2 h-12"
												/>
											</div>
										);
									})}
								</div>
							</Card>
						</Link>
					))}
				</div>
			)}
		</PageBody>
	);
};
