// Smoke test: serves the built dist/ with the fixture dictionary (vite preview) and drives it with Playwright.
// Run after `pnpm -F web build`: `pnpm -F web smoke`. Screenshots land in screens/.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const screens = join(appDir, "screens");
const port = Number(process.env.SMOKE_PORT ?? 4317);
const base = `http://127.0.0.1:${port}`;
mkdirSync(screens, { recursive: true });

const fail = (msg) => {
	throw new Error(msg);
};

const mainChunk = () => {
	const html = readFileSync(join(appDir, "dist/index.html"), "utf8");
	const src =
		/<script type="module"[^>]*src="\/([^"]+)"/.exec(html)?.[1] ??
		fail("no entry script in dist/index.html");
	const bytes = readFileSync(join(appDir, "dist", src));
	return { src, kb: gzipSync(bytes).length / 1024 };
};

const startPreview = () =>
	new Promise((resolve, reject) => {
		const vite = join(appDir, "node_modules/.bin/vite");
		const child = spawn(
			vite,
			[
				"preview",
				"--port",
				String(port),
				"--strictPort",
				"--host",
				"127.0.0.1",
			],
			{
				cwd: appDir,
				env: {
					...process.env,
					DICTIONARY_PATH: join(appDir, "fixtures/dictionary"),
				},
				stdio: ["ignore", "pipe", "pipe"],
			},
		);
		let out = "";
		const onData = (d) => {
			out += d;
			if (out.includes(String(port))) resolve(child);
		};
		child.stdout.on("data", onData);
		child.stderr.on("data", onData);
		child.on("exit", (code) =>
			reject(new Error(`vite preview exited (${code}):\n${out}`)),
		);
		setTimeout(
			() => reject(new Error(`vite preview did not start:\n${out}`)),
			15_000,
		);
	});

const step = (name) => console.log(`  ✓ ${name}`);

const run = async () => {
	const chunk = mainChunk();
	console.log(`main chunk ${chunk.src}: ${chunk.kb.toFixed(1)} KB gzip`);
	if (chunk.kb >= 250) fail("main chunk is over 250 KB gzip");
	const routeChunks = readdirSync(join(appDir, "dist/assets")).filter((f) =>
		/^(Home|StockPage|EventPage)-/.test(f),
	);
	if (routeChunks.length < 3)
		fail("expected separate route chunks for Home, StockPage and EventPage");

	const server = await startPreview();
	const browser = await chromium.launch();
	const errors = [];
	try {
		const context = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			locale: "en-US",
		});
		const page = await context.newPage();
		page.on("console", (m) => {
			if (m.type() === "error") errors.push(`console: ${m.text()}`);
		});
		page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
		page.on("response", (r) => {
			if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`);
		});

		await page.goto(`${base}/`);
		await page.getByRole("heading", { name: "NVDA" }).first().waitFor();
		for (const row of [
			"Biggest surprises",
			"Biggest misses",
			"Good news, price down",
			"Most wrong calls",
		]) {
			await page.getByRole("heading", { name: row }).waitFor();
		}
		await page.waitForTimeout(300);
		await page.screenshot({ path: join(screens, "home.png") });
		await page.screenshot({
			path: join(screens, "home-full.png"),
			fullPage: true,
		});
		step("home: hero + 4 spotlight rows");

		await page.keyboard.press("Control+k");
		await page.getByRole("combobox").fill("asml");
		await page.getByRole("option", { name: /ASML/ }).first().waitFor();
		await page.keyboard.press("Escape");
		step("Ctrl K search");

		await page.goto(`${base}/stocks/NVDA`);
		const marker = page.locator(
			'button[title="US tightens AI-chip export rules to China"]',
		);
		await marker.waitFor();
		await page.waitForTimeout(300);
		await page.screenshot({ path: join(screens, "stock.png") });
		await marker.click();
		await page.waitForURL(/event=ev_2023_1017_export_curbs/);
		const panel = page.getByTestId("selected-event");
		await panel
			.getByRole("heading", {
				name: "US tightens AI-chip export rules to China",
			})
			.waitFor();
		await panel.getByText("What was expected").waitFor();
		await panel.getByText("What happened").waitFor();
		await page.waitForTimeout(600);
		await page.screenshot({ path: join(screens, "stock-selected.png") });
		await page.screenshot({
			path: join(screens, "stock-full.png"),
			fullPage: true,
		});
		step(
			"stock page: clicked a chart marker, expected vs happened panel shown",
		);

		await panel.getByRole("link", { name: "Open event page" }).click();
		await page.waitForURL(/\/events\/ev_2023_1017_export_curbs$/);
		await page.getByTestId("sources").waitFor();
		const kinds = await page
			.locator("[data-source-kind]")
			.evaluateAll((els) => els.map((e) => e.getAttribute("data-source-kind")));
		if (!kinds.includes("sec_filing") || !kinds.includes("gdelt"))
			fail(`source kinds missing: ${kinds}`);
		await page.getByText("Read: snippet only").first().waitFor();
		const reactionRows = await page
			.getByTestId("reactions")
			.locator("tbody tr")
			.count();
		if (reactionRows !== 2)
			fail(`expected a reaction row for NVDA and ASML, got ${reactionRows}`);
		await page.waitForTimeout(300);
		await page.screenshot({ path: join(screens, "event.png") });
		await page.screenshot({
			path: join(screens, "event-full.png"),
			fullPage: true,
		});
		step("event page: sources with kind + bodySource, reaction per ticker");

		await page.getByRole("button", { name: "fr", exact: true }).click();
		await page.getByText("Ce qui était attendu").waitFor();
		if ((await page.evaluate(() => document.documentElement.lang)) !== "fr")
			fail("html lang is not fr");
		await page.reload();
		await page.getByText("Ce qui était attendu").waitFor();
		step("FR toggle, kept after reload (localStorage)");

		const help = page
			.locator('button[aria-label^="Qu’est-ce que c’est ?"]')
			.first();
		await help.hover();
		const tip = page.getByRole("tooltip").first();
		await tip.waitFor();
		const text = (await tip.textContent())?.trim();
		if (!text) fail("tooltip is empty");
		await page.screenshot({ path: join(screens, "tooltip.png") });
		step(`"?" tooltip: ${text.slice(0, 60)}…`);

		await page.getByRole("button", { name: "en", exact: true }).click();
		for (const path of [
			"/explore",
			"/events",
			"/moves",
			"/stocks",
			"/groups",
			"/groups/semis",
			"/glossary#car",
			"/calendar",
			"/updates",
			"/watchlist",
			"/stocks/AAPL",
			"/stocks/ASML",
		]) {
			await page.goto(`${base}${path}`);
			await page.locator("main h1").first().waitFor();
			await page.waitForTimeout(150);
		}
		step("every other route renders");

		if (errors.length) fail(`console/network errors:\n${errors.join("\n")}`);
		console.log("smoke: OK");
	} finally {
		await browser.close();
		server.kill();
	}
};

run().catch((e) => {
	console.error(`smoke: FAILED\n${e.stack ?? e}`);
	process.exit(1);
});
