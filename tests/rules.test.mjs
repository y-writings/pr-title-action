import assert from "node:assert/strict";
import test from "node:test";
import { parseRules, validate } from "../src/rules.mts";

const defaults = parseRules({});
test("default types, optional scope and breaking changes", () => {
	for (const type of "build chore ci docs feat fix perf refactor revert style test".split(
		" ",
	)) {
		assert.deepEqual(validate(`${type}: 手順を更新`, defaults), []);
	}
	for (const title of [
		"fix(api): 入力を検証",
		"feat(api)!: 旧仕様を廃止",
		"feat!: 更新",
	])
		assert.deepEqual(validate(title, defaults), []);
});
test("reject invalid headers, whitespace and punctuation", () => {
	for (const title of [
		"",
		"Fix: 更新",
		"fix(): 更新",
		"fix( ): 更新",
		"fix!(api): 更新",
		"fix!!: 更新",
		"fix:",
		"fix: ",
		"fix:更新",
		"fix:  更新",
		"fix:\t更新",
		"fix:　更新",
		" fix: 更新",
		"fix: 更新 ",
		"fix: 更新。",
		"fix: 更新.",
		"fix: 更\n新",
	])
		assert.ok(validate(title, defaults).length, title);
});
test("count the full title in code points, including astral and combining characters", () => {
	const title = `fix: ${"日".repeat(64)}🚀e\u0301`;
	assert.deepEqual(validate(title, defaults), []);
	assert.match(validate(`${title}本`, defaults).join(), /73.*72/);
});
test("report independent errors together", () => {
	const errors = validate(
		" bad:  更新。 ",
		parseRules({ "require-scope": true, "max-length": 6 }),
	);
	for (const pattern of [
		/11.*6/,
		/whitespace/,
		/period/,
		/Allowed types/,
		/scope/,
		/ASCII/,
	])
		assert.match(errors.join(), pattern);
});
test("reject invalid JSON schema and values", () => {
	for (const value of [
		null,
		[],
		false,
		"",
		1,
		{ constructor: 1 },
		{ unknown: true },
		...["fix", [], [""], [null], ["fix()"], ["a b"]].map((types) => ({
			types,
		})),
		...[null, "72", 0, -1, 1.5, 2 ** 53].map((limit) => ({
			"max-length": limit,
		})),
		...["false", null, 1].map((scope) => ({ "require-scope": scope })),
	])
		assert.throws(() => parseRules(value));
});
