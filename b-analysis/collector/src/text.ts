import { parseHTML } from "linkedom";

type DomNode = {
	nodeType: number;
	nodeValue: string | null;
	childNodes: ArrayLike<DomNode>;
};

const BLOCKED_TAGS = "script,style,noscript,template,head,ix\\:header";

const collectText = (node: DomNode, out: string[]): void => {
	if (node.nodeType === 3) {
		if (node.nodeValue) out.push(node.nodeValue);
		return;
	}
	for (let i = 0; i < node.childNodes.length; i++) {
		const child = node.childNodes[i];
		if (child) collectText(child, out);
	}
};

export const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();

export const htmlToText = (html: string): string => {
	const doc = /<html[\s>]/i.test(html)
		? html
		: `<!doctype html><html><body>${html}</body></html>`;
	const { document } = parseHTML(doc);
	for (const el of document.querySelectorAll(BLOCKED_TAGS)) el.remove();
	for (const el of document.querySelectorAll("[style]")) {
		if (/display\s*:\s*none/i.test(el.getAttribute("style") ?? "")) el.remove();
	}
	const out: string[] = [];
	collectText(document.body as unknown as DomNode, out);
	return collapse(out.join(" "));
};

export const words = (s: string): string[] =>
	s.split(/\s+/).filter((w) => w !== "");

export const wordCount = (s: string | undefined): number =>
	s ? words(s).length : 0;

export const capWords = (s: string, max: number): string => {
	const w = words(s);
	return w.length <= max ? w.join(" ") : w.slice(0, max).join(" ");
};

export const snippetOf = (s: string, max = 300): string => {
	const c = collapse(s);
	return c.length <= max ? c : `${c.slice(0, max).replace(/\s+\S*$/, "")}...`;
};

export const looksTruncated = (s: string): boolean =>
	/(\.\.\.|…|\[\+\d+ chars\])\s*$/.test(s.trim());
