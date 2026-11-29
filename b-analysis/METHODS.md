# b-analysis : comparer ta technique avec les méthodes des skills

Statut : proposition, rien n'est codé. J'attends ton feu vert.

Les termes de marché marqués **❔** ont leur définition juste à côté. Dans l'app, ils iront dans le glossaire (`packages/core/glossary.ts`) avec l'icône "?".

---

## Partie 1. Tes exigences

Reprises de ton message du 2026-11-19, plus ce qui était déjà décidé dans PLAN.md :

- Regarder si les skills du repo `claude-trading-skills` apportent d'autres choses utiles à b-analysis.
- Si oui : **garder ta technique telle quelle** et **ajouter les autres à côté, pour comparer**. Rien ne la remplace.
- Rappel des contraintes déjà posées :
  - Plan FMP gratuit : 250 appels/jour, tout est mis en cache, rien n'est téléchargé deux fois.
  - Vocabulaire du marché, avec un "?" et une définition FR/EN.
  - Projet éducatif et pour le fun, mais précis.
  - Claude Code (`claude -p`) pour lire les articles, parce que c'est le moins cher.

---

## Partie 2. Mon analyse

### 2.1 Ta technique, en une phrase

Pour chaque action : on détecte les grosses variations (**abnormal return** ❔ *rendement anormal : la variation de l'action moins ce que le marché explique, via son bêta face au S&P 500*), on lit les articles autour (FMP, SEC, GDELT), Claude en extrait les **prédictions**, puis un code sans IA vérifie si elles étaient justes, en comparant avec le **base rate** ❔ *taux de base : le % de fois où « ça monte » aurait été juste sans rien savoir*.

Dans la suite, je l'appelle **méthode « Articles »**. Elle reste la méthode n°1, sans aucun changement.

### 2.2 L'idée : des « méthodes » qui répondent à la même question

Les skills ne font pas la même chose que toi. La plupart sont des **screeners** ❔ *filtres qui cherchent, dans des centaines d'actions, celles qui remplissent des critères*, ou des outils pour passer des ordres. Mais six d'entre eux contiennent une **autre manière de prévoir ou d'expliquer une réaction**, et c'est exactement ce qui se compare à ta technique.

Je propose donc que chaque méthode produise la même chose qu'une prédiction d'article :

```ts
Signal {
  methodId,            // 'articles' | 'earnings_score' | 'pead' | 'catalyst_quality' | ...
  ticker,
  asOf,                // date de décision : la méthode n'a vu que les données jusqu'ici
  direction,           // 'up' | 'down' | 'neutral'
  horizonDays,         // 5 et 20 séances pour toutes les méthodes (+ l'horizon de l'article)
  strength?,           // score 0-100 ou grade A-D quand la méthode en a un
  rationale: { en, fr }
}
```

Toutes les méthodes passent ensuite par **le même juge** : le `scorePrediction` qui existe déjà dans `packages/quant/src/scoring.ts`. Même calcul de réaction, même comparaison au taux de base, mêmes verdicts. C'est ce qui rend la comparaison honnête : seule la façon de prévoir change.

### 2.3 Ce que je propose d'ajouter (6 méthodes + 2 couches de contexte)

| # | Méthode | Skill d'origine | Question à laquelle elle répond | Données (plan gratuit) |
|---|---|---|---|---|
| 1 | **Articles** (la tienne) | – | Qu'avaient prévu les articles ? | déjà en place |
| 2 | **Score de réaction aux résultats** | earnings-trade-analyzer | Une formule simple prix + volume prévoit-elle mieux que les articles ? | prix (en cache) + dates de résultats via SEC 8-K item 2.02 |
| 3 | **PEAD** | pead-screener | Après la réaction aux résultats, le cours continue-t-il dans le même sens ? | prix seulement |
| 4 | **Qualité du catalyseur** | stockbee-episodic-pivot-analyzer | Une grille de règles fixes juge-t-elle l'événement mieux que Claude ? | catégories déjà extraites + prix |
| 5 | **Échec de réaction aux nouvelles** | news-reaction-failure-analyzer | Le cours a-t-il ignoré une série de bonnes (ou mauvaises) nouvelles ? | événements déjà classés + prix |
| 6 | **Statistique des mouvements passés** | stockbee-20pct-study + setup-fluency-trainer | « Après ce genre de mouvement, qu'est-il arrivé d'habitude ? » | prix seulement |
| A | Contexte : **régime de marché** | market-breadth-analyzer, ibd-distribution-day-monitor | La justesse dépend-elle de l'état du marché ? | CSV public gratuit + SPY |
| B | Bilan : **alpha résiduel** | residual-edge-analyzer, signal-postmortem | Suivre la méthode X bat-il simplement « acheter le S&P 500 » ? | calcul local |

Coût FMP de tout ça : **environ 0 appel en plus**. Les prix de AAPL, NVDA, ASML et SPY sont déjà en cache. Les dates de résultats viennent de la SEC (gratuit). Le CSV de breadth est public. Seule l'option 2.6 (consensus des analystes) coûterait 1 appel par action.

#### Méthode 2. Score de réaction aux résultats (earnings-trade-analyzer)

Le skill note chaque publication de résultats de 0 à 100 avec 5 facteurs, puis donne un grade A/B/C/D :

| Facteur | Poids | Mesure |
|---|---|---|
| **Gap** ❔ *écart entre la clôture d'avant et l'ouverture d'après l'annonce* | 25 % | ≥10 % → 100 … <1 % → 15 |
| Tendance avant résultats | 30 % | rendement des 20 séances avant |
| Volume | 20 % | moyenne 20 j / moyenne 60 j |
| Position vs **MA200** ❔ *moyenne mobile des 200 dernières clôtures : la tendance de fond* | 15 % | distance en % |
| Position vs **MA50** ❔ *idem sur 50 séances : la tendance moyenne* | 10 % | distance en % |

Le skill gère le **BMO/AMC** ❔ *Before Market Open / After Market Close : annonce avant l'ouverture ou après la clôture*, ce qui change le jour du gap. Chez nous c'est plus précis que dans le skill, parce que l'heure exacte vient du `acceptanceDateTime` de la SEC.

**Signal produit :** grade A ou B avec gap haussier → `up` à 5 et 20 séances ; grade A ou B avec gap baissier → `down` ; C ou D → `neutral` (pas de prédiction notée).

**Ce que ça compare :** sur le même événement, une formule purement mécanique face à ce que disaient les journalistes et les analystes.

Limite à connaître : sur le plan gratuit, `earnings` ne renvoie que 5 lignes, donc pas l'**EPS surprise** ❔ *écart entre le bénéfice par action publié et celui attendu par le consensus* sur 5 ans. Le score n'en a pas besoin : il n'utilise que les prix.

#### Méthode 3. PEAD (pead-screener)

**PEAD** ❔ *Post-Earnings Announcement Drift, la dérive post-résultats : un phénomène documenté depuis 1968 où le cours continue de dériver dans le sens de la surprise pendant des semaines*.

Le skill regarde les bougies hebdomadaires après un gap haussier : une **bougie rouge** ❔ *semaine qui clôture plus bas qu'elle n'a ouvert* qui sert de repli, puis une cassure au-dessus de son plus haut. Il classe chaque cas en `MONITORING`, `SIGNAL_READY`, `BREAKOUT` ou `EXPIRED` (au-delà de 5 semaines).

**Pour b-analysis**, je garde la partie mesure et je laisse de côté la partie trading (entrée, stop) :
- signal `up` (ou `down` pour un gap baissier) sur 20 et 60 séances après le jour de réaction ;
- on affiche la dérive réelle (rendement anormal cumulé jour 2 → jour 20 / 60) ;
- l'étiquette du motif hebdomadaire (repli, cassure) pour chaque événement.

**Ce que ça compare :** les articles disent souvent « la hausse va continuer » ou « c'est déjà dans les prix ». Le PEAD est la version statistique de cette question.

#### Méthode 4. Qualité du catalyseur (stockbee-episodic-pivot-analyzer)

**Catalyseur** ❔ *l'événement qui déclenche le mouvement : résultats, rachat, lancement…*. **Episodic Pivot** ❔ *(méthode de Pradeep Bonde, « Stockbee ») un gros gap sur un vrai changement de fond, qui marque souvent le début d'une nouvelle tendance*.

Le skill note la qualité du catalyseur avec une **grille fixe**, sans IA :
- **Forte :** relèvement de **guidance** ❔ *prévisions officielles de l'entreprise*, « beat-and-raise » ❔ *battre le consensus ET relever ses prévisions*, gros contrat, autorisation réglementaire.
- **Moyenne :** rachat (M&A), lancement de produit, partenariat.
- **Faible :** **upgrade** ❔ *un analyste relève sa recommandation*, simple thème ou histoire, nouvelle vague.
- **Malus** si le texte parle de **dilution** ❔ *émission de nouvelles actions qui réduit la part de chacun*, enquête, procès, démission, **downgrade**.
- Puis il confirme avec le prix : gap, volume par rapport à la normale, **close location** ❔ *où le cours clôture dans la fourchette du jour : près du haut = acheteurs aux commandes*.

Résultat : `ACTIONABLE_DAY1`, `DAY1_WATCH`, `DELAYED_EP_WATCH`, `CATALYST_WATCH` ou `REJECT`.

**Pour b-analysis :** la grille s'applique aux `category` que Claude extrait déjà (`guidance`, `m_and_a`, `product_launch`, `analyst_action`…), donc aucun appel en plus. Signal : `up`/`down` pour les deux premiers états.

**Ce que ça compare :** l'avis de Claude (sa `confidence` et son `expectedImpact`) face à une grille simple et transparente. Si la grille fait aussi bien que Claude, c'est une vraie leçon.

#### Méthode 5. Échec de réaction aux nouvelles (news-reaction-failure-analyzer)

Tu as déjà la vue « bonne nouvelle, cours en baisse » au niveau d'un événement. Ce skill apporte **un test statistique sur une série**, qui évite un piège :

- Le piège : sous le pur hasard, environ 69 % des événements isolés « ne réagissent pas assez ». Une règle naïve du type « moins de la moitié des bonnes nouvelles ont fait monter le cours » conclurait à un échec 48 à 83 % du temps, **sur du bruit**.
- Le test du skill :
  - pour chaque bonne nouvelle, le **z-score** ❔ *combien d'écarts-types le mouvement représente : 2 = rare, 0 = normal* du rendement sur 3 séances ;
  - on regroupe les nouvelles dont les fenêtres de 3 jours se chevauchent (sinon le même mouvement compte plusieurs fois) ;
  - `drift_stat = √n × moyenne(z3)`, avec n = nombre de groupes ;
  - **CONFIRMED** seulement si `drift_stat ≤ −1,45` **et** au plus 25 % des nouvelles ont fait réagir le cours. Le seuil 1,45 a été choisi par simulation **Monte-Carlo** ❔ *on rejoue des milliers de marchés aléatoires pour mesurer combien de fausses alertes sort la règle* pour garder moins de 8 % de faux positifs ;
  - moins de 3 groupes → `INSUFFICIENT_EVIDENCE`, jamais une conclusion forcée.
- Il classe aussi les sources sur 4 niveaux : émetteur (communiqué de l'entreprise) → SEC / statistiques officielles → agence de presse → portail. Ça se branche directement sur tes sources (SEC, FMP, GDELT).

**Pour b-analysis :** on lance le test par action et par trimestre, sur les événements que Claude a marqués `expectedImpact: up` (et à part ceux marqués `down`). La partie **COT** du skill (positions des spéculateurs sur les contrats à terme) ne s'applique pas aux actions et demande FMP Premium, donc je la laisse de côté.

**Ce que ça compare :** pas une prédiction de plus, mais un verdict sur une période : « au T3 2024, NVDA a ignoré ses bonnes nouvelles » (signal souvent cité de fin de hausse), à confronter avec ce que disaient les articles du moment.

#### Méthode 6. Statistique des mouvements passés (stockbee-20pct-study + setup-fluency-trainer)

Le skill de Stockbee étudie tous les mouvements de ±20 % : il les classe par catalyseur, puis note ce qui s'est passé après, à 1, 3, 5, 10 et 20 séances, avec :
- **MFE** ❔ *Maximum Favorable Excursion : le meilleur gain atteint pendant la période* ;
- **MAE** ❔ *Maximum Adverse Excursion : la pire perte atteinte pendant la période* ;
- continuation ou **retournement** ❔ *le cours repart dans l'autre sens*.

Puis il fait des **cohortes** ❔ *groupes d'événements semblables, par exemple « hausse + résultats + clôture près du haut »* avec des garde-fous contre le **surapprentissage** ❔ *trouver une règle qui marche sur le passé par pur hasard* : 10 cas minimum, moins de 30 = « préliminaire », ne pas tester des centaines de combinaisons, pas d'information du futur.

**Pour b-analysis :** on remplace « ±20 % » par **tes** mouvements détectés (z ≥ 2 sur le rendement anormal), et le signal est « ce que la cohorte a fait d'habitude » : si les hausses sur résultats ont continué 6 fois sur 10 à 20 séances, alors `up`, sinon `neutral`. La cohorte n'utilise que les événements **antérieurs** à la date (sinon c'est tricher).

**Ce que ça compare :** les articles face à la mémoire statistique du titre lui-même.

Honnêteté sur la taille : 3 actions × 5 ans donnent environ 20 publications de résultats par action et quelques dizaines de grands mouvements. La plupart des cohortes resteront « préliminaires ». L'app l'affichera clairement : c'est éducatif.

#### Couche A. Régime de marché (market-breadth-analyzer, ibd-distribution-day-monitor)

Pas une méthode de prédiction : une **étiquette de contexte** sur chaque événement.
- **Breadth** ❔ *largeur du marché : la part des actions qui participent à la hausse. Une hausse portée par 10 géants est fragile.* Le skill donne un score 0-100 à partir d'un CSV public de TraderMonty (historique depuis 2016, sans clé). On stocke le score du jour de chaque événement.
- **Distribution days** ❔ *(méthode IBD) séances où le S&P 500 baisse d'au moins 0,2 % sur un volume plus fort que la veille : signe de ventes institutionnelles*. Le compte sur 25 séances se calcule avec les prix ^GSPC qu'on a déjà (gratuit).

Ce que ça permet : une vue « justesse de chaque méthode **par régime** » (marché sain / fragile). Le skill signal-postmortem a d'ailleurs une catégorie `REGIME_MISMATCH` ❔ *le signal était bon mais le marché entier a changé de sens* que l'on peut ajouter à nos verdicts.

#### Couche B. Bilan par méthode : alpha résiduel (residual-edge-analyzer + signal-postmortem)

Pour chaque méthode, on construit une **stratégie fictive** : « acheter quand la méthode dit `up`, vendre quand elle dit `down`, garder 20 séances ». Puis on fait ce que fait le skill :
- une **régression** ❔ *ajuster une droite : rendement de la stratégie = alpha + bêta × rendement du marché* face au S&P 500 (SPY) ;
- l'**alpha** ❔ *ce qu'il reste une fois retiré ce que le marché explique : le vrai mérite de la méthode* avec un **t-stat HAC** ❔ *test de « est-ce plus que du hasard », corrigé pour des rendements qui se suivent* ;
- les verdicts du skill : `RESIDUAL_EDGE` (vrai mérite), `BASELINE_EXPLAINED` (le marché explique tout), `RESIDUAL_FRAGILE` (instable), `INSUFFICIENT_EVIDENCE`.

C'est la ligne du bas du tableau comparatif. Elle répond à la question la plus intéressante : « suivre les articles sur NVDA en 2023, c'était juste surfer sur l'IA, ou il y avait un vrai plus ? ».

### 2.4 Ce que ça donne dans l'app

- **Nouvel écran « Méthodes »** (sidebar → Library) : un tableau méthode × indicateurs, filtrable par action, groupe, période et régime :

  | Méthode | n | Taux de réussite | Taux de base | Écart | Rendement anormal moyen | Alpha (t-stat) | Statut |
  |---|---|---|---|---|---|---|---|

  Chaque taux a un **intervalle de confiance** ❔ *fourchette où se trouve probablement le vrai taux ; avec 12 cas, « 58 % » veut dire « entre 32 % et 81 % »* (méthode de Wilson), sinon les petits échantillons trompent.
- **Page Événement** : une ligne par méthode sous le titre : « Articles : ↑ (3 sur 4 publieurs) · Score résultats : B ↑ · Catalyseur : fort · Cohorte : ↑ 6/10 · Réel : +8,2 % à 20 j ». C'est la comparaison côte à côte que tu demandes.
- **Page Action** : sur le graphique, un sélecteur pour afficher les signaux d'une méthode (marqueurs), et une bande « régime de marché » en dessous.
- **Carte « spotlight » sur l'accueil** : « La méthode qui a le mieux battu le hasard ce trimestre ».

### 2.5 Ce que je ne propose pas, et pourquoi

| Skills | Pourquoi pas |
|---|---|
| canslim, vcp, momentum-burst, exhaustion-hammer, us-undervalued-growth, finviz, value/dividend screeners | Ils scannent des centaines d'actions pour en choisir : ça vide les 250 appels/jour en une fois, et ça répond à « quoi acheter ? », pas à « pourquoi ça a bougé ? ». |
| cot-contrarian-detector, contrarian-setup-gate | Contrats à terme, pas actions ; et FMP Premium. On garde seulement le test statistique de l'étape 2 (méthode 5). |
| position-sizer, breakout-trade-planner, parabolic-short, pre-trade-discipline-gate, drawdown-circuit-breaker, portfolio-manager, mt5 | Passer et gérer des ordres. b-analysis n'achète rien. |
| Kanchi / dividendes / fiscalité | Hors sujet. |
| earnings-calendar, economic-calendar-fetcher | Erreur 402 sur le gratuit. Les dates de résultats viennent déjà de la SEC. |
| institutional-flow-tracker (13F) | FMP payant ; la version SEC gratuite est lourde et trimestrielle avec 45 jours de retard. Plus tard, peut-être. |
| technical-analyst, breadth-chart-analyst, sector-analyst | Lecture d'images de graphiques : subjectif, pas reproductible. |
| macro-regime-detector, bubble-detector, druckenmiller, exposure-coach | Ils décident d'une exposition de portefeuille sur 1-2 ans ; demandent yfinance ou des saisies manuelles. |
| market-news-analyst | Son score d'impact est une note manuelle ; chez toi la réaction est **mesurée**, c'est mieux. Ses « pièges » (sur-attribution, mesurer l'ampleur de la surprise) sont déjà dans PLAN.md 2.13. |
| edge-* pipeline, backtest-expert, strategy-pivot-designer | Inventer et optimiser des stratégies de trading. Je reprends seulement leurs garde-fous contre le surapprentissage (méthode 6, couche B). |
| crypto-regime-analyzer, theme-detector | Hors sujet ou besoin de FinViz. |

**Peut-être plus tard, pour les groupes :** pair-trade-screener. Le **spread** ❔ *écart normalisé entre deux actions* NVDA/ASML et son z-score diraient quand les deux « se séparent », à expliquer par les articles. Prix gratuits pour les deux, mais c'est un autre sujet.

### 2.6 Option : une 7e méthode « consensus des analystes »

Elle ne vient pas d'un skill, je l'ajoute parce qu'elle est gratuite : `grades-historical` renvoie chaque mois le nombre d'analystes à **Strong Buy / Buy / Hold / Sell** ❔ *achat fort / achat / conserver / vendre*. Signal : le solde passe nettement à l'achat → `up`. 1 appel par action, une fois. Ça compare les **analystes** aux **journalistes**, ce qui est souvent révélateur.

### 2.7 Deux points de précision que ce travail fait apparaître

1. **Claude connaît la suite de l'histoire.** Il a lu sur internet ce qui est arrivé à NVDA en 2023. Quand il classe un article (`expectedImpact`, `confidence`), il peut être influencé sans le vouloir : c'est un **biais d'anticipation** ❔ *look-ahead bias : utiliser une info qu'on ne pouvait pas avoir à la date*. Les méthodes 2, 3, 5, 6 n'utilisent que des prix et sont donc **à l'abri** ; c'est un bon contrôle de ta méthode. Mesures proposées :
   - le prompt dit explicitement « juge uniquement à partir de ce texte, daté du X » et ne reçoit aucun prix après la date ;
   - on affiche à part les événements postérieurs à la date de connaissance du modèle, où ce biais n'existe pas.
   - En conséquence, je **ne propose pas** une méthode « Claude fait ses propres scénarios » (scenario-analyzer) sur l'historique : elle serait contaminée.
2. **Comparer sur les mêmes événements.** Chaque méthode ne s'exprime pas toujours (le score résultats ne parle qu'aux dates de résultats). Le tableau aura donc deux modes : « tous les signaux de chaque méthode » et « **seulement les événements où toutes les méthodes ont un avis** ». Seul le second est une vraie comparaison à armes égales.

### 2.8 Où ça va dans le code

- **Nouveau paquet `packages/methods`** : une interface `Method` et un fichier par méthode (`articles.ts` qui enveloppe l'existant sans le modifier, `earningsScore.ts`, `pead.ts`, `catalystQuality.ts`, `newsFailure.ts`, `moveCohort.ts`, `analystConsensus.ts`). Que du calcul pur, testé avec les fixtures de `quant`.
- **`packages/quant`** : on ajoute MFE/MAE, moyennes mobiles, intervalles de Wilson, régression avec HAC. Le reste existe déjà.
- **`packages/core`** : schéma `Signal` + `MethodStats`, nouveaux termes du glossaire (FR/EN).
- **`packages/collector`** : dates de résultats depuis la SEC (8-K item 2.02, déjà récupérés), CSV de breadth en cache.
- **Dictionnaire** : `stocks/NVDA/signals/<méthode>.json` et `methods/summary.json`, séparés des événements. Ta technique écrit toujours ses fichiers comme aujourd'hui.
- **CLI** : `bana methods run NVDA` (sans aucun appel FMP si le cache est plein), `bana methods run --all --offline`.
- **UI** : écran Méthodes, ligne de méthodes sur la page Événement, sélecteur sur le graphique.

### 2.9 Ordre proposé

1. **Socle** : paquet `methods`, schéma `Signal`, méthode « Articles » branchée dessus, écran Méthodes avec intervalles de confiance.
2. **Méthodes sur les prix** : score résultats (2), PEAD (3), cohortes + MFE/MAE (6).
3. **Méthodes sur tes événements** : qualité du catalyseur (4), échec de réaction (5).
4. **Contexte et bilan** : régime de marché (A), alpha résiduel + REGIME_MISMATCH (B).
5. Option : consensus des analystes (2.6).

### 2.10 Questions pour toi

1. Tu valides la liste des méthodes 2 à 6 + couches A et B ? Tu veux l'option 2.6 ?
2. Horizons communs de comparaison : **5 et 20 séances** (comme signal-postmortem), en plus de l'horizon propre à chaque article. Ça te va ?
3. La couche A utilise un CSV public hébergé par l'auteur des skills (TraderMonty sur GitHub Pages). D'accord pour dépendre de cette source ? Sinon on garde seulement les distribution days, calculés chez nous.
