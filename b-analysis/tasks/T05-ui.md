# T05: `@bana/ui`: shared React components

## Goal
All visual building blocks, shared by the web app and the desktop app. The components are presentational: they get data through props and never fetch. They can be built against fixtures before the real data exists.

Deps: `react` 18, `tailwindcss` 3, `@radix-ui/react-*` (tooltip, popover, tabs, dropdown-menu, dialog), `lucide-react`, `lightweight-charts`, `clsx`, `@bana/core`. Use Storybook-lite: a `src/__preview__/` Vite page listing every component with fixture data (`pnpm -F @bana/ui preview`). No Storybook dependency.

## Look (from the reference screenshot)
- Light theme first, dark theme via `class="dark"`. Neutral greys, white cards, one accent colour. Up = green, down = red, used only for data.
- Generous whitespace, rounded-xl/2xl cards, soft shadows, Inter (or the system font), bold large headings, small UPPERCASE grey eyebrows ("BIGGEST SURPRISE").
- A fixed left sidebar with sections, a centred search pill with a `Ctrl K` hint, segmented filter tabs, and a dropdown on the right of the tabs.

## Components
```
layout/
  AppShell          sidebar + topbar + main slot; collapsible sidebar (icon at the top right of it)
  Sidebar           sections: (Home, Explore, Biggest moves) / Library (Stocks, Groups, Events) / Your stuff (Watchlist, Calendar, Updates); footer: language switch FR/EN
  SearchCommand     Ctrl/Cmd+K palette; props: items, onSelect; fuzzy matches tickers, events, terms
  FilterTabs        segmented control (All / categories) + right-side dropdown slot
primitives/
  Term              <Term id="abnormal_return">abnormal return</Term> → text + "?" icon; tooltip = short, click → popover with long + link to the glossary page
  Pct               formatted signed %, coloured, with an optional "vs index" sub-line
  Money             currency-aware (USD/EUR) number formatting, locale from the lang
  Badge, Card, Eyebrow, Skeleton
  LangProvider      context { lang, setLang }; useT() for UI strings (src/strings.ts, en+fr)
domain/
  HeroTrend         dark banner: title, subtitle, mini sparkline, 3-4 key event thumbnails, "See the whole trend >"
  SpotlightRow      horizontal carousel of SpotlightCard (eyebrow, title, ticker, Pct, small chart)
  PriceChart        lightweight-charts: adjusted line/candles, trend bands (up/down shaded), event markers (icon by category); onMarkerClick(eventId); toggles: vs benchmark (normalised), volume
  EventCard         category icon, date, title, summary, Reaction (d1/d5/d20, abnormal, CAR), confounded badge, sources list
  ExpectationTable  rows of Expectation: expected / actual / surprise, beat/miss badge
  PredictionList    claim, quote, publisher, horizon, verdict badge (right/wrong/partly/pending/unscorable), outcome
  PublisherStats    table: publisher, n, hit rate, baseline, edge (all with <Term>)
  GroupChart        normalised % lines per member, shared-trend bands
  CategoryIcon      one lucide icon per EventCategory
```

Every number with a market meaning shown to the user gets a `<Term>` next to its label. This is a rule; reviewers check for it.

## Tests
- `vitest` + `@testing-library/react` for: Term (tooltip text in both languages, throws on an unknown id in dev), Pct formatting and colours, FilterTabs selection, SearchCommand keyboard (Ctrl+K opens, arrows move, Enter selects).
- The preview page renders every component without console errors (smoke test with happy-dom).
