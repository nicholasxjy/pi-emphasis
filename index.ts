// pi-emphasis: display-only emphasis for assistant replies in Pi's terminal.
//
//   **anchor term**   bold keeps its weight and takes a theme color (link blue by default)
//   ✓ / ✗             take the success and error colors
//   [[Blocked]]       becomes a rounded status pill colored by its word, with that word's icon
//
// Stored messages, copied text, and HTML exports keep the original Markdown.
// In the terminal interface it also adds a reply_style section to the system prompt, telling the
// model how to write these (PI_EMPHASIS_GUIDANCE=0 turns that off).
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Colorize = (text: string) => string;
export type PillTone = "success" | "error" | "warning" | "danger" | "mode" | "owner" | "neutral";
export type PillStyle = "pill" | "chip" | "text";

export interface Palette {
	/** Wraps bold text in a color. */
	bold: Colorize;
	passed?: Colorize;
	failed?: Colorize;
	/** Opening escapes for each pill tone: label colors and the cap color. */
	pills?: Record<PillTone, { label: string; cap: string }>;
	/** Colors for arrows and tree connectors. */
	arrow?: Colorize;
	tree?: Colorize;
	/** Rounded Nerd Font end caps; false draws square chips with a space on each side. */
	roundCaps?: boolean;
	/** How status labels are drawn: rounded pill, square chip, or bold colored text + icon. */
	pillStyle?: PillStyle;
}

/** Minimal slice of Pi's Theme used to build a palette. */
export interface ThemeLike {
	fg(color: never, text: string): string;
	getFgAnsi(color: never): string;
	getBgAnsi(color: never): string;
}

/** Each tone's words. `core` are the words agents are told to write; `also` are accepted and colored the same. */
export const VOCABULARY: Record<Exclude<PillTone, "neutral">, { core: string[]; also: string[] }> = {
	error: {
		core: ["Failed", "Blocked", "Broken", "Unsafe"],
		also: ["fail", "failing", "error", "rejected", "down", "timeout", "timed out", "失败", "报错", "错误", "阻塞", "超时"],
	},
	warning: {
		core: ["Needs you", "Decision", "Unverified", "Partial", "Skipped", "In progress", "Pending", "At risk"],
		also: [
			"needs review", "waiting", "todo", "stale", "draft", "warning", "caution", "untested", "unchecked",
			"running", "working", "queued", "cancelled", "canceled", "aborted", "deprecated", "outdated",
			"planned", "not started", "tbd", "wip", "n/a", "pending review", "awaiting review",
			"进行中", "待定", "等待", "未验证", "待确认", "需确认", "跳过", "已跳过", "部分完成",
			"未开始", "待开始", "待审阅", "待审查", "待复核",
		],
	},
	success: {
		core: ["Done", "Passed", "Observed", "Fixed", "Live", "Recommended", "Keep"],
		also: [
			"pass", "ready", "merged", "safe", "verified", "shipped", "ok", "approved", "complete", "completed",
			"finished", "healthy", "success", "succeeded", "resolved", "solved",
			"完成", "已完成", "成功", "通过", "已通过", "已修复",
		],
	},
	danger: { core: ["Costs money", "Destructive", "Irreversible"], also: [] },
	mode: {
		core: ["Brainstorm", "Investigate", "Plan", "Preview", "Implement", "Review", "Qualify", "Result"],
		also: [
			"planning", "design", "roadmap", "proposal", "spec", "architecture", "rfc",
			"action plan", "implementation plan", "implement plan",
			"research", "diagnose", "debug", "audit",
			"outcome", "summary", "final",
			"计划", "规划", "方案", "设计", "设计方案", "实施计划", "执行计划", "实现计划", "排查", "审查",
			"结果", "结论", "总结",
		],
	},
	owner: { core: ["Owned", "Shared", "Foreign"], also: [] },
};
/** Words that are soft blue like any unknown label, but have an icon and a place in the guidance. */
export const CONTEXT_WORDS = ["Inferred", "New", "Changed", "Optional"];

const TONE_WORDS = Object.fromEntries(
	Object.entries(VOCABULARY).map(([tone, words]) => [tone, [...words.core, ...words.also].map((w) => w.toLowerCase())]),
) as Record<Exclude<PillTone, "neutral">, string[]>;

// Font Awesome glyphs from the Nerd Font set: one cell wide in every terminal.
const CHECK = "\uf00c";
const CROSS = "\uf00d";
const CLOCK = "\uf017";
/** The icon each known pill word carries. Words without an entry stay text-only. */
const PILL_ICONS: Record<string, string> = {
	done: CHECK, passed: CHECK, ready: CHECK, verified: CHECK,
	observed: "\uf06e", recommended: "\uf005", fixed: "\uf0ad", live: "\uf135", shipped: "\uf135", approved: "\uf164",
	keep: "\uf08d", merged: "\uf126", healthy: "\uf004", safe: "\uf132",
	failed: CROSS, rejected: CROSS, blocked: "\uf05e", broken: "\uf127", unsafe: "\uf057", down: "\uf063", "timed out": CLOCK,
	"needs you": "\uf007", decision: "\uf126", unverified: "\uf128", "at risk": "\uf071", warning: "\uf071",
	"in progress": "\uf110", pending: CLOCK, partial: "\uf042", skipped: "\uf04e",
	"needs review": "\uf0e5", todo: "\uf096", stale: "\uf1da", draft: "\uf044",
	inferred: "\uf12e", new: "\uf067", changed: "\uf040", optional: "\uf10c",
	"costs money": "\uf155", destructive: "\uf1f8", irreversible: "\uf023",
	brainstorm: "\uf0eb", investigate: "\uf002", plan: "\uf0ae", preview: "\uf108", implement: "\uf0ad", review: "\uf086", qualify: "\uf0c3", result: "\uf11e",
	owned: "\uf015", shared: "\uf0c0", foreign: "\uf0ac",
};

