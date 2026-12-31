import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const owner = { type: "User", id: 96107941, login: "renamed" };
const bot = { type: "Bot", login: "cursor[bot]" };

for (const [file, command, job] of [
	["00-comment-approve.yaml", "approve", "approve"],
	["request-codex-review.yml", "/codex-review", "relay"],
]) {
	const workflow = readFileSync(`.github/workflows/${file}`, "utf8");
	const relay = job === "relay";
	const [header, jobs] = workflow.split("\njobs:\n");
	const [first] = jobs.split("\n  approve-docs-and-config:");

	test(`${command} keeps the event and privileged step guards`, () => {
		assert.equal(
			header.slice(header.indexOf("on:")),
			relay
				? "on:\n  issue_comment:\n    types: [created]\npermissions: {}"
				: "on:\n  issue_comment:\n    types: [created]\n  pull_request:\n    types: [opened, synchronize, reopened, ready_for_review]\npermissions:\n  contents: read",
		);
		assert.deepEqual(
			[...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map((m) => m[1]),
			relay ? [job] : [job, "approve-docs-and-config"],
		);
		assert.doesNotMatch(first, /^ {4}permissions:/m);
		if (relay) {
			assert.doesNotMatch(first, /user\.login (?:==|!=) '(?!cursor\[bot\]')/);
			assert.ok(
				first.includes(
					"github.event.comment.user.id == github.event.repository.owner.id",
				),
			);
		} else {
			assert.ok(
				jobs.includes(
					"    permissions:\n      contents: read\n      pull-requests: read\n",
				),
			);
			assert.deepEqual(
				first
					.split("if: |-\n")[1]
					.split("\n    runs-on:")[0]
					.trim()
					.split(/\s+&&\s+/),
				[
					"github.event_name == 'issue_comment'",
					"github.event.action == 'created'",
					"github.event.issue.pull_request",
					"github.event.issue.state == 'open'",
					"github.event.comment.user.type == 'User'",
					"github.event.comment.user.id == 96107941",
					"github.event.comment.body == 'approve'",
				],
			);
		}
		const [check, ...privileged] = first.split("\n      - name: ").slice(1);
		assert.match(check, /\n {8}id: check\n/);
		assert.equal(privileged.length, relay ? 1 : 2);
		for (const step of privileged)
			assert.match(
				step,
				/\n {8}if: steps\.check\.outputs\.matched == 'true'\n/,
			);
	});

	test(`${command} checks the raw comment before using credentials`, () => {
		const [, filter] = first.match(
			/jq -r '([^']+)' "\$GITHUB_EVENT_PATH" >> "\$GITHUB_OUTPUT"/,
		);
		const event = {
			action: "created",
			repository: { owner: { id: owner.id } },
			issue: { state: "open", pull_request: {} },
			comment: { user: owner, body: command },
		};
		const denied = [
			{ action: "edited" },
			{ issue: { state: "open" } },
			{ issue: { ...event.issue, state: "closed" } },
			...[command.toUpperCase(), `${command} extra`, "/approve"].map(
				(body) => ({ comment: { ...event.comment, body } }),
			),
			...[
				{},
				{ id: null },
				{ id: 0 },
				{ id: String(owner.id) },
				{ id: 123, login: "y-writings" },
				{ ...owner, type: "Bot" },
				{ ...bot, type: "User" },
				{ ...bot, login: "other[bot]" },
			].map((user) => ({
				comment: { body: command, user: { type: "User", ...user } },
			})),
		];
		if (relay) denied.push({ repository: { owner: { id: 123 } } });
		function check(payload) {
			return execFileSync("jq", ["-r", filter], {
				input: JSON.stringify(payload),
				encoding: "utf8",
			});
		}
		assert.equal(check(event), "matched=true\n");
		assert.equal(
			check({ ...event, comment: { body: command, user: bot } }),
			relay ? "matched=true\n" : "",
		);
		for (const change of denied)
			assert.equal(check({ ...event, ...change }), "", JSON.stringify(change));
	});
}
