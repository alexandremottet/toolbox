import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles.css";
import { PreviewApp } from "./PreviewApp";

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<StrictMode>
			<PreviewApp />
		</StrictMode>,
	);
}
