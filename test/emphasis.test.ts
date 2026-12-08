import { describe, expect, test } from "bun:test";
import { CONTEXT_WORDS, VOCABULARY, colorBold, createPalette, decorate, replyGuidance, toneOf, type ThemeLike } from "../index.ts";

// A theme whose colors are readable tags, so tests can assert on what was colored.
const theme = {
	fg: (color: string, text: string) => `<${color}>${text}</>`,
	getFgAnsi: () => "\x1b[38;5;0m",
	getBgAnsi: () => "\x1b[48;5;0m",
} as unknown as ThemeLike;
const palette = createPalette(theme);
const plain = (text: string) => decorate(text, palette).replace(/\x1b\[[0-9;]*m/g, "").replace(/[\ue0b4\ue0b6]/g, "|").replace(/\u00a0/g, " ");

describe("pill tone", () => {
	test.each([
		["Failed", "error"], ["Blocked", "error"], ["Needs you", "warning"], ["Decision", "warning"],
		["Done", "success"], ["Observed", "success"], ["Costs money", "danger"], ["Irreversible", "danger"],
		["Implement", "mode"], ["Plan", "mode"], ["Review", "mode"], ["Result", "mode"], ["Needs review", "warning"],
		["Shared", "owner"], ["Inferred", "neutral"], ["Anything else", "neutral"],
	])("%s is %s", (word, tone) => expect(toneOf(word)).toBe(tone as never));

	test("case and spacing do not matter", () => expect(toneOf("  needs   YOU ")).toBe("warning"));
	test("a known word may carry detail", () => {
		expect(toneOf("Passed 12/12")).toBe("success");
		expect(toneOf("Failed: 3 tests")).toBe("error");
	});
	test("a longer word that starts like a known one is not that word", () => {
		expect(toneOf("Donezo")).toBe("neutral");
		expect(toneOf("Done3")).toBe("neutral");
		expect(toneOf("完成度")).toBe("neutral");
	});
});

describe("pills", () => {
	test("a known word gets its icon", () => expect(plain("[[Done]]")).toBe("|\uf00c Done|"));
	test("an unknown word has no icon and keeps text with 'm'", () => {
		expect(plain("[[Anything else]]")).toBe("|Anything else|");
		expect(plain("[[Custom]]")).toBe("|Custom|");
	});
	test("synonyms display as one word and keep their detail", () => {
		expect(plain("[[Completed]]")).toBe("|\uf00c Done|");
		expect(plain("[[Fail: 3 tests]]")).toBe("|\uf00d Failed: 3 tests|");
		expect(plain("[[Success]]")).toBe("|\uf00c Done|");
		expect(plain("[[Succeeded]]")).toBe("|\uf00c Done|");
		expect(plain("[[Resolved]]")).toBe("|\uf0ad Fixed|");
		expect(plain("[[Planning]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Design]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Proposal]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Spec]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Architecture]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[RFC]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Action plan]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Implementation plan]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Implement plan]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[Audit]]")).toBe("|\uf002 Investigate|");
		expect(plain("[[Diagnose]]")).toBe("|\uf002 Investigate|");
		expect(plain("[[Result]]")).toBe("|\uf11e Result|");
		expect(plain("[[Outcome]]")).toBe("|\uf11e Result|");
		expect(plain("[[Summary]]")).toBe("|\uf11e Result|");
		expect(plain("[[Final]]")).toBe("|\uf11e Result|");
		expect(plain("[[Needs review]]")).toBe("|\uf0e5 Needs review|");
		expect(plain("[[Pending review]]")).toBe("|\uf0e5 Needs review|");
		expect(plain("[[Awaiting review]]")).toBe("|\uf0e5 Needs review|");
		expect(plain("[[Planned]]")).toBe("|\uf017 Pending|");
		expect(plain("[[Not started]]")).toBe("|\uf017 Pending|");
		expect(plain("[[TBD]]")).toBe("|\uf017 Pending|");
		expect(plain("[[WIP]]")).toBe("|\uf110 In progress|");
		expect(plain("[[N/A]]")).toBe("|\uf04e Skipped|");
	});
	test("Chinese status synonyms normalize to canonical English pills and allow adjacent digits", () => {
		expect(plain("[[完成]]")).toBe("|\uf00c Done|");
		expect(plain("[[已完成]]")).toBe("|\uf00c Done|");
		expect(plain("[[已完成3/3]]")).toBe("|\uf00c Done 3/3|");
		expect(plain("[[成功]]")).toBe("|\uf00c Done|");
		expect(plain("[[已修复]]")).toBe("|\uf0ad Fixed|");
		expect(plain("[[失败]]")).toBe("|\uf00d Failed|");
		expect(plain("[[进行中]]")).toBe("|\uf110 In progress|");
		expect(plain("[[进行中50%]]")).toBe("|\uf110 In progress 50%|");
		expect(plain("[[未验证]]")).toBe("|\uf128 Unverified|");
		expect(plain("[[未开始]]")).toBe("|\uf017 Pending|");
		expect(plain("[[待审阅]]")).toBe("|\uf0e5 Needs review|");
		expect(plain("[[待审查]]")).toBe("|\uf0e5 Needs review|");
		expect(plain("[[计划]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[方案]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[设计]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[设计方案]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[实施计划]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[执行计划]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[实现计划]]")).toBe("|\uf0ae Plan|");
		expect(plain("[[审查]]")).toBe("|\uf086 Review|");
		expect(plain("[[结果]]")).toBe("|\uf11e Result|");
		expect(plain("[[结论]]")).toBe("|\uf11e Result|");
		expect(plain("[[总结]]")).toBe("|\uf11e Result|");
	});
	test("canonical casing normalizes lowercase and uppercase words", () => {
		expect(plain("[[done]]")).toBe("|\uf00c Done|");
		expect(plain("[[DONE]]")).toBe("|\uf00c Done|");
		expect(plain("[[done 3]]")).toBe("|\uf00c Done 3|");
		expect(plain("[[todo]]")).toBe("|\uf096 Todo|");
		expect(plain("[[needs you]]")).toBe("|\uf007 Needs you|");
	});
	test("delimiters and inline code inside pills are supported", () => {
		expect(plain("[[Done：3个文件]]")).toBe("|\uf00c Done：3个文件|");
		expect(plain("[[Done, 3 files]]")).toBe("|\uf00c Done, 3 files|");
		expect(plain("[[Completed, 3 files]]")).toBe("|\uf00c Done, 3 files|");
		expect(plain("[[Done!]]")).toBe("|\uf00c Done!|");
		expect(plain("[[Done(3/3)]]")).toBe("|\uf00c Done(3/3)|");
		expect(plain("[[Failed `bun test`]]")).toBe("|\uf00d Failed bun test|");
	});
	test("newly added status words get expected tone and icons", () => {
		expect(toneOf("Warning")).toBe("warning");
		expect(toneOf("Caution")).toBe("warning");
		expect(toneOf("Untested")).toBe("warning");
		expect(toneOf("Running")).toBe("warning");
		expect(toneOf("Queued")).toBe("warning");
		expect(toneOf("Cancelled")).toBe("warning");
		expect(toneOf("Timeout")).toBe("error");
		expect(toneOf("Outdated")).toBe("warning");
		expect(plain("[[Warning]]")).toBe("|\uf071 Warning|");
		expect(plain("[[Running]]")).toBe("|\uf110 In progress|");
		expect(plain("[[Timeout]]")).toBe("|\uf017 Timed out|");
	});
	test("conflicting icons are separated", () => {
		expect(plain("[[Safe]]")).not.toBe(plain("[[Unsafe]]").replace("Unsafe", "Safe"));
		expect(plain("[[Owned]]")).not.toBe(plain("[[Needs you]]").replace("Needs you", "Owned"));
		expect(plain("[[Foreign]]")).not.toBe(plain("[[Irreversible]]").replace("Irreversible", "Foreign"));
		expect(plain("[[Inferred]]")).not.toBe(plain("[[Brainstorm]]").replace("Brainstorm", "Inferred"));
		expect(plain("[[Preview]]")).not.toBe(plain("[[Observed]]").replace("Observed", "Preview"));
		expect(plain("[[Review]]")).not.toBe(plain("[[Observed]]").replace("Observed", "Review"));
		expect(plain("[[Plan]]")).not.toBe(plain("[[Todo]]").replace("Todo", "Plan"));
	});
	test("a label's own glyph wins over the table's", () => expect(plain("[[\uf0e7 Done]]")).toBe("|\uf0e7 Done|"));
	test("labels up to 48 characters render and over 48 are left alone", () => {
		const ok = `[[${"x".repeat(40)}]]`;
		expect(plain(ok)).toBe(`|${"x".repeat(40)}|`);
		const long = `[[${"x".repeat(49)}]]`;
		expect(plain(long)).toBe(long);
	});
});

describe("labels", () => {
	test("a heading takes an icon from its word and decorates pills and marks", () => {
		expect(plain("## Finding")).toBe("## \uf002 Finding");
		expect(plain("## Plan: Phase 1")).toBe("## \uf0ae Plan: Phase 1");
		expect(plain("## 计划：第一阶段")).toBe("## \uf0ae 计划：第一阶段");
		expect(plain("## **Plan**")).toBe("## \uf0ae **Plan**");
		expect(plain("## Results")).toBe("## \uf11e Results");
		expect(plain("## Migration [[Done]]")).toBe("## Migration |\uf00c Done|");
	});
	test("an unknown heading is untouched", () => expect(plain("## What happened")).toBe("## What happened"));
	test("a leading bold label takes an icon, after list markers, checkboxes, blockquotes, and tree pipes", () => {
		expect(plain("**Cause:** x")).toBe("**<mdLink>\uf0e7 Cause:</>** x");
		expect(plain("**Result：** [[Done]]")).toBe("**<mdLink>\uf11e Result：</>** |\uf00c Done|");
		expect(plain("**计划：** 第一阶段")).toBe("**<mdLink>\uf0ae 计划：</>** 第一阶段");
		expect(plain("**结果：** [[Done]]")).toBe("**<mdLink>\uf11e 结果：</>** |\uf00c Done|");
		expect(plain("**原因：** x")).toBe("**<mdLink>\uf0e7 原因：</>** x");
		expect(plain("**修复：** x")).toBe("**<mdLink>\uf0ad 修复：</>** x");
		expect(plain("**风险：** x")).toBe("**<mdLink>\uf071 风险：</>** x");
		expect(plain("**下一步：** [[Needs you]]")).toBe("**<mdLink>\uf061 下一步：</>** |\uf007 Needs you|");
		expect(plain("- **Fix:** x")).toBe("- **<mdLink>\uf0ad Fix:</>** x");
		expect(plain("- [x] **Result:** [[Done]]")).toBe("- [x] **<mdLink>\uf11e Result:</>** |\uf00c Done|");
		expect(plain("- [ ] **Plan:** [[Pending]]")).toBe("- [ ] **<mdLink>\uf0ae Plan:</>** |\uf017 Pending|");
		expect(plain("1) **Result:** x")).toBe("1) **<mdLink>\uf11e Result:</>** x");
		expect(plain("> **Risk:** x")).toBe("> **<mdLink>\uf071 Risk:</>** x");
		expect(plain("  ├── **Risk:** x")).toBe("  <dim>├──</> **<mdLink>\uf071 Risk:</>** x");
		expect(plain("  │   ├── **Result:** [[Done]]")).toBe("  <dim>│</>   <dim>├──</> **<mdLink>\uf11e Result:</>** |\uf00c Done|");
	});
	test("markdown table pipes are not treated as tree connectors", () => {
		expect(plain("| **Result** | [[Done]] |")).toBe("| **<mdLink>Result</>** | |\uf00c Done| |");
	});
	test("bold later in a line gets color but no icon", () => expect(plain("see **Cause** here")).toBe("see **<mdLink>Cause</>** here"));
});

describe("duplicate label and pill deduplication", () => {
	test("drops a bold lead label that repeats the opening pill", () => {
		expect(plain("- **Result** [[Result]] [[Done]] text")).toBe("- |\uf11e Result| |\uf00c Done| text");
		expect(plain("**Result:** [[Result]] [[Done]]")).toBe("|\uf11e Result| |\uf00c Done|");
		expect(plain("- **Result**: [[Result]] [[Done]]")).toBe("- |\uf11e Result| |\uf00c Done|");
		expect(plain("**Plan:** [[Plan]] [[Decision]]")).toBe("|\uf0ae Plan| |\uf126 Decision|");
		expect(plain("**计划：** [[Plan]]")).toBe("|\uf0ae Plan|");
		expect(plain("**结果：** [[Result]] [[Done]]")).toBe("|\uf11e Result| |\uf00c Done|");
		expect(plain("**总结：** [[Result]]")).toBe("|\uf11e Result|");
		expect(plain("**Review:** [[Review]]")).toBe("|\uf086 Review|");
		expect(plain("**审查：** [[Review]]")).toBe("|\uf086 Review|");
		expect(plain("**Decision:** [[Decision]]")).toBe("|\uf126 Decision|");
		expect(plain("**决策：** [[Decision]]")).toBe("|\uf126 Decision|");
		expect(plain("**Fix:** [[Fixed]]")).toBe("|\uf0ad Fixed|");
		expect(plain("**Risk:** [[At risk]]")).toBe("|\uf071 At risk|");
		expect(plain("**Cost:** [[Costs money]]")).toBe("|\uf155 Costs money|");
		expect(plain("**Done:** [[Completed]]")).toBe("|\uf00c Done|");
		expect(plain("  │   ├── **Result:** [[Result]] [[Done]]")).toBe("  <dim>│</>   <dim>├──</> |\uf11e Result| |\uf00c Done|");
		expect(plain("- [x] **Plan:** [[Plan]] step 1")).toBe("- [x] |\uf0ae Plan| step 1");
	});
	test("drops a heading label that repeats the opening pill", () => {
		expect(plain("## Result [[Result]]")).toBe("## |\uf11e Result|");
		expect(plain("## Plan: [[Plan]] Phase 1")).toBe("## |\uf0ae Plan| Phase 1");
		expect(plain("## **Result:** [[Result]] [[Done]]")).toBe("## |\uf11e Result| |\uf00c Done|");
	});
	test("keeps distinct labels and descriptive headings before pills", () => {
		expect(plain("**Result:** [[Done]] ok")).toBe("**<mdLink>\uf11e Result:</>** |\uf00c Done| ok");
		expect(plain("**Status:** [[Result]] [[Done]]")).toBe("**<mdLink>\uf012 Status:</>** |\uf11e Result| |\uf00c Done|");
		expect(plain("**Finding:** [[Investigate]] x")).toBe("**<mdLink>\uf002 Finding:</>** |\uf002 Investigate| x");
		expect(plain("**Risk:** [[Shared]] x")).toBe("**<mdLink>\uf071 Risk:</>** |\uf0c0 Shared| x");
		expect(plain("**Next:** [[Decision]] x")).toBe("**<mdLink>\uf061 Next:</>** |\uf126 Decision| x");
		expect(plain("**Plan: Phase 1** [[Plan]]")).toBe("**<mdLink>\uf0ae Plan: Phase 1</>** |\uf0ae Plan|");
		expect(plain("## Migration [[Done]]")).toBe("## Migration |\uf00c Done|");
		expect(plain("## Result [[Done]]")).toBe("## \uf11e Result |\uf00c Done|");
	});
	test("does not strip when palette does not render pills", () => {
		expect(colorBold("**Result:** [[Result]]", (t) => `<b>${t}</b>`)).toBe("**<b>\uf11e Result:</b>** [[Result]]");
	});
});

describe("action lead-ins", () => {
	test("take an icon anywhere in a line when they end in a colon inside or outside bold", () => {
		expect(plain("[[Unverified]] red pills. **Check:** run it")).toBe("|\uf128 Unverified| red pills. **<mdLink>\uf046 Check:</>** run it");
		expect(plain("[[Unverified]] red pills. **Check**: run it")).toBe("|\uf128 Unverified| red pills. **<mdLink>\uf046 Check</>**\: run it");
		expect(plain("[[Unverified]] x。**检查：** y")).toBe("|\uf128 Unverified| x。**<mdLink>\uf046 检查：</>** y");
		expect(plain("- **检查**: y")).toBe("- **<mdLink>\uf046 检查</>**\: y");
		expect(plain("[[Needs you]] x。**执行：** y")).toBe("|\uf007 Needs you| x。**<mdLink>\uf0a4 执行：</>** y");
		expect(plain("[[Done]] x。**查看：** y")).toBe("|\uf00c Done| x。**<mdLink>\uf08e 查看：</>** y");
		expect(plain("- **Do**: sign in")).toBe("- **<mdLink>\uf0a4 Do</>**\: sign in");
		expect(plain("- **Unblock:** access")).toBe("- **<mdLink>\uf09c Unblock:</>** access");
	});
	test("get exactly one icon at the start of a line", () => expect(plain("**Next:** go")).toBe("**<mdLink>\uf061 Next:</>** go"));
	test("without a colon they are ordinary bold", () => expect(plain("please **do** it and **run** that")).toBe("please **<mdLink>do</>** it and **<mdLink>run</>** that"));
});

describe("what is left alone and bold boundaries", () => {
	test("fenced code", () => {
		const block = "```\n**Cause:** → [[Done]]\n```";
		expect(plain(block)).toBe(block);
	});
	test("inline code", () => expect(plain("`[[Done]] → **x**`")).toBe("`[[Done]] → **x**`"));
	test("escaped asterisks", () => expect(plain("\\*\\*not bold\\*\\*")).toBe("\\*\\*not bold\\*\\*"));
	test("snake_case double underscores and spaced ** do not open bold or leak weight", () => {
		expect(plain("foo__bar and [[Done]]")).toBe("foo__bar and |\uf00c Done|");
		const expr = decorate("2 ** 8 = 256 and [[Done]]", palette);
		expect(expr).not.toContain("<mdLink>");
		expect(plain("2 ** 8 = 256 and [[Done]]")).toBe("2 ** 8 = 256 and |\uf00c Done|");
	});
});

const withEnv = (vars: Record<string, string | undefined>, fn: () => void) => {
	const prev: Record<string, string | undefined> = {};
	for (const [k, v] of Object.entries(vars)) {
		prev[k] = process.env[k];
		if (v === undefined) delete process.env[k];
		else process.env[k] = v;
	}
	try {
		fn();
	} finally {
		for (const [k, v] of Object.entries(prev)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	}
};

const rgbLuminance = (c: readonly [number, number, number]) => {
	const [r, g, b] = c.map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const rgbContrast = (a: readonly [number, number, number], b: readonly [number, number, number]) => {
	const [l1, l2] = [rgbLuminance(a), rgbLuminance(b)].sort((x, y) => y - x);
	return (l1 + 0.05) / (l2 + 0.05);
};

describe("palette", () => {
	const parsePair = (pillStyle: { label: string; cap: string }) => {
		const bg = pillStyle.label.match(/\x1b\[48;2;(\d+);(\d+);(\d+)m/);
		const fg = pillStyle.label.match(/\x1b\[38;2;(\d+);(\d+);(\d+)m/);
		if (!bg || !fg) return undefined;
		const rgb = (m: RegExpMatchArray) => [Number(m[1]), Number(m[2]), Number(m[3])] as const;
		return { bg: rgb(bg), fg: rgb(fg), ratio: rgbContrast(rgb(fg), rgb(bg)) };
	};

	test("dark truecolor theme keeps harmonious native soft pills and uses RGB solid pills", () => {
		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: undefined }, () => {
			const darkTheme = {
				fg: (c: string, t: string) => `<${c}>${t}</>`,
				getFgAnsi: (c: string) => ({
					text: "\x1b[38;2;215;218;224m",
					success: "\x1b[38;2;152;195;121m",
					error: "\x1b[38;2;224;108;117m",
					warning: "\x1b[38;2;229;192;123m",
				}[c] ?? ""),
				getBgAnsi: (c: string) => ({
					toolSuccessBg: "\x1b[48;2;35;55;40m",
					toolErrorBg: "\x1b[48;2;60;35;38m",
					searchMatchBg: "\x1b[48;2;64;52;28m",
					selectedBg: "\x1b[48;2;42;48;60m",
				}[c] ?? ""),
			} as unknown as ThemeLike;
			const p = createPalette(darkTheme);
			expect(p.pills?.success).toEqual({ label: "\x1b[48;2;35;55;40m\x1b[38;2;152;195;121m", cap: "\x1b[38;2;35;55;40m" });
			expect(p.pills?.danger).toEqual({ label: "\x1b[48;2;162;28;175m\x1b[38;2;255;255;255m", cap: "\x1b[38;2;162;28;175m" });
			expect(p.pills?.mode).toEqual({ label: "\x1b[48;2;12;108;134m\x1b[38;2;255;255;255m", cap: "\x1b[38;2;12;108;134m" });
			expect(p.pills?.owner).toEqual({ label: "\x1b[48;2;29;78;216m\x1b[38;2;255;255;255m", cap: "\x1b[38;2;29;78;216m" });
			expect(p.pills?.danger.label).not.toContain("\x1b[97m");
		});
	});

	test("light truecolor theme auto-detects light mode and fixes harsh or low-contrast theme pills", () => {
		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: undefined }, () => {
			const lightTheme = {
				fg: (c: string, t: string) => `<${c}>${t}</>`,
				getFgAnsi: (c: string) => ({
					text: "\x1b[38;2;31;35;40m", // dark text -> auto-detect light mode
					success: "\x1b[38;2;22;101;52m",
					error: "\x1b[38;2;185;28;28m",
					warning: "\x1b[38;2;202;138;4m", // low contrast on light yellow bg
				}[c] ?? ""),
				getBgAnsi: (c: string) => ({
					toolSuccessBg: "\x1b[48;2;0;128;0m", // harsh saturated dark green in light mode -> replaced
					toolErrorBg: "\x1b[48;2;254;226;226m", // soft pastel pink -> kept
					searchMatchBg: "\x1b[48;2;254;240;138m", // soft pastel yellow, but fg contrast < 4.5 -> fg upgraded
					selectedBg: "\x1b[48;2;226;232;240m",
				}[c] ?? ""),
			} as unknown as ThemeLike;
			const p = createPalette(lightTheme);
			expect(p.pills?.success).toEqual({ label: "\x1b[48;2;198;240;212m\x1b[38;2;17;74;40m", cap: "\x1b[38;2;198;240;212m" });
			expect(p.pills?.error).toEqual({ label: "\x1b[48;2;254;226;226m\x1b[38;2;185;28;28m", cap: "\x1b[38;2;254;226;226m" });
			expect(parsePair(p.pills!.warning)!.ratio).toBeGreaterThanOrEqual(4.5);
			expect(p.pills?.mode.label).toContain("\x1b[38;2;255;255;255m");
			expect(p.pills?.mode.label).not.toContain("\x1b[97m");
		});
	});

	test("PI_EMPHASIS_THEME switches system-theme truecolor pills between dark and light presets with >= 5.5 WCAG contrast", () => {
		const sysTruecolorTheme = {
			fg: (c: string, t: string) => `<${c}>${t}</>`,
			getFgAnsi: () => "",
			getBgAnsi: () => "\x1b[49m",
		} as unknown as ThemeLike;

		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "light" }, () => {
			const lightP = createPalette(sysTruecolorTheme);
			expect(lightP.pills?.success).toEqual({ label: "\x1b[48;2;198;240;212m\x1b[38;2;17;74;40m", cap: "\x1b[38;2;198;240;212m" });
			for (const style of Object.values(lightP.pills!)) {
				expect(parsePair(style)!.ratio).toBeGreaterThanOrEqual(5.5);
			}
		});

		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "dark" }, () => {
			const darkP = createPalette(sysTruecolorTheme);
			expect(darkP.pills?.success).toEqual({ label: "\x1b[48;2;24;62;42m\x1b[38;2;134;239;172m", cap: "\x1b[38;2;24;62;42m" });
			for (const style of Object.values(darkP.pills!)) {
				expect(parsePair(style)!.ratio).toBeGreaterThanOrEqual(5.5);
			}
		});
	});

	test("16-color fallback without COLORTERM keeps solid ANSI pills and distinct tones", () => {
		withEnv({ COLORTERM: undefined, PI_EMPHASIS_THEME: undefined }, () => {
			const sysTheme = {
				fg: (color: string, text: string) => `<${color}>${text}</>`,
				getFgAnsi: (color: string) => ({ success: "\x1b[32m", error: "\x1b[31m", warning: "\x1b[33m", accent: "\x1b[36m", text: "" }[color] ?? ""),
				getBgAnsi: () => "\x1b[49m",
			} as unknown as ThemeLike;
			const sysPalette = createPalette(sysTheme);
			expect(sysPalette.pills?.danger).toEqual({ label: "\x1b[45m\x1b[97m", cap: "\x1b[35m" });
			expect(sysPalette.pills?.mode).toEqual({ label: "\x1b[46m\x1b[97m", cap: "\x1b[36m" });
			expect(sysPalette.pills?.owner).toEqual({ label: "\x1b[44m\x1b[97m", cap: "\x1b[34m" });
			expect(sysPalette.pills?.error).not.toEqual(sysPalette.pills?.danger);
			expect(sysPalette.pills?.mode).not.toEqual(sysPalette.pills?.neutral);
		});
	});
});

