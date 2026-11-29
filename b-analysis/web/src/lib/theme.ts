import { useEffect, useState } from "react";
import { readStorage, writeStorage } from "./storage";

const KEY = "bana.theme";

export const useDarkMode = () => {
	const [dark, setDark] = useState(() => readStorage(KEY) === "dark");
	useEffect(() => {
		document.documentElement.classList.toggle("dark", dark);
		writeStorage(KEY, dark ? "dark" : "light");
	}, [dark]);
	return [dark, setDark] as const;
};
