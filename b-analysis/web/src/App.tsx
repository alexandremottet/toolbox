import { type ComponentType, lazy } from "react";
import { Route, Routes } from "react-router-dom";
import { NotFound } from "./components/States";
import { Layout } from "./layout/Layout";

const page = <K extends string, P extends object>(
	load: () => Promise<{ [k in K]: ComponentType<P> }>,
	name: K,
) => lazy(async () => ({ default: (await load())[name] }));

const Home = page(() => import("./routes/Home"), "Home");
const Explore = page(() => import("./routes/Explore"), "Explore");
const Moves = page(() => import("./routes/Moves"), "Moves");
const Stocks = page(() => import("./routes/Stocks"), "Stocks");
const StockPage = page(() => import("./routes/StockPage"), "StockPage");
const Groups = page(() => import("./routes/Groups"), "Groups");
const GroupPage = page(() => import("./routes/GroupPage"), "GroupPage");
const EventPage = page(() => import("./routes/EventPage"), "EventPage");
const Glossary = page(() => import("./routes/Glossary"), "Glossary");
const Calendar = page(() => import("./routes/Calendar"), "Calendar");
const Updates = page(() => import("./routes/Updates"), "Updates");
const Watchlist = page(() => import("./routes/Watchlist"), "Watchlist");
const Methods = page(() => import("./routes/Methods"), "Methods");

export const App = () => (
	<Routes>
		<Route element={<Layout />}>
			<Route index element={<Home />} />
			<Route path="explore" element={<Explore mode="explore" />} />
			<Route path="events" element={<Explore mode="events" />} />
			<Route path="events/:id" element={<EventPage />} />
			<Route path="moves" element={<Moves />} />
			<Route path="stocks" element={<Stocks />} />
			<Route path="stocks/:ticker" element={<StockPage />} />
			<Route path="groups" element={<Groups />} />
			<Route path="groups/:id" element={<GroupPage />} />
			<Route path="methods" element={<Methods />} />
			<Route path="glossary" element={<Glossary />} />
			<Route path="calendar" element={<Calendar />} />
			<Route path="updates" element={<Updates />} />
			<Route path="watchlist" element={<Watchlist />} />
			<Route path="*" element={<NotFound />} />
		</Route>
	</Routes>
);
