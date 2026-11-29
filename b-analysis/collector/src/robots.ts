import { z } from "zod";
import { DAY, cached } from "./cache";
import type { Gate } from "./gate";
import { HttpStatusError, type Net, PUBLISHER_UA } from "./net";

const ROBOTS_TTL = 7 * DAY;
const AGENT_TOKEN = "b-analysis";

type Rule = { allow: boolean; path: string };

const RobotsSchema = z.object({
	status: z.enum(["rules", "allow_all", "disallow_all"]),
	rules: z.array(z.object({ allow: z.boolean(), path: z.string() })),
});
export type Robots = z.infer<typeof RobotsSchema>;

export const parseRobots = (txt: string, agent = AGENT_TOKEN): Rule[] => {
	type Group = { agents: string[]; rules: Rule[] };
	const groups: Group[] = [];
	let current: Group | undefined;
	let lastWasAgent = false;
	for (const line of txt.split(/\r?\n/)) {
		const clean = line.replace(/#.*/, "").trim();
		const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(clean);
		if (!m) continue;
		const key = (m[1] ?? "").toLowerCase();
		const value = (m[2] ?? "").trim();
		if (key === "user-agent") {
			if (!current || !lastWasAgent) {
				current = { agents: [], rules: [] };
				groups.push(current);
			}
			current.agents.push(value.toLowerCase());
			lastWasAgent = true;
			continue;
		}
		lastWasAgent = false;
		if (!current || (key !== "allow" && key !== "disallow")) continue;
		if (key === "disallow" && value === "") continue;
		current.rules.push({ allow: key === "allow", path: value });
	}
	const token = agent.toLowerCase();
	const own = groups.filter((g) =>
		g.agents.some((a) => a !== "*" && token.includes(a)),
	);
	const chosen =
		own.length > 0 ? own : groups.filter((g) => g.agents.includes("*"));
	return chosen.flatMap((g) => g.rules);
};

const ruleRegex = (path: string): RegExp => {
	const anchored = path.endsWith("$");
	const body = (anchored ? path.slice(0, -1) : path)
		.split("*")
		.map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
		.join(".*");
	return new RegExp(`^${body}${anchored ? "$" : ""}`);
};

export const isAllowed = (rules: Rule[], pathAndQuery: string): boolean => {
	let best: Rule | undefined;
	for (const r of rules) {
		if (!ruleRegex(r.path).test(pathAndQuery)) continue;
		if (
			!best ||
			r.path.length > best.path.length ||
			(r.path.length === best.path.length && r.allow)
		)
			best = r;
	}
	return best ? best.allow : true;
};

const robotsPath = (net: Net, host: string) =>
	`${net.cacheDir}/robots/${host}.json`;

export const loadRobots = (
	net: Net,
	origin: URL,
	gate: Gate,
): Promise<Robots> =>
	cached({
		path: robotsPath(net, origin.host),
		ttlMs: ROBOTS_TTL,
		schema: RobotsSchema,
		now: net.now,
		offline: net.offline,
		load: async (): Promise<Robots> => {
			const res = await gate(() =>
				net.fetch(`${origin.protocol}//${origin.host}/robots.txt`, {
					headers: { "User-Agent": PUBLISHER_UA },
				}),
			);
			// RFC 9309: 4xx means no restrictions; a 5xx is not cached so the next run asks again.
			if (res.status >= 500) throw new HttpStatusError(res.url, res.status, "");
			if (!res.ok) return { status: "allow_all", rules: [] };
			return { status: "rules", rules: parseRobots(await res.text()) };
		},
	});

export const robotsAllow = (robots: Robots, url: URL): boolean =>
	robots.status === "allow_all" ||
	(robots.status === "rules" &&
		isAllowed(robots.rules, `${url.pathname}${url.search}`));