describe("PI_EMPHASIS_STYLE", () => {
	const sysTheme = {
		fg: (color: string, text: string) => `<${color}>${text}</>`,
		getFgAnsi: (color: string) => ({ success: "\x1b[32m", error: "\x1b[31m", warning: "\x1b[33m", accent: "\x1b[36m", text: "" }[color] ?? ""),
		getBgAnsi: () => "\x1b[49m",
	} as unknown as ThemeLike;

	const sysTruecolorTheme = {
		fg: (c: string, t: string) => `<${c}>${t}</>`,
		getFgAnsi: () => "",
		getBgAnsi: () => "\x1b[49m",
	} as unknown as ThemeLike;

	const BG_OR_REV_SGR = /\x1b\[(?:48;|(?:4|10)[0-7]m|49m|7m|27m)/;

	test("resolves pillStyle precedence and preserves PI_EMPHASIS_ROUND_CAPS=0 backward compatibility", () => {
		withEnv({ PI_EMPHASIS_STYLE: undefined, PI_EMPHASIS_ROUND_CAPS: undefined }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("pill");
			expect(p.roundCaps).toBe(true);
		});
		withEnv({ PI_EMPHASIS_STYLE: undefined, PI_EMPHASIS_ROUND_CAPS: "0" }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("chip");
			expect(p.roundCaps).toBe(false);
			const rendered = decorate("[[Done]]", p);
			expect(rendered).not.toMatch(/[\ue0b4\ue0b6]/);
			expect(rendered).toContain("\u00a0\uf00c\u00a0Done\u00a0");
		});
		withEnv({ PI_EMPHASIS_STYLE: "chip", PI_EMPHASIS_ROUND_CAPS: undefined }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("chip");
			expect(p.roundCaps).toBe(false);
		});
		withEnv({ PI_EMPHASIS_STYLE: "pill", PI_EMPHASIS_ROUND_CAPS: "0" }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("pill");
			expect(p.roundCaps).toBe(true);
			expect(decorate("[[Done]]", p)).toContain("\ue0b6");
		});
		withEnv({ PI_EMPHASIS_STYLE: " TEXT ", PI_EMPHASIS_ROUND_CAPS: "0" }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("text");
			expect(p.roundCaps).toBe(false);
		});
		withEnv({ PI_EMPHASIS_STYLE: "bogus", PI_EMPHASIS_ROUND_CAPS: "0" }, () => {
			const p = createPalette(theme);
			expect(p.pillStyle).toBe("chip");
		});
	});

	test("text mode renders bold colored text + icon with no background, reverse video, caps, or padding", () => {
		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "dark", PI_EMPHASIS_STYLE: "text", PI_EMPHASIS_PILL_ICONS: undefined }, () => {
			const p = createPalette(sysTruecolorTheme);
			const done = decorate("[[Done]]", p);
			expect(done).toBe("\x1b[38;2;74;222;128m\x1b[1m\uf00c\u00a0Done\x1b[22m\x1b[39m");
			expect(done).not.toMatch(BG_OR_REV_SGR);
			expect(done).not.toMatch(/[\ue0b4\ue0b6]/);

			const custom = decorate("[[Custom]]", p);
			expect(custom).toBe("\x1b[38;2;148;163;184m\x1b[1mCustom\x1b[22m\x1b[39m");
			expect(custom).not.toMatch(BG_OR_REV_SGR);

			const scoreboard = decorate("[[Done 3]] [[Failed 1]]", p);
			expect(scoreboard).toContain("\uf00c\u00a0Done\u00a03\x1b[22m\x1b[39m \x1b[38;2;248;113;113m\x1b[1m\uf00d\u00a0Failed\u00a01");
		});

		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "dark", PI_EMPHASIS_STYLE: "text", PI_EMPHASIS_PILL_ICONS: "0" }, () => {
			const p = createPalette(sysTruecolorTheme);
			expect(decorate("[[Done]]", p)).toBe("\x1b[38;2;74;222;128m\x1b[1mDone\x1b[22m\x1b[39m");
		});
	});

	test("text mode truecolor palettes satisfy >= 4.5 WCAG contrast on dark and light canvases and stay distinct", () => {
		const parseFg = (style: { label: string; cap: string }) => {
			const m = style.label.match(/^\x1b\[38;2;(\d+);(\d+);(\d+)m$/);
			expect(m).not.toBeNull();
			expect(style.cap).toBe("");
			expect(style.label).not.toMatch(BG_OR_REV_SGR);
			return [Number(m![1]), Number(m![2]), Number(m![3])] as const;
		};

		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "dark", PI_EMPHASIS_STYLE: "text" }, () => {
			const p = createPalette(sysTruecolorTheme);
			const entries = Object.values(p.pills!);
			const labels = entries.map((s) => s.label);
			expect(new Set(labels).size).toBe(7);
			for (const s of entries) {
				const rgb = parseFg(s);
				expect(rgb).not.toEqual([255, 255, 255]);
				expect(rgbContrast(rgb, [21, 23, 28])).toBeGreaterThanOrEqual(5.3);
			}
		});

		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "light", PI_EMPHASIS_STYLE: "text" }, () => {
			const p = createPalette(sysTruecolorTheme);
			const entries = Object.values(p.pills!);
			const labels = entries.map((s) => s.label);
			expect(new Set(labels).size).toBe(7);
			for (const s of entries) {
				const rgb = parseFg(s);
				expect(rgb).not.toEqual([255, 255, 255]);
				expect(rgbContrast(rgb, [255, 255, 255])).toBeGreaterThanOrEqual(5.3);
			}
		});
	});

	test("text mode respects legible theme fg, upgrades low-contrast warning fg, and keeps neutral distinct from body text", () => {
		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: undefined, PI_EMPHASIS_STYLE: "text" }, () => {
			const lightTheme = {
				fg: (c: string, t: string) => `<${c}>${t}</>`,
				getFgAnsi: (c: string) => ({
					text: "\x1b[38;2;31;35;40m",
					success: "\x1b[38;2;22;101;52m",
					error: "\x1b[38;2;185;28;28m",
					warning: "\x1b[38;2;202;138;4m", // CR ~3.29 on white -> upgraded
				}[c] ?? ""),
				getBgAnsi: () => "",
			} as unknown as ThemeLike;
			const p = createPalette(lightTheme);
			expect(p.pills?.success).toEqual({ label: "\x1b[38;2;22;101;52m", cap: "" });
			expect(p.pills?.error).toEqual({ label: "\x1b[38;2;185;28;28m", cap: "" });
			expect(p.pills?.warning).toEqual({ label: "\x1b[38;2;146;79;8m", cap: "" });
			expect(p.pills?.neutral).toEqual({ label: "\x1b[38;2;71;85;105m", cap: "" });
			expect(p.pills?.neutral.label).not.toBe("\x1b[38;2;31;35;40m");
		});
	});

	test("text mode 16-color fallback uses clean foreground ANSI codes with distinct tones", () => {
		withEnv({ COLORTERM: undefined, PI_EMPHASIS_THEME: undefined, PI_EMPHASIS_STYLE: "text" }, () => {
			const p = createPalette(sysTheme);
			expect(p.pills?.success).toEqual({ label: "\x1b[32m", cap: "" });
			expect(p.pills?.error).toEqual({ label: "\x1b[31m", cap: "" });
			expect(p.pills?.warning).toEqual({ label: "\x1b[33m", cap: "" });
			expect(p.pills?.neutral).toEqual({ label: "\x1b[90m", cap: "" });
			expect(p.pills?.danger).toEqual({ label: "\x1b[35m", cap: "" });
			expect(p.pills?.mode).toEqual({ label: "\x1b[36m", cap: "" });
			expect(p.pills?.owner).toEqual({ label: "\x1b[34m", cap: "" });
			for (const s of Object.values(p.pills!)) {
				expect(s.cap).toBe("");
				expect(s.label).not.toMatch(BG_OR_REV_SGR);
			}
		});
	});

	test("text mode nests cleanly inside bold spans and headings and keeps replyGuidance unchanged", () => {
		withEnv({ COLORTERM: "truecolor", PI_EMPHASIS_THEME: "dark", PI_EMPHASIS_STYLE: "text" }, () => {
			const p = createPalette(sysTruecolorTheme);
			const boldLine = decorate("**before [[Done]] after**", p);
			expect(boldLine).toBe("**<mdLink>before \x1b[38;2;74;222;128m\x1b[1m\uf00c\u00a0Done\x1b[22m\x1b[39m\x1b[1m<mdLink> after</>**");
			expect(boldLine).not.toMatch(BG_OR_REV_SGR);

			const heading = decorate("## Migration [[Done]]", p);
			expect(heading).toBe("## Migration \x1b[38;2;74;222;128m\x1b[1m\uf00c\u00a0Done\x1b[22m\x1b[39m");
			expect(heading).not.toMatch(BG_OR_REV_SGR);

			const textGuidance = replyGuidance();
			withEnv({ PI_EMPHASIS_STYLE: undefined }, () => {
				expect(textGuidance).toBe(replyGuidance());
			});
		});
	});
});

