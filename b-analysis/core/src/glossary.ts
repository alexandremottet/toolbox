import type { Localized } from "./i18n";

type Entry = { term: Localized; short: Localized; long?: Localized };

const e = (
	term: [string, string],
	short: [string, string],
	long?: [string, string],
): Entry => ({
	term: { en: term[0], fr: term[1] },
	short: { en: short[0], fr: short[1] },
	...(long ? { long: { en: long[0], fr: long[1] } } : {}),
});

export const GLOSSARY = {
	abnormal_return: e(
		["Abnormal return", "Rendement anormal"],
		[
			"The part of a stock move that the market does not explain.",
			"La part du mouvement d'une action que le marché n'explique pas.",
		],
		[
			"Actual return minus the return expected from how the stock usually follows its benchmark (alpha + beta × benchmark return). If the S&P 500 is up 2% and NVDA up 5% with a beta of 1.5, the abnormal return is about +2%.",
			"Rendement réel moins le rendement attendu selon la façon dont l’action suit habituellement son indice de référence (alpha + bêta × rendement de l’indice). Si le S&P 500 monte de 2 % et NVDA de 5 % avec un bêta de 1,5, le rendement anormal est d’environ +2 %.",
		],
	),
	car: e(
		["Cumulative abnormal return (CAR)", "Rendement anormal cumulé (CAR)"],
		[
			"The abnormal returns added up over several days after an event.",
			"La somme des rendements anormaux sur plusieurs jours après un événement.",
		],
		[
			"Here measured over the reaction day and the 5 following sessions. It shows whether a first reaction held, grew or faded.",
			"Mesuré ici sur le jour de réaction et les 5 séances suivantes. Il montre si la première réaction a tenu, s’est amplifiée ou s’est effacée.",
		],
	),
	event_study: e(
		["Event study", "Étude d’événement"],
		[
			"The standard method to measure how a price reacts to a piece of news.",
			"La méthode standard pour mesurer la réaction d’un cours à une nouvelle.",
		],
		[
			"Fit how the stock normally moves with the market on a past window, then measure how far it departs from that around the event date.",
			"On estime comment l’action bouge normalement avec le marché sur une période passée, puis on mesure l’écart autour de la date de l’événement.",
		],
	),
	event_window: e(
		["Event window", "Fenêtre d’événement"],
		[
			"The days around an event used to measure its effect.",
			"Les jours autour d’un événement servant à mesurer son effet.",
		],
	),
	benchmark: e(
		["Benchmark", "Indice de référence"],
		[
			"The index a stock is compared with, e.g. the S&P 500.",
			"L’indice auquel on compare une action, par exemple le S&P 500.",
		],
	),
	beta: e(
		["Beta", "Bêta"],
		[
			"How strongly a stock usually moves with its benchmark.",
			"À quel point une action bouge habituellement avec son indice.",
		],
		[
			"Beta 1.5 means the stock tends to move 1.5% when the benchmark moves 1%. Estimated here on about one year of daily returns before each event.",
			"Un bêta de 1,5 signifie que l’action bouge en général de 1,5 % quand l’indice bouge de 1 %. Estimé ici sur environ un an de rendements quotidiens avant chaque événement.",
		],
	),
	market_model: e(
		["Market model", "Modèle de marché"],
		[
			"Return = alpha + beta × benchmark return + noise.",
			"Rendement = alpha + bêta × rendement de l’indice + bruit.",
		],
	),
	z_score: e(
		["Z-score", "Score z"],
		[
			"How unusual a move is, in standard deviations.",
			"À quel point un mouvement est inhabituel, en écarts-types.",
		],
		[
			"A z-score of 2 or more means a move that happens on roughly 1 day in 20 or less. Below that, a move is probably noise.",
			"Un score z de 2 ou plus correspond à un mouvement qui arrive environ 1 jour sur 20 ou moins. En dessous, c’est probablement du bruit.",
		],
	),
	catalyst: e(
		["Catalyst", "Catalyseur"],
		[
			"A piece of news that moves a stock.",
			"Une nouvelle qui fait bouger une action.",
		],
	),
	guidance: e(
		["Guidance", "Prévisions de la société"],
		[
			"What the company itself says it expects for the next quarters.",
			"Ce que la société annonce elle-même pour les prochains trimestres.",
		],
	),
	consensus: e(
		["Consensus", "Consensus"],
		[
			"The average forecast of the analysts who follow a stock.",
			"La prévision moyenne des analystes qui suivent une action.",
		],
	),
	eps: e(
		["EPS (earnings per share)", "BPA (bénéfice par action)"],
		[
			"Net profit divided by the number of shares.",
			"Le bénéfice net divisé par le nombre d’actions.",
		],
	),
	revenue: e(
		["Revenue", "Chiffre d’affaires"],
		["Total sales over the period.", "Le total des ventes sur la période."],
	),
	earnings_surprise: e(
		["Earnings surprise", "Surprise sur résultats"],
		[
			"Gap between reported results and the consensus, in %.",
			"Écart entre les résultats publiés et le consensus, en %.",
		],
	),
	beat_miss: e(
		["Beat / miss", "Au-dessus / en dessous"],
		[
			"Results above (beat) or below (miss) the consensus.",
			"Résultats supérieurs (beat) ou inférieurs (miss) au consensus.",
		],
	),
	price_target: e(
		["Price target", "Objectif de cours"],
		[
			"The price an analyst expects the stock to reach, usually within 12 months.",
			"Le cours qu’un analyste pense voir atteint, en général sous 12 mois.",
		],
	),
	analyst_rating: e(
		["Analyst rating", "Recommandation d’analyste"],
		[
			"Buy / hold / sell opinion. An upgrade or downgrade can move a stock.",
			"Avis achat / conserver / vente. Un relèvement ou un abaissement peut faire bouger le cours.",
		],
	),
	m_and_a: e(
		["M&A", "Fusions-acquisitions"],
		[
			"Mergers and acquisitions: buying, selling or merging companies.",
			"Fusions et acquisitions : achat, vente ou fusion d’entreprises.",
		],
	),
	priced_in: e(
		["Priced in", "Déjà intégré dans le cours"],
		[
			"News the market already expected, so the price barely reacts.",
			"Une nouvelle que le marché attendait déjà, donc le cours réagit peu.",
		],
	),
	sell_the_news: e(
		["Sell the news", "Vendre la nouvelle"],
		[
			"The price falls on good news because buyers had already bought before it.",
			"Le cours baisse sur une bonne nouvelle car les acheteurs s’étaient déjà positionnés avant.",
		],
	),
	news_reaction_failure: e(
		["News-reaction failure", "Échec de réaction à la nouvelle"],
		[
			"Good news with no rise, or bad news with no fall. Often a sign the trend is turning.",
			"Bonne nouvelle sans hausse, ou mauvaise nouvelle sans baisse. Souvent signe d’un retournement.",
		],
	),
	uptrend: e(
		["Uptrend", "Tendance haussière"],
		["A lasting rise in price.", "Une hausse durable du cours."],
	),
	downtrend: e(
		["Downtrend", "Tendance baissière"],
		["A lasting fall in price.", "Une baisse durable du cours."],
	),
	drawdown: e(
		["Drawdown", "Repli (drawdown)"],
		[
			"The fall from a peak to the next low, in %.",
			"La baisse depuis un sommet jusqu’au creux suivant, en %.",
		],
	),
	rally: e(
		["Rally", "Rallye"],
		["A strong, fast rise.", "Une hausse forte et rapide."],
	),
	basket: e(
		["Basket", "Panier"],
		[
			"A group of stocks followed together.",
			"Un groupe d’actions suivies ensemble.",
		],
	),
	peer_group: e(
		["Peer group", "Groupe de pairs"],
		[
			"Companies in the same business, often moved by the same news.",
			"Des sociétés du même secteur, souvent influencées par les mêmes nouvelles.",
		],
	),
	adjusted_price: e(
		["Adjusted price", "Cours ajusté"],
		[
			"Past prices corrected for splits and dividends so they compare with today’s.",
			"Cours passés corrigés des divisions et dividendes pour être comparables à aujourd’hui.",
		],
	),
	stock_split: e(
		["Stock split", "Division d’action"],
		[
			"One share becomes several (NVDA 10-for-1 in 2024). The value does not change.",
			"Une action devient plusieurs (NVDA 10 pour 1 en 2024). La valeur ne change pas.",
		],
	),
	dividend: e(
		["Dividend", "Dividende"],
		["Cash paid to shareholders.", "Argent versé aux actionnaires."],
	),
	total_return: e(
		["Total return", "Rendement total"],
		["Price change plus dividends.", "Variation du cours plus les dividendes."],
	),
	bmo_amc: e(
		["BMO / AMC", "Avant ouverture / après clôture"],
		[
			"Results published before market open (BMO) or after market close (AMC).",
			"Résultats publiés avant l’ouverture (BMO) ou après la clôture (AMC).",
		],
		[
			"After-close news can only move the price at the next session, so the reaction is measured on the next trading day.",
			"Une nouvelle publiée après la clôture ne peut faire bouger le cours qu’à la séance suivante : la réaction est donc mesurée le jour de bourse suivant.",
		],
	),
	pre_market: e(
		["Pre-market", "Pré-marché"],
		[
			"Trading before the official open.",
			"Échanges avant l’ouverture officielle.",
		],
	),
	after_hours: e(
		["After-hours", "Après-bourse"],
		[
			"Trading after the official close.",
			"Échanges après la clôture officielle.",
		],
	),
	trading_session: e(
		["Trading session", "Séance de bourse"],
		["A day the exchange is open.", "Un jour où la bourse est ouverte."],
	),
	volume: e(
		["Volume", "Volume"],
		[
			"Number of shares traded. A move on high volume is more meaningful.",
			"Nombre d’actions échangées. Un mouvement sur fort volume est plus significatif.",
		],
	),
	volume_ratio: e(
		["Volume ratio", "Ratio de volume"],
		[
			"Volume on the day divided by the 20-day average.",
			"Volume du jour divisé par la moyenne sur 20 jours.",
		],
	),
	volatility: e(
		["Volatility", "Volatilité"],
		[
			"How much a price usually moves.",
			"L’ampleur habituelle des variations d’un cours.",
		],
	),
	market_cap: e(
		["Market cap", "Capitalisation boursière"],
		["Share price × number of shares.", "Cours × nombre d’actions."],
	),
	confounded_event: e(
		["Confounded event", "Événement confondu"],
		[
			"Another big piece of news hit the same days, so the move cannot be credited to this one alone.",
			"Une autre grosse nouvelle est tombée les mêmes jours : le mouvement ne peut pas être attribué à celle-ci seule.",
		],
	),
	look_ahead_bias: e(
		["Look-ahead bias", "Biais d’anticipation"],
		[
			"Using information that was not yet known at the time.",
			"Utiliser une information qui n’était pas encore connue à ce moment-là.",
		],
		[
			"Only articles published before an event count as what was expected. Articles written after a move often explain it after the fact.",
			"Seuls les articles publiés avant un événement comptent comme des attentes. Les articles écrits après un mouvement l’expliquent souvent après coup.",
		],
	),
	base_rate: e(
		["Base rate", "Taux de base"],
		[
			"How often a prediction would be right by chance.",
			"La fréquence à laquelle une prévision serait juste par hasard.",
		],
		[
			'Stocks rise in most periods, so "it will go up" is often right without any skill. A forecaster only shows skill by beating this rate.',
			"Les actions montent la plupart du temps, donc « ça va monter » est souvent juste sans aucun talent. Un prévisionniste ne montre du talent qu’en battant ce taux.",
		],
	),
	hit_rate: e(
		["Hit rate", "Taux de réussite"],
		[
			"Share of predictions that turned out right.",
			"Part des prévisions qui se sont révélées justes.",
		],
	),
	edge: e(
		["Edge", "Avantage"],
		["Hit rate minus base rate.", "Taux de réussite moins taux de base."],
	),
	horizon: e(
		["Horizon", "Horizon"],
		[
			"The time a prediction gives itself to come true.",
			"Le délai qu’une prévision se donne pour se réaliser.",
		],
	),
	verdict: e(
		["Verdict", "Verdict"],
		[
			"Right, wrong, partly right, or pending if the horizon has not passed yet.",
			"Juste, faux, partiellement juste, ou en attente si l’horizon n’est pas encore atteint.",
		],
	),
	filing: e(
		["SEC filing (8-K / 6-K)", "Dépôt SEC (8-K / 6-K)"],
		[
			"An official report a company must file with the US regulator after important events.",
			"Un rapport officiel qu’une société doit déposer auprès du régulateur américain après un événement important.",
		],
	),
	gap: e(
		["Gap", "Gap"],
		[
			"The jump between the previous close and the next open, often after news released outside trading hours.",
			"Le saut entre la clôture précédente et l’ouverture suivante, souvent après une nouvelle publiée hors séance.",
		],
	),
	pead: e(
		["Post-earnings drift (PEAD)", "Dérive post-résultats (PEAD)"],
		[
			"After an earnings surprise, prices tend to keep drifting in the same direction for weeks.",
			"Après une surprise sur les résultats, le cours a tendance à continuer de dériver dans le même sens pendant des semaines.",
		],
		[
			"Documented since Ball & Brown (1968). Here: after a gap of at least 3% on an earnings day, the method bets on continuation over 5, 20 and 60 sessions.",
			"Documentée depuis Ball & Brown (1968). Ici : après un gap d’au moins 3 % un jour de résultats, la méthode parie sur la continuation à 5, 20 et 60 séances.",
		],
	),
	moving_average: e(
		["Moving average (MA50 / MA200)", "Moyenne mobile (MA50 / MA200)"],
		[
			"The average of the last 50 or 200 closes: the medium and long-term trend.",
			"La moyenne des 50 ou 200 dernières clôtures : la tendance de moyen et de long terme.",
		],
	),
	episodic_pivot: e(
		["Episodic pivot", "Episodic pivot"],
		[
			"A big gap on a real change in the business, which often starts a new trend (Pradeep Bonde, “Stockbee”).",
			"Un gros gap sur un vrai changement de fond, qui lance souvent une nouvelle tendance (Pradeep Bonde, « Stockbee »).",
		],
	),
	close_location: e(
		["Close location", "Position de clôture"],
		[
			"Where the close sits in the day’s range: near the high means buyers were in control.",
			"Où se place la clôture dans la fourchette du jour : près du haut, les acheteurs avaient la main.",
		],
	),
	mfe: e(
		["MFE (maximum favorable excursion)", "MFE (excursion favorable maximale)"],
		[
			"The best gain reached at any close during the horizon, in the predicted direction.",
			"Le meilleur gain atteint à une clôture pendant l’horizon, dans le sens prévu.",
		],
	),
	mae: e(
		["MAE (maximum adverse excursion)", "MAE (excursion défavorable maximale)"],
		[
			"The worst loss reached at any close during the horizon, against the predicted direction.",
			"La pire perte atteinte à une clôture pendant l’horizon, contre le sens prévu.",
		],
	),
	cohort: e(
		["Cohort", "Cohorte"],
		[
			"A group of similar past events, e.g. “up moves on earnings”, whose outcomes are compared.",
			"Un groupe d’événements passés semblables, par exemple « hausses sur résultats », dont on compare la suite.",
		],
	),
	overfitting: e(
		["Overfitting", "Surapprentissage"],
		[
			"Finding a rule that worked on the past by pure chance; it then fails on new data.",
			"Trouver une règle qui a marché sur le passé par pur hasard ; elle échoue ensuite sur de nouvelles données.",
		],
	),
	distribution_day: e(
		["Distribution day", "Distribution day"],
		[
			"A session where the index closes at least 0.2% lower on higher volume than the day before: a sign of institutional selling (IBD).",
			"Une séance où l’indice clôture en baisse d’au moins 0,2 % sur un volume plus fort que la veille : signe de ventes institutionnelles (IBD).",
		],
		[
			"A distribution day stops counting after 25 sessions or once the index gains 5% above its close. Risk: normal (≤2 in 25 sessions), caution (3+), high (5+, or 3 in 15, or 2 in 5), severe (6+, or 4 in 15, or 5+ below the 50-day average).",
			"Un distribution day ne compte plus après 25 séances ou dès que l’indice gagne 5 % au-dessus de sa clôture. Risque : normal (≤2 sur 25 séances), prudence (3+), élevé (5+, ou 3 sur 15, ou 2 sur 5), sévère (6+, ou 4 sur 15, ou 5+ sous la moyenne 50 jours).",
		],
	),
	market_regime: e(
		["Market regime", "Régime de marché"],
		[
			"The state of the whole market at a date (healthy, under pressure…), which can make any signal work or fail.",
			"L’état du marché entier à une date (sain, sous pression…), qui peut faire réussir ou échouer n’importe quel signal.",
		],
	),
	regime_mismatch: e(
		["Regime mismatch", "Changement de régime"],
		[
			"A wrong signal during which the whole market changed state: the market, not the signal, may be to blame.",
			"Un signal faux pendant lequel le marché entier a changé d’état : le marché, plus que le signal, peut être en cause.",
		],
	),
	alpha: e(
		["Alpha", "Alpha"],
		[
			"What is left of a strategy’s return once the part explained by the market is removed: its real merit.",
			"Ce qui reste du rendement d’une stratégie une fois retirée la part expliquée par le marché : son vrai mérite.",
		],
		[
			"Estimated by a regression: strategy return = alpha + beta × market return. Shown per year.",
			"Estimé par une régression : rendement de la stratégie = alpha + bêta × rendement du marché. Affiché par an.",
		],
	),
	t_stat: e(
		["t-stat (HAC)", "t-stat (HAC)"],
		[
			"How many standard errors the alpha is from zero. Above 2: unlikely to be luck. HAC corrects for returns that follow each other.",
			"Combien d’erreurs-types séparent l’alpha de zéro. Au-dessus de 2 : peu probable que ce soit de la chance. HAC corrige pour des rendements qui se suivent.",
		],
	),
	r_squared: e(
		["R²", "R²"],
		[
			"The share of the strategy’s ups and downs explained by the market (0 to 1).",
			"La part des hauts et des bas de la stratégie expliquée par le marché (de 0 à 1).",
		],
	),
	confidence_interval: e(
		["Confidence interval", "Intervalle de confiance"],
		[
			"The range where the true rate probably lies (95%). With few cases it is wide: 7 right out of 12 means between 32% and 81%.",
			"La fourchette où se trouve probablement le vrai taux (95 %). Avec peu de cas elle est large : 7 justes sur 12, c’est entre 32 % et 81 %.",
		],
	),
	dilution: e(
		["Dilution", "Dilution"],
		[
			"Issuing new shares, which reduces each shareholder’s slice.",
			"L’émission de nouvelles actions, qui réduit la part de chaque actionnaire.",
		],
	),
	monte_carlo: e(
		["Monte Carlo simulation", "Simulation de Monte-Carlo"],
		[
			"Replaying thousands of random markets to measure how many false alarms a rule produces.",
			"Rejouer des milliers de marchés aléatoires pour mesurer combien de fausses alertes produit une règle.",
		],
	),
	drift_stat: e(
		["Drift statistic", "Statistique de dérive"],
		[
			"√n × the average 3-day z-score of the news: below −1.45 the price moved significantly against its news.",
			"√n × le z-score moyen sur 3 jours des nouvelles : sous −1,45 le cours est allé nettement contre ses nouvelles.",
		],
	),
	head_to_head: e(
		["Head to head", "Face à face"],
		[
			"Both methods judged on exactly the same events: the only fair comparison.",
			"Les deux méthodes jugées exactement sur les mêmes événements : la seule comparaison à armes égales.",
		],
	),
} as const satisfies Record<string, Entry>;

export type TermId = keyof typeof GLOSSARY;

export const isTermId = (id: string): id is TermId => id in GLOSSARY;

export const glossaryTerm = (id: string): Entry => {
	if (!isTermId(id)) throw new Error(`Unknown glossary term: ${id}`);
	return GLOSSARY[id];
};

/** Terms added for the method comparison, kept out of the analyzer prompt so its cache stays valid. */
export const METHOD_TERMS: readonly string[] = [
	"gap",
	"pead",
	"moving_average",
	"episodic_pivot",
	"close_location",
	"mfe",
	"mae",
	"cohort",
	"overfitting",
	"distribution_day",
	"market_regime",
	"regime_mismatch",
	"alpha",
	"t_stat",
	"r_squared",
	"confidence_interval",
	"dilution",
	"monte_carlo",
	"drift_stat",
	"head_to_head",
];