/** Words that display as one canonical word, so the same state always reads the same. */
const SYNONYMS: Record<string, string> = {
	complete: "Done", completed: "Done", ok: "Done", finished: "Done", success: "Done", succeeded: "Done",
	"完成": "Done", "已完成": "Done", "成功": "Done",
	pass: "Passed", "通过": "Passed", "已通过": "Passed",
	resolved: "Fixed", solved: "Fixed", "已修复": "Fixed",
	fail: "Failed", failing: "Failed", error: "Failed", "失败": "Failed", "报错": "Failed", "错误": "Failed",
	"阻塞": "Blocked", timeout: "Timed out", "超时": "Timed out",
	waiting: "Pending", queued: "Pending", planned: "Pending", "not started": "Pending", tbd: "Pending",
	"待定": "Pending", "等待": "Pending", "未开始": "Pending", "待开始": "Pending",
	running: "In progress", working: "In progress", wip: "In progress", "进行中": "In progress",
	untested: "Unverified", unchecked: "Unverified", "未验证": "Unverified",
	"待确认": "Needs you", "需确认": "Needs you", "部分完成": "Partial",
	"pending review": "Needs review", "awaiting review": "Needs review", "待审阅": "Needs review", "待审查": "Needs review", "待复核": "Needs review",
	cancelled: "Skipped", canceled: "Skipped", aborted: "Skipped", "n/a": "Skipped", "跳过": "Skipped", "已跳过": "Skipped",
	deprecated: "Stale", outdated: "Stale", caution: "Warning",
	planning: "Plan", design: "Plan", roadmap: "Plan", proposal: "Plan", spec: "Plan", architecture: "Plan", rfc: "Plan",
	"action plan": "Plan", "implementation plan": "Plan", "implement plan": "Plan",
	"计划": "Plan", "规划": "Plan", "方案": "Plan", "设计": "Plan", "设计方案": "Plan", "实施计划": "Plan", "执行计划": "Plan", "实现计划": "Plan",
	research: "Investigate", diagnose: "Investigate", debug: "Investigate", audit: "Investigate", "排查": "Investigate",
	"审查": "Review",
	outcome: "Result", summary: "Result", final: "Result", "结果": "Result", "结论": "Result", "总结": "Result",
};

const CORE_LABELS = [
	"Finding", "Result", "Status", "Evidence", "Cause", "Effect", "Fix", "Risk", "Limits", "Cost",
	"Decision", "Options", "Plan", "Next", "Why", "How", "Rule", "Example", "Checked", "Verdict",
	"Rollback", "Undo", "Review", "Scoreboard", "Terminal", "Folder", "File", "Branch", "Ideas",
	"Pills", "Colors", "Icons",
];

/** The icon a heading or a line's leading bold label takes from its word. */
const LABEL_ICONS: Record<string, string> = {
	finding: "\uf002", findings: "\uf002", "发现": "\uf002", "排查": "\uf002",
	terminal: "\uf120", "终端": "\uf120", folder: "\uf07b", "目录": "\uf07b",
	file: "\uf15b", files: "\uf15b", "文件": "\uf15b", branch: "\uf126", branches: "\uf126", "分支": "\uf126",
	review: "\uf086", "审查": "\uf086", ideas: "\uf0eb", idea: "\uf0eb", "思路": "\uf0eb", "想法": "\uf0eb",
	cause: "\uf0e7", causes: "\uf0e7", "原因": "\uf0e7", "根因": "\uf0e7",
	fix: "\uf0ad", fixes: "\uf0ad", "修复": "\uf0ad", "修复方案": "\uf0ad",
	risk: "\uf071", risks: "\uf071", "风险": "\uf071", limits: "\uf071", limit: "\uf071", "限制": "\uf071", "局限": "\uf071",
	next: "\uf061", "下一步": "\uf061", "后续": "\uf061",
	rollback: "\uf0e2", "回滚": "\uf0e2", undo: "\uf0e2", "撤销": "\uf0e2",
	options: "\uf0ca", option: "\uf0ca", "选项": "\uf0ca",
	result: "\uf11e", results: "\uf11e", summary: "\uf11e", "结果": "\uf11e", "结论": "\uf11e", "总结": "\uf11e",
	why: "\uf059", "为什么": "\uf059", "原理": "\uf059", how: "\uf013", "做法": "\uf013",
	cost: "\uf155", "成本": "\uf155", "费用": "\uf155", rule: "\uf0e3", rules: "\uf0e3", "规则": "\uf0e3",
	example: "\uf121", examples: "\uf121", "示例": "\uf121", checked: "\uf00c", "已检查": "\uf00c", "验证": "\uf00c",
	pills: "\uf02b", colors: "\uf1fc", icons: "\uf005", scoreboard: "\uf080",
	verdict: "\uf0e3", "判定": "\uf0e3", effect: "\uf140", "影响": "\uf140", evidence: "\uf06e", "证据": "\uf06e",
	plan: "\uf0ae", plans: "\uf0ae", steps: "\uf0ae", "步骤": "\uf0ae", "计划": "\uf0ae", "规划": "\uf0ae", "方案": "\uf0ae",
	status: "\uf012", "状态": "\uf012", decision: "\uf126", decisions: "\uf126", "决策": "\uf126",
};

