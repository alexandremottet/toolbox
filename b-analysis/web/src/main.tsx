import "@toolbox/b-analysis-ui/styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import { App } from "./App";
import { DataSourceProvider } from "./data/source";
import { AppLangProvider } from "./i18n/AppLangProvider";
import { isDesktop } from "./platform";

const Router = isDesktop() ? HashRouter : BrowserRouter;
const basename = isDesktop()
	? undefined
	: import.meta.env.BASE_URL.replace(/\/$/, "") || undefined;

// The dictionary only changes when `bana` runs, so a loaded file stays fresh for the session.
const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: Number.POSITIVE_INFINITY,
			retry: 1,
			refetchOnWindowFocus: false,
		},
	},
});

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<StrictMode>
			<QueryClientProvider client={queryClient}>
				<DataSourceProvider>
					<AppLangProvider>
						<Router basename={basename}>
							<App />
						</Router>
					</AppLangProvider>
				</DataSourceProvider>
			</QueryClientProvider>
		</StrictMode>,
	);
}
