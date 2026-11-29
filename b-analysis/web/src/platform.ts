import { isDesktop } from "@toolbox/platform";

type TauriInternals = {
	invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
};

export { isDesktop };

const tauri = (): TauriInternals | undefined =>
	(globalThis as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;

export const DESKTOP_DATA_URL = "bana://dictionary";

export const getDataBaseUrl = async (): Promise<string> => {
	if (isDesktop()) return DESKTOP_DATA_URL;
	const fromEnv = import.meta.env.VITE_DATA_URL;
	if (fromEnv) return fromEnv;
	return `${import.meta.env.BASE_URL.replace(/\/$/, "")}/data`;
};

// On desktop the dictionary is read from disk by the Rust shell, so fetch is routed to it.
export const getDataFetch = (): typeof fetch | undefined => {
	const t = tauri();
	if (!t) return undefined;
	return (async (input: RequestInfo | URL) => {
		const url =
			typeof input === "string"
				? input
				: input instanceof URL
					? input.href
					: input.url;
		const path = url.slice(DESKTOP_DATA_URL.length).replace(/^\/+/, "");
		const body = await t.invoke<string | null>("read_dictionary_file", {
			path,
		});
		return body === null
			? new Response("not found", { status: 404 })
			: new Response(body, {
					status: 200,
					headers: { "content-type": "application/json" },
				});
	}) as typeof fetch;
};

export const getDictionaryRoot = async (): Promise<string | undefined> =>
	tauri()?.invoke<string>("dictionary_root");

export const setDictionaryRoot = async (path: string): Promise<void> => {
	await tauri()?.invoke("set_dictionary_root", { path });
};
