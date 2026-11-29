import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

// UI-kit components render plain <a href="/..."> (sidebar, glossary links in "?" popovers).
// Route them through the router instead of reloading the page.
export const useLinkInterceptor = () => {
	const navigate = useNavigate();
	useEffect(() => {
		const onClick = (e: MouseEvent) => {
			if (
				e.defaultPrevented ||
				e.button !== 0 ||
				e.metaKey ||
				e.ctrlKey ||
				e.shiftKey ||
				e.altKey
			)
				return;
			const a = (e.target as Element | null)?.closest?.("a");
			if (!a || a.target || a.hasAttribute("download")) return;
			const href = a.getAttribute("href");
			if (
				!href?.startsWith("/") ||
				href.startsWith("//") ||
				href.startsWith("/data/")
			)
				return;
			e.preventDefault();
			navigate(href);
		};
		document.addEventListener("click", onClick);
		return () => document.removeEventListener("click", onClick);
	}, [navigate]);
};