test("arrows, checks and crosses take their colors", () => {
	expect(plain("a → b ✓ c ✗")).toBe("a <accent>→</> b <success>✓</> c <error>✗</>");
});

test("icons can be turned off", () => {
	process.env.PI_EMPHASIS_PILL_ICONS = "0";
	try {
		expect(plain("[[Done]]")).toBe("|Done|");
		expect(plain("## Finding")).toBe("## Finding");
	} finally {
		delete process.env.PI_EMPHASIS_PILL_ICONS;
	}
});

describe("reply guidance", () => {
	const text = replyGuidance();
	test("names every core word, and each one is colored as its tone", () => {
		for (const [tone, words] of Object.entries(VOCABULARY)) {
			for (const word of words.core) {
				expect(text).toContain(`[[${word}]]`);
				expect(toneOf(word)).toBe(tone as never);
			}
		}
		for (const word of CONTEXT_WORDS) expect(text).toContain(`[[${word}]]`);
	});
	test("every pill it mentions is a known word, so no example teaches an uncolored one", () => {
		const known = new Set([...Object.values(VOCABULARY).flatMap((w) => w.core), ...CONTEXT_WORDS, "Word"]);
		for (const [, label] of text.matchAll(/\[\[([^\]]+)\]\]/g)) expect([...known].some((k) => label === k || label.startsWith(`${k} `) || label.startsWith(`${k}:`))).toBe(true);
	});
	test("every lead-in it lists gets an icon", () => {
		for (const word of ["Check", "Do", "Next", "Unblock", "Left", "Run", "Guard", "Undo", "See"]) {
			expect(text).toContain(`**${word}:**`);
			expect(plain(`x **${word}:** y`)).not.toBe(`x **<mdLink>${word}:</>** y`);
		}
	});
	test("includes Plan, Review, Result, green outcome rule, opening pair exception, and English pill rule", () => {
		expect(text).toContain("[[Plan]]");
		expect(text).toContain("[[Review]]");
		expect(text).toContain("[[Result]]");
		expect(text).toContain("**this reply** performs");
		expect(text).toContain("*never* [[Implement]]");
		expect(text).toContain("[[Result]] [[Done]]");
		expect(text).toContain("Every completed task, delivered change, or settled result carries one");
		expect(text).toContain("[[Plan]] [[Decision]]");
		expect(text).toContain("**Status:** [[Result]] [[Done]]");
		expect(text).toContain("do not repeat that same word as a bold label");
		expect(text).toContain("Always write the pill word in exact English");
		expect(text.match(/Labels with an icon: [^\n]+/)?.[0]).not.toContain("计划");
	});
	test("addresses any user", () => expect(text).not.toMatch(/\bJohn\b|~\/dev/));
});
