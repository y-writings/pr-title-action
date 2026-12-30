import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const metadata = await readFile("action.yml", "utf8");
const main = resolve(metadata.match(/^ +main: (.+)$/m)[1]);
const title = "fix: 入力を検証";
const config = { "config-path": ".github/pr title#.json" };

async function fixture(t) {
	const cwd = await mkdtemp(join(tmpdir(), "pr-title-"));
	t.after(() => rm(cwd, { recursive: true, force: true }));
	const event = join(cwd, "event.json");
	const requests = [];
	const reply = { status: 200, body: "{}" };
	const server = createServer((req, res) => {
		requests.push({
			url: req.url,
			auth: req.headers.authorization,
			accept: req.headers.accept,
		});
		res.writeHead(reply.status);
		res.end(reply.body);
	});
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	t.after(() => server.close());
	async function run(inputs = {}, name = title, error) {
		const base = { repo: { full_name: "org/base" }, sha: "a".repeat(40) };
		const head = { repo: { full_name: "fork/head" }, sha: "b".repeat(40) };
		await writeFile(
			event,
			JSON.stringify({ pull_request: { title: name, base, head } }),
		);
		const env = {
			GITHUB_EVENT_PATH: event,
			GITHUB_API_URL: `http://127.0.0.1:${server.address().port}/api/v3`,
			INPUT_TOKEN: "test-only",
		};
		for (const [key, value] of Object.entries(inputs))
			env[`INPUT_${key.toUpperCase()}`] = value;
		const result = promisify(execFile)(process.execPath, [main], { cwd, env });
		if (error) await assert.rejects(result, { code: 1, stderr: error });
		else await result;
	}
	return { run, requests, reply };
}

test("default, direct and conflicting inputs never contact the API", async (t) => {
	const { run, requests } = await fixture(t);
	await run();
	await run(
		{ types: "fix\r\ncustom\n", "max-length": "12", "require-scope": "false" },
		"custom: test",
	);
	await run({ types: "docs" }, title, /Allowed types/);
	await run({ "max-length": "2" }, title, /exceeds/);
	await run({ "require-scope": "true" }, title, /scope/);
	for (const input of [
		{ types: "fix" },
		{ "max-length": "72" },
		{ "require-scope": "false" },
	])
		await run({ ...config, ...input }, title, /cannot be combined/);
	for (const input of [
		{ types: " " },
		{ "max-length": "1e2" },
		{ "max-length": "0" },
		{ "require-scope": "no" },
	])
		await run(input, title, /::error::/);
	assert.deepEqual(requests, []);
});

test("types reject trailing whitespace in the last name", async (t) => {
	const { run } = await fixture(t);
	await run({ types: "docs\nfix \n" }, title, /without whitespace/);
	await run({ types: "docs\nfix\t" }, title, /without whitespace/);
	await run({ types: "docs\nfix\r\n\r\n" });
});

test("base SHA selects rules on every event, including title edits", async (t) => {
	const { run, requests, reply } = await fixture(t);
	for (const required of [false, true]) {
		reply.body = required ? '{"require-scope":true}' : "{}";
		await run(config, title, required ? /scope/ : undefined);
		await run(config, "fix(api): 入力を検証");
	}
	reply.body = '{"types":["custom"],"max-length":8}';
	await run(config, "custom: a", /9.*8/);
	assert.deepEqual(
		requests,
		Array(5).fill({
			url: `/api/v3/repos/org/base/contents/.github/pr%20title%23.json?ref=${"a".repeat(40)}`,
			auth: "Bearer test-only",
			accept: "application/vnd.github.raw+json",
		}),
	);
});

test("config errors fail without fallback", async (t) => {
	const { run, reply } = await fixture(t);
	for (const [status, body, error] of [
		[404, "", /HTTP 404/],
		[403, "", /HTTP 403/],
		[503, "", /HTTP 503/],
		[200, "{", /Invalid JSON/],
		[200, '{"types":"fix"}', /types/],
		[200, '{"unexpected":1}', /Unknown rule/],
	]) {
		Object.assign(reply, { status, body });
		await run(config, title, error);
	}
});
