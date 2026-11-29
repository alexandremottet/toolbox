import { Card } from "@toolbox/b-analysis-ui";
import { useLang } from "@toolbox/b-analysis-ui";
import { useEffect, useState } from "react";
import { getDictionaryRoot, isDesktop, setDictionaryRoot } from "../platform";

export const DesktopSettings = () => {
	const { lang } = useLang();
	const [root, setRoot] = useState("");
	useEffect(() => {
		getDictionaryRoot().then((r) => setRoot(r ?? ""));
	}, []);
	if (!isDesktop()) return null;
	const save = async () => {
		await setDictionaryRoot(root);
		window.location.reload();
	};
	return (
		<Card className="space-y-3">
			<p className="text-sm font-semibold">
				{lang === "fr" ? "Dossier du dictionnaire" : "Dictionary folder"}
			</p>
			<div className="flex gap-2">
				<input
					className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-sm"
					value={root}
					onChange={(e) => setRoot(e.target.value)}
				/>
				<button
					type="button"
					className="rounded-xl bg-fg px-4 py-2 text-sm font-medium text-bg"
					onClick={save}
				>
					{lang === "fr" ? "Enregistrer" : "Save"}
				</button>
			</div>
		</Card>
	);
};