// A label may open with its own Private Use Area glyph, which wins over the table's icon.
const OWN_ICON = /^\s*([\ue000-\uf8ff]|[\u{f0000}-\u{ffffd}])\s*/u;

const CANONICAL: Record<string, string> = {
	...Object.fromEntries(
		[...Object.values(VOCABULARY).flatMap((v) => [...v.core, ...v.also]), ...CONTEXT_WORDS].map((w) => [
			w.toLowerCase(),
			w[0].toUpperCase() + w.slice(1),
		]),
	),
	...SYNONYMS,
};

const KNOWN = [...new Set([...Object.values(TONE_WORDS).flat(), ...Object.keys(PILL_ICONS), ...Object.keys(SYNONYMS)])].sort((a, b) => b.length - a.length);

/** A pill label read as its word: a known word may be followed by detail ("Passed 12/12", "Failed: 3 tests"). */
function splitLabel(label: string): { icon: string | undefined; word: string; key: string } {
	const own = label.match(OWN_ICON);
	const text = (own ? label.slice(own[0].length) : label).replace(/`/g, "").replace(/\s+/g, " ").trim();
	const lower = text.toLowerCase();
	const known = KNOWN.find((k) => {
		if (lower === k) return true;
		if (!lower.startsWith(k)) return false;
		const next = lower[k.length];
		return /\p{Script=Han}$/u.test(k) ? !/\p{L}/u.test(next) : !/[\p{L}\p{N}]/u.test(next);
	});
	const canonical = known ? CANONICAL[known] : undefined;
	const key = (canonical ?? known ?? lower).toLowerCase();
	const rest = known ? text.slice(known.length) : "";
	const sep = canonical && /[A-Za-z0-9]$/.test(canonical) && /^[A-Za-z0-9]/.test(rest) ? " " : "";
	const word = canonical && known ? canonical + sep + rest : text;
	return { icon: own?.[1] ?? PILL_ICONS[key], word, key };
}

export function toneOf(label: string): PillTone {
	const { key } = splitLabel(label);
	for (const tone of ["danger", "error", "warning", "success", "mode", "owner"] as const) {
		if (TONE_WORDS[tone].includes(key)) return tone;
	}
	return "neutral";
}

type RGB = readonly [number, number, number];

const DARK_PILLS: Record<PillTone, { bg: RGB; fg: RGB }> = {
	success: { bg: [24, 62, 42], fg: [134, 239, 172] },
	error: { bg: [86, 30, 40], fg: [254, 180, 190] },
	warning: { bg: [74, 50, 16], fg: [253, 224, 96] },
	neutral: { bg: [40, 54, 74], fg: [216, 226, 240] },
	danger: { bg: [162, 28, 175], fg: [255, 255, 255] },
	mode: { bg: [12, 108, 134], fg: [255, 255, 255] },
	owner: { bg: [29, 78, 216], fg: [255, 255, 255] },
};

const LIGHT_PILLS: Record<PillTone, { bg: RGB; fg: RGB }> = {
	success: { bg: [198, 240, 212], fg: [17, 74, 40] },
	error: { bg: [254, 216, 216], fg: [145, 24, 24] },
	warning: { bg: [253, 230, 166], fg: [113, 48, 12] },
	neutral: { bg: [218, 227, 238], fg: [30, 41, 59] },
	danger: { bg: [162, 28, 175], fg: [255, 255, 255] },
	mode: { bg: [12, 108, 134], fg: [255, 255, 255] },
	owner: { bg: [29, 78, 216], fg: [255, 255, 255] },
};

const DARK_CANVAS: RGB = [21, 23, 28];
const LIGHT_CANVAS: RGB = [255, 255, 255];

const DARK_TEXT_PILLS: Record<PillTone, RGB> = {
	success: [74, 222, 128],
	error: [248, 113, 113],
	warning: [251, 191, 36],
	neutral: [148, 163, 184],
	danger: [232, 121, 249],
	mode: [34, 211, 238],
	owner: [148, 144, 252],
};

const LIGHT_TEXT_PILLS: Record<PillTone, RGB> = {
	success: [21, 115, 56],
	error: [185, 28, 28],
	warning: [146, 79, 8],
	neutral: [71, 85, 105],
	danger: [162, 28, 175],
	mode: [14, 116, 144],
	owner: [67, 56, 202],
};

function parseAnsiRgb(ansi: string): RGB | undefined {
	const truecolor = ansi.match(/\x1b\[(?:38|48);2;(\d+);(\d+);(\d+)m/);
	if (truecolor) return [Number(truecolor[1]), Number(truecolor[2]), Number(truecolor[3])];
	const idxMatch = ansi.match(/\x1b\[(?:38|48);5;(\d+)m/);
	if (!idxMatch) return undefined;
	const n = Number(idxMatch[1]);
	if (n < 16 || n > 255) return undefined;
	if (n >= 232) {
		const g = 8 + (n - 232) * 10;
		return [g, g, g];
	}
	const c = n - 16;
	const steps = [0, 95, 135, 175, 215, 255];
	return [steps[Math.floor(c / 36)], steps[Math.floor((c % 36) / 6)], steps[c % 6]];
}

function relativeLuminance([r, g, b]: RGB): number {
	const [lr, lg, lb] = [r, g, b].map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrastRatio(a: RGB, b: RGB): number {
	const la = relativeLuminance(a);
	const lb = relativeLuminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function rgbPill(bg: RGB, fg: RGB): { label: string; cap: string } {
	return {
		label: `\x1b[48;2;${bg[0]};${bg[1]};${bg[2]}m\x1b[38;2;${fg[0]};${fg[1]};${fg[2]}m`,
		cap: `\x1b[38;2;${bg[0]};${bg[1]};${bg[2]}m`,
	};
}

function rgbText(fg: RGB): { label: string; cap: string } {
	return { label: `\x1b[38;2;${fg[0]};${fg[1]};${fg[2]}m`, cap: "" };
}

function resolvePillStyle(): PillStyle {
	const raw = process.env.PI_EMPHASIS_STYLE?.trim().toLowerCase();
	if (raw === "pill" || raw === "chip" || raw === "text") return raw;
	return process.env.PI_EMPHASIS_ROUND_CAPS === "0" ? "chip" : "pill";
}

function detectLightMode(theme: ThemeLike): boolean {
	const forced = process.env.PI_EMPHASIS_THEME?.toLowerCase();
	if (forced === "light") return true;
	if (forced === "dark") return false;
	const textRgb = parseAnsiRgb(theme.getFgAnsi("text" as never));
	if (textRgb) {
		const lum = relativeLuminance(textRgb);
		if (lum < 0.35) return true;
		if (lum > 0.45) return false;
	}
	const bgLums = (["selectedBg", "toolSuccessBg", "toolErrorBg"] as const)
		.map((k) => parseAnsiRgb(theme.getBgAnsi(k as never)))
		.filter((rgb): rgb is RGB => rgb !== undefined)
		.map(relativeLuminance);
	if (bgLums.length > 0) {
		return bgLums.reduce((a, b) => a + b, 0) / bgLums.length > 0.45;
	}
	return false;
}

/** A background escape turned into the same color as a foreground, for pill caps. */
function bgToFg(bg: string): string {
	return bg.replace(/\x1b\[48;/g, "\x1b[38;").replace(/\x1b\[(4|10)([0-7])m/g, (_, p: string, n: string) => `\x1b[${p === "4" ? "3" : "9"}${n}m`);
}

const solid = (fgCode: number) => ({ label: `\x1b[${fgCode + 10}m\x1b[97m`, cap: `\x1b[${fgCode}m` });
const ansiText = (fgCode: number) => ({ label: `\x1b[${fgCode}m`, cap: "" });

export function createPalette(theme: ThemeLike, boldColor = "mdLink"): Palette {
	const fg = (name: string) => (text: string) => theme.fg(name as never, text);
	const isLight = detectLightMode(theme);
	const pillStyle = resolvePillStyle();
	const presets = isLight ? LIGHT_PILLS : DARK_PILLS;
	const textPresets = isLight ? LIGHT_TEXT_PILLS : DARK_TEXT_PILLS;
	const canvasRgb = isLight ? LIGHT_CANVAS : DARK_CANVAS;
	const useTruecolor =
		/truecolor|24bit/i.test(process.env.COLORTERM ?? "") ||
		[
			theme.getFgAnsi("text" as never),
			theme.getBgAnsi("toolSuccessBg" as never),
			theme.getBgAnsi("toolErrorBg" as never),
			theme.getBgAnsi("searchMatchBg" as never),
			theme.getBgAnsi("selectedBg" as never),
		].some((s) => /;2;/.test(s));

	const tone = (pillTone: "success" | "error" | "warning" | "neutral", labelFg: string, bg: string) => {
		const bgAnsi = theme.getBgAnsi(bg as never);
		const fgAnsi = theme.getFgAnsi(labelFg as never);
		// A theme without its own panel colors (Pi's system theme when the terminal reports none)
		// uses curated dark/light Truecolor pills when supported, or reverse video on 16-color terminals.
		if (!bgAnsi || /^\x1b\[49m$/.test(bgAnsi)) {
			if (useTruecolor) return rgbPill(presets[pillTone].bg, presets[pillTone].fg);
			if (labelFg === "text") return { label: "\x1b[90m\x1b[7m", cap: "\x1b[90m" };
			return { label: `${fgAnsi}\x1b[7m`, cap: fgAnsi };
		}
		const bgRgb = parseAnsiRgb(bgAnsi);
		if (bgRgb) {
			const bgLum = relativeLuminance(bgRgb);
			const harmonious = isLight ? bgLum >= 0.65 && bgLum <= 0.92 : bgLum >= 0.015 && bgLum <= 0.22;
			if (!harmonious) {
				if (useTruecolor) return rgbPill(presets[pillTone].bg, presets[pillTone].fg);
				return { label: bgAnsi + fgAnsi, cap: bgToFg(bgAnsi) };
			}
			const fgRgb = parseAnsiRgb(fgAnsi);
			if (fgRgb && contrastRatio(fgRgb, bgRgb) >= 4.5) {
				return { label: bgAnsi + fgAnsi, cap: bgToFg(bgAnsi) };
			}
			if (fgRgb || useTruecolor) {
				const presetFg = presets[pillTone].fg;
				const bestFg =
					contrastRatio(presetFg, bgRgb) >= 4.5
						? presetFg
						: contrastRatio([255, 255, 255], bgRgb) >= contrastRatio([18, 22, 28], bgRgb)
							? ([255, 255, 255] as const)
							: ([18, 22, 28] as const);
				return {
					label: `${bgAnsi}\x1b[38;2;${bestFg[0]};${bestFg[1]};${bestFg[2]}m`,
					cap: bgToFg(bgAnsi),
				};
			}
		}
		return { label: bgAnsi + fgAnsi, cap: bgToFg(bgAnsi) };
	};

	const textTone = (pillTone: "success" | "error" | "warning" | "neutral", labelFg: string, fallbackAnsi: number) => {
		// Neutral status labels stay distinct from ordinary body text.
		if (pillTone === "neutral") {
			return useTruecolor ? rgbText(textPresets.neutral) : ansiText(fallbackAnsi);
		}
		const fgAnsi = theme.getFgAnsi(labelFg as never);
		if (fgAnsi && !/^\x1b\[39m$/.test(fgAnsi)) {
			const fgRgb = parseAnsiRgb(fgAnsi);
			if (fgRgb) {
				if (contrastRatio(fgRgb, canvasRgb) >= 4.5) {
					return { label: fgAnsi, cap: "" };
				}
				return useTruecolor ? rgbText(textPresets[pillTone]) : ansiText(fallbackAnsi);
			}
			return { label: fgAnsi, cap: "" };
		}
		return useTruecolor ? rgbText(textPresets[pillTone]) : ansiText(fallbackAnsi);
	};

	const pills: Record<PillTone, { label: string; cap: string }> =
		pillStyle === "text"
			? {
					success: textTone("success", "success", 32),
					error: textTone("error", "error", 31),
					warning: textTone("warning", "warning", 33),
					neutral: textTone("neutral", "text", 90),
					danger: useTruecolor ? rgbText(textPresets.danger) : ansiText(35),
					mode: useTruecolor ? rgbText(textPresets.mode) : ansiText(36),
					owner: useTruecolor ? rgbText(textPresets.owner) : ansiText(34),
				}
			: {
					success: tone("success", "success", "toolSuccessBg"),
					error: tone("error", "error", "toolErrorBg"),
					warning: tone("warning", "warning", "searchMatchBg"),
					neutral: tone("neutral", "text", "selectedBg"),
					// Solid chips in curated Truecolor magenta/cyan/blue, falling back to ANSI 16-color on legacy terminals.
					danger: useTruecolor ? rgbPill(presets.danger.bg, presets.danger.fg) : solid(35),
					mode: useTruecolor ? rgbPill(presets.mode.bg, presets.mode.fg) : solid(36),
					owner: useTruecolor ? rgbPill(presets.owner.bg, presets.owner.fg) : solid(34),
				};

	return {
		bold: fg(boldColor),
		passed: fg("success"),
		failed: fg("error"),
		pills,
		arrow: fg("accent"),
		tree: fg("dim"),
		roundCaps: pillStyle === "pill",
		pillStyle,
	};
}

const LABEL_PILL_EQUIV: Record<string, string> = {
	results: "result", plans: "plan", decisions: "decision",
	fix: "fixed", fixes: "fixed", "修复": "fixed", "修复方案": "fixed",
	risk: "at risk", risks: "at risk", "风险": "at risk",
	cost: "costs money", "成本": "costs money", "费用": "costs money",
	"决策": "decision",
};

function isRedundantLabel(rawLabel: string, pillContent: string): boolean {
	const cleaned = rawLabel.replace(OWN_ICON, "").replace(/[:：\s]+$/, "").replace(/\s+/g, " ").trim().toLowerCase();
	if (!cleaned) return false;
	const pillKey = splitLabel(pillContent).key;
	const mapped = LABEL_PILL_EQUIV[cleaned];
	if (mapped) return mapped === pillKey;
	if (!KNOWN.includes(cleaned)) return false;
	return splitLabel(cleaned).key === pillKey;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
// Tokenize inline code and [[pill]] spans of 1-48 characters before scanning prose marks.
const TOKENS = /(\[\[[^\[\]\n]{1,48}\]\]|`+[^`]*?`+)/g;
const PROSE_MARKS = /(\\*)(\*\*|__)|[✓✔]|[✗✘]|→|[├└]──|│/g;
const HEADING_BEFORE_PILL = /^(?:\*\*([^*`\n]{1,32})\*\*|([^\[\]`\n]{1,32}?))[:：]?\s*(\[\[[^\[\]\n]{1,48}\]\])(.*)$/;

/** Apply colors to assistant Markdown, leaving code blocks, inline code and heading base colors alone. */
export function decorate(markdown: string, palette: Palette): string {
	const [open, close] = palette.bold("\u0000").split("\u0000") as [string, string];
	const out: string[] = [];
	let fence: string | undefined;
	for (const line of markdown.split("\n")) {
		const fenceMatch = line.match(FENCE);
		if (fence) {
			if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = undefined;
			out.push(line);
		} else if (fenceMatch) {
			fence = fenceMatch[1];
			out.push(line);
		} else if (/^ {0,3}#{1,6}\s/.test(line)) {
			out.push(
				line.replace(/^( {0,3}#{1,6}\s+)(.+)$/, (_, hashes: string, rawTitle: string) => {
					const title = palette.pills
						? rawTitle.replace(HEADING_BEFORE_PILL, (m, boldLbl: string | undefined, plainLbl: string | undefined, firstPill: string, rest: string) =>
								isRedundantLabel(boldLbl ?? plainLbl ?? "", firstPill.slice(2, -2)) ? `${firstPill}${rest}` : m,
							)
						: rawTitle;
					return hashes + decorateHeading(withLabelIcon(title), palette);
				}),
			); // Pi already colors headings.
		} else {
			out.push(decorateLine(line, palette, open, close));
		}
	}
	return out.join("\n");
}

const CORE_ACTIONS = ["Check", "Do", "Next", "Unblock", "Left", "Run", "Guard", "Undo", "See"];

/** Lead-in words that name the action a pill calls for. With a colon they take an icon anywhere in a line. */
const ACTION_ICONS: Record<string, string> = {
	check: "\uf046", "检查": "\uf046", "核对": "\uf046",
	do: "\uf0a4", "执行": "\uf0a4", "操作": "\uf0a4",
	next: "\uf061", "下一步": "\uf061",
	unblock: "\uf09c", "解除阻塞": "\uf09c", "解锁": "\uf09c",
	left: "\uf141", "剩余": "\uf141",
	run: "\uf04b", "运行": "\uf04b",
	guard: "\uf132", "防护": "\uf132", "兜底": "\uf132",
	undo: "\uf0e2", "回滚": "\uf0e2", "撤销": "\uf0e2",
	see: "\uf08e", "查看": "\uf08e", "参见": "\uf08e",
};
const ACTION_KEYS = Object.keys(ACTION_ICONS).sort((a, b) => b.length - a.length);
const ACTION_LABEL = new RegExp(`(\\*\\*)(${ACTION_KEYS.join("|")})((?:[:：]\\*\\*|\\*\\*[:：]))`, "gi");

/** Prefix a known label with its icon, unless it already opens with a glyph. */
function withLabelIcon(label: string, hasTrailingColon = false): string {
	if (OWN_ICON.test(label) || process.env.PI_EMPHASIS_PILL_ICONS === "0") return label;
	const bare = label.replace(/^\*\*(.+?)\*\*(\s|$)/, "$1$2");
	const word = bare.replace(/[:：\s]+$/, "").trim().toLowerCase();
	const lead = word.match(/^([a-z]+|[\p{Script=Han}]+)(?=[\s:：\-—/(\d]|$)/u)?.[1];
	const hasColon = hasTrailingColon || /[:：]\s*$/.test(bare);
	const icon = LABEL_ICONS[word] ?? (lead ? LABEL_ICONS[lead] : undefined) ?? (hasColon ? ACTION_ICONS[word] : undefined);
	return icon ? `${icon} ${label}` : label;
}

// A line's leading bold label, after an optional blockquote, nested tree pipes, list/checkbox marker, or tree connector.
const LEAD_LABEL = /^(\s*(?:>\s*)*(?:[│\s])*(?:(?:[-*+]|\d+[.)])\s*(?:\[[ xX]\]\s*)?)?(?:[├└]──\s*)?\*\*)([^*`\n]{1,32})(\*\*)([:：]?)/;
const LEAD_BEFORE_PILL = /^(\s*(?:>\s*)*(?:[│\s])*(?:(?:[-*+]|\d+[.)])\s*(?:\[[ xX]\]\s*)?)?(?:[├└]──\s*)?)\*\*([^*`\n]{1,32})\*\*[:：]?\s*(\[\[[^\[\]\n]{1,48}\]\])/;

function pill(label: string, palette: Palette): string {
	const style = palette.pills![toneOf(label)];
	// No-break spaces keep a two-word pill on one line when Pi wraps the paragraph.
	const { icon, word } = splitLabel(label);
	const text = (icon && word && process.env.PI_EMPHASIS_PILL_ICONS !== "0" ? `${icon} ${word}` : word || label.trim()).replace(/ /g, "\u00a0");
	const mode = palette.pillStyle ?? (palette.roundCaps ? "pill" : "chip");
	if (mode === "text") {
		return `${style.label}\x1b[1m${text}\x1b[22m\x1b[39m`;
	}
	const [left, right] = mode === "pill" ? ["\ue0b6", "\ue0b4"] : ["", ""];
	const pad = mode === "pill" ? "" : "\u00a0";
	const capL = left ? `${style.cap}${left}\x1b[39m` : "";
	const capR = right ? `${style.cap}${right}\x1b[39m` : "";
	return `${capL}${style.label}\x1b[1m${pad}${text}${pad}\x1b[22;27m\x1b[39m\x1b[49m${capR}`;
}

function decorateHeading(title: string, palette: Palette): string {
	const tokens = title.split(TOKENS);
	let result = "";
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token) continue;
		if (i % 2 === 1) {
			if (token.startsWith("`")) {
				result += token;
			} else {
				const label = token.slice(2, -2);
				result += palette.pills && label.trim() ? pill(label, palette) : token;
			}
			continue;
		}
		let prose = token;
		if (palette.passed) prose = prose.replace(/[✓✔]/g, (m) => palette.passed!(m));
		if (palette.failed) prose = prose.replace(/[✗✘]/g, (m) => palette.failed!(m));
		if (palette.arrow) prose = prose.replace(/→/g, (m) => palette.arrow!(m));
		result += prose;
	}
	return result;
}

function decorateLine(line: string, palette: Palette, open: string, close: string): string {
	const deduped = palette.pills
		? line.replace(LEAD_BEFORE_PILL, (match, prefix: string, label: string, firstPill: string) =>
				isRedundantLabel(label, firstPill.slice(2, -2)) ? `${prefix}${firstPill}` : match,
			)
		: line;
	const labeled = deduped.replace(
		LEAD_LABEL,
		(_, before: string, label: string, after: string, colon: string) => before + withLabelIcon(label, Boolean(colon)) + after + colon,
	);
	const tokens = labeled.split(TOKENS);
	let result = "";
	let inBold: string | undefined;
	let reopened = false;
	const reopen = () => {
		if (!inBold) return "";
		reopened = true;
		return `\x1b[1m${open}`;
	};
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token) continue;
		if (i % 2 === 1) {
			if (token.startsWith("`")) {
				// Pi's code color ends with a foreground reset; restore the bold color after it.
				result += inBold ? `${token}${open}` : token;
			} else {
				const label = token.slice(2, -2);
				result += palette.pills && label.trim() ? pill(label, palette) + reopen() : token;
			}
			continue;
		}
		let prose = token;
		if (process.env.PI_EMPHASIS_PILL_ICONS !== "0") {
			prose = prose.replace(ACTION_LABEL, (_, before: string, word: string, after: string) => `${before}${ACTION_ICONS[word.toLowerCase()]} ${word}${after}`);
		}
		const prevTokenChar = i > 0 ? tokens[i - 1].at(-1) : undefined;
		const nextTokenChar = i + 1 < tokens.length ? tokens[i + 1][0] : undefined;
		result += prose.replace(PROSE_MARKS, (match, slashes: string | undefined, marker: string | undefined, offset: number) => {
			if (marker !== undefined) {
				if ((slashes ?? "").length % 2 === 1) return match; // escaped marker
				const prev = offset > 0 ? prose[offset - 1] : prevTokenChar;
				const next = offset + match.length < prose.length ? prose[offset + match.length] : nextTokenChar;
				if (!inBold) {
					if (!next || /\s/.test(next)) return match;
					if (marker === "__" && prev && /\w/.test(prev)) return match;
					inBold = marker;
					reopened = false;
					return `${slashes}${marker}${open}`;
				}
				if (inBold === marker) {
					if (!prev || /\s/.test(prev)) return match;
					if (marker === "__" && next && /\w/.test(next)) return match;
					inBold = undefined;
					reopened = false;
					return `${slashes}${close}${marker}`;
				}
				return match;
			}
			const restore = inBold ? open : "";
			if ((match === "✓" || match === "✔") && palette.passed) return palette.passed(match) + restore;
			if ((match === "✗" || match === "✘") && palette.failed) return palette.failed(match) + restore;
			if (match === "→" && palette.arrow) return palette.arrow(match) + restore;
			if ((match === "│" || match.endsWith("──")) && palette.tree) return palette.tree(match) + restore;
			return match;
		});
	}
	// An unclosed span (streaming or literal asterisks) ends its color at the line end.
	if (inBold) result += reopened ? `${close}\x1b[22m` : close;
	return result;
}

const pills = (words: string[]) => words.map((w) => `[[${w}]]`).join(", ");

/** The reply-style rules given to the model, with every word list read from the tables that draw them. */
export function replyGuidance(): string {
	const v = VOCABULARY;
	return `These rules shape replies written to the user in this terminal. It colors pills, adds icons, and cannot change text size.

- **Label every reply.** Start the first substantive line with a bold label, even for a one-line update, and give each subject in a multi-part reply a short heading or a bullet with a bold lead label—unless the line already opens with a work-kind or status pill, in which case do not repeat that same word as a bold label (never write \`**Result:** [[Result]]\`, \`**Plan:** [[Plan]]\`, \`**Review:** [[Review]]\`, or \`**Decision:** [[Decision]]\`). Write the label as a plain word; the terminal adds its icon. Never type icon glyphs. Labels with an icon: ${CORE_LABELS.join(", ")}. Prefer these; any other label shows without an icon.
- **Shape follows information.** Use \`├──\` and \`└──\` for what belongs to what, \`→\` for a sequence, \`✓\` or \`✗\` beside a checked item. Write tree rows as indented lines directly under their parent with no list dash, one line per row. A one-line answer can stay one line.
- **Bold the anchor terms.** Treat the projects, components, choices, options, and statuses under discussion as the nodes of a graph, and bold them where they carry the point: a first mention in a section, a bullet's lead label such as **Cause:**, and the recommendation or decision the user must make. One to three bold spans per paragraph or bullet; bolding every noun erases the signal. Italicize sparingly, for contrast and meaning-changing words such as *not*, *only*, or *unverified*.
- **Pills are required, not optional.** A pill is \`[[Word]]\` beside the subject it describes; the terminal colors it and adds its icon from the word. A pill names a state or an ask, never an adjective. Always write the pill word in exact English from the lists below, even when replying in another language, so the same state always reads the same:
  - **Red, something is wrong:** ${pills(v.error.core)}. Every failure and blocker carries one.
  - **Yellow, look here:** ${pills(v.warning.core)}. [[Needs you]] is an action only the user can take; [[Decision]] is a call only the user makes. Every ask and every unchecked claim carries one.
  - **Green, settled:** ${pills(v.success.core)}. Every completed task, delivered change, or settled result carries one (such as [[Done]], [[Fixed]], [[Passed]], or [[Live]]).
  - **Solid magenta, consequences:** ${pills(v.danger.core)}. Required beside any action that has one, before taking it.
  - **Cyan, kind of work:** open every substantive reply with the kind of work **this reply** performs (not the eventual goal): ${pills(v.mode.core)}:
    - [[Brainstorm]]: options and a recommendation.
    - [[Investigate]]: evidence, diagnosis, or root-cause analysis.
    - [[Plan]]: any plan, design, architecture, roadmap, or step-by-step proposal before editing project code — use [[Plan]], *never* [[Implement]], even if you wrote a plan file, are in plan mode, or the plan is for a future implementation.
    - [[Preview]]: a working preview, prototype, or dry run.
    - [[Implement]]: only for in-progress implementation updates or when reporting active code/config edits without a final task wrap-up.
    - [[Review]]: critiquing code, a PR, or a plan.
    - [[Qualify]]: running tests, benchmarks, or rigorous verification.
    - [[Result]]: the final outcome or completed delivery at the end of a task — when concluding a task and reporting the final result, always use [[Result]] paired with the outcome pill (such as [[Result]] [[Done]], [[Result]] [[Fixed]], [[Result]] [[Passed]], or [[Result]] [[Failed]]), *never* [[Implement]].
  - **Blue, ownership:** ${pills(v.owner.core)} beside any program, file, service, or configuration you changed or propose to change outside the task's own files: created by this task, also used by others, or belonging to someone else.
  - **Soft blue, context:** ${pills(CONTEXT_WORDS)}, and any other short label.
- **Pill placement.** Mark evidence claims with [[Observed]] (witnessed in the real system), [[Inferred]] (reasoned from other signals), or [[Unverified]] (not checked). A known word may carry short detail: [[Passed 12/12]], [[Failed: 3 tests]]. One pill per bullet or table cell, with three exceptions: an opening line pairing the work-kind pill with the overall outcome pill (such as \`[[Plan]] [[Decision]] ...\`, \`[[Result]] [[Done]] ...\`, or \`**Status:** [[Result]] [[Done]] ...\`), a sequence line joined by \`→\`, and a scoreboard, which is one line of counts such as [[Done 6]] [[Failed 1]] [[Needs you 1]] under the opening sentence of a long report. In a long reply, repeat every [[Needs you]] and [[Decision]] in a closing line. Never put pills in headings, and do not invent new status words.
- **Every attention pill carries its action.** Follow the pill with the one fact the user needs to act on it, introduced by a bold lead-in word ending in a colon. These lead-ins get an icon: ${CORE_ACTIONS.join(", ")}. Required for every red, yellow, and solid magenta pill and for [[Inferred]]; optional for green ones.
  - [[Unverified]] means you *could not* check. If you can run the check yourself, run it and report the result instead. Otherwise give the fastest check and who can run it: "the new color on your screen. **Check:** reload and look at the first pill."
  - [[Needs you]]: the exact action and what it unblocks. "**Do:** sign in to the staging dashboard; then I can read the deploy log."
  - [[Decision]]: the options, your pick, and what you will do meanwhile. "Backfill, or make the column optional? I'd backfill. **Next:** I'll prepare it as a dry run."
  - [[Failed]] or [[Broken]]: the cause and what you are doing about it. "Migration stopped on 41 empty rows. **Next:** preparing a backfill."
  - [[Blocked]]: what blocks it and the smallest thing that unblocks it. "No access to the billing repository. **Unblock:** read access for this session."
  - [[Partial]] or [[In progress]]: what remains. "3 of 5 pages converted. **Left:** pricing and checkout."
  - [[Skipped]]: why, and how to run it anyway. "Load test, which you waived. **Run:** \`bun run load\`."
  - [[At risk]] or [[Unsafe]]: what would make it fail and the guard against it. "Breaks if billing reads the old column. **Guard:** keep both columns for one release."
  - [[Costs money]]: the amount, before acting. "About $4 for 20 video generations."
  - [[Destructive]] or [[Irreversible]]: what is lost and how to get it back, or that nothing can. "Deletes 41 order rows. **Undo:** none; export them first."
  - [[Shared]] or [[Foreign]]: who else is affected. "Every session picks this up on its next reload."
  - [[Inferred]]: what it was inferred from. "From the last three deploy logs; I did not reproduce it."
  - [[Done]], [[Fixed]], or [[Live]]: where to see it. "**See:** the address, file, or command that shows it."
- **Headings and code.** Use \`##\` headings; \`###\` and deeper show their hash marks. Reserve inline code for literals the user may copy or search (paths, commands, exact identifiers); otherwise name subjects in plain words. Blockquotes render dim: asides only, never a caveat the user must see.
- **Copyable text stays clean.** Keep pills out of paths, commands, code, literal output, and machine-readable data. Omit pills and tree shapes when the user asks for plain text, ASCII, or an exact format.`;
}

/** Earlier name, kept for callers of the first release. */
export const colorBold = (markdown: string, palette: Palette | Colorize) =>
	decorate(markdown, typeof palette === "function" ? { bold: palette } : palette);

export default function emphasis(pi: ExtensionAPI) {
	let currentTheme: (() => ThemeLike) | undefined;
	let built: { theme: ThemeLike; palette: Palette } | undefined;
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		currentTheme = () => ctx.ui.theme as unknown as ThemeLike;
	});
	// The rules travel with the renderer: only a session that draws pills is told to write them.
	pi.on("before_agent_start", (event) => {
		const sections = (event.systemPromptOptions.sections ??= {});
		if (currentTheme && process.env.PI_EMPHASIS_GUIDANCE !== "0") sections.reply_style = replyGuidance();
		else delete sections.reply_style;
	});
	pi.registerMarkdownTransformer((markdown, context) => {
		if (!currentTheme || context.messageType !== "assistant") return markdown;
		// Rebuild when the theme changes, so /theme switches recolor new output.
		const theme = currentTheme();
		if (built?.theme !== theme) built = { theme, palette: createPalette(theme, process.env.PI_EMPHASIS_COLOR || "mdLink") };
		return decorate(markdown, built.palette);
	});
}
