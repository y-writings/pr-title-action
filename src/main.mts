import { readFile } from "node:fs/promises";
import { parseRules, validate } from "./rules.mts";

type Base = { repo: { full_name: string }; sha: string };

async function loadConfig(path: string, base: Base) {
	const token = process.env.INPUT_TOKEN;
	if (!token)
		throw new Error("config-path requires a token with contents: read");
	if (!base?.repo?.full_name || !base.sha)
		throw new Error("Missing PR base repository or SHA");
	const parts = path.split("/");
	if (parts.some((part) => !part || part === "." || part === ".."))
		throw new Error("config-path must be a repository-relative file path");
	const api = process.env.GITHUB_API_URL || "https://api.github.com";
	const url = new URL(
		`${api}/repos/${base.repo.full_name}/contents/${parts.map(encodeURIComponent).join("/")}`,
	);
	url.searchParams.set("ref", base.sha);
	const response = await fetch(url, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: "application/vnd.github.raw+json",
		},
		redirect: "error",
		signal: AbortSignal.timeout(15000),
	}).catch(() => {
		throw new Error(`Could not fetch config-path ${path} at the base SHA`);
	});
	if (!response.ok)
		throw new Error(
			`Could not read config-path ${path} at the base SHA (HTTP ${response.status}). Check the file and contents: read permission`,
		);
	return response.json().catch(() => {
		throw new Error(`Invalid JSON in ${path}`);
	});
}

async function rulesFor(base: Base) {
	const {
		INPUT_TYPES: types,
		"INPUT_MAX-LENGTH": limit,
		"INPUT_REQUIRE-SCOPE": scope,
		"INPUT_CONFIG-PATH": path,
	} = process.env;
	if (path) {
		if (types || limit || scope)
			throw new Error(
				"config-path cannot be combined with types, max-length or require-scope",
			);
		return parseRules(await loadConfig(path, base));
	}
	if (limit && !/^\d+$/u.test(limit))
		throw new Error("max-length must be a positive integer");
	if (scope && scope !== "true" && scope !== "false")
		throw new Error("require-scope must be true or false");
	const names = types?.split(/\r?\n/u);
	while (names?.at(-1) === "") names.pop();
	return parseRules({
		...(types && { types: names }),
		...(limit && { "max-length": Number(limit) }),
		...(scope && { "require-scope": scope === "true" }),
	});
}

try {
	const { pull_request: pr } = JSON.parse(
		await readFile(process.env.GITHUB_EVENT_PATH ?? "", "utf8"),
	);
	if (typeof pr?.title !== "string")
		throw new Error("Expected a pull request event with a title");
	const errors = validate(pr.title, await rulesFor(pr.base));
	if (errors.length) throw new Error(errors.join("\n"));
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	const escaped = message
		.replaceAll("%", "%25")
		.replaceAll("\r", "%0D")
		.replaceAll("\n", "%0A");
	console.error(`::error::${escaped}`);
	process.exitCode = 1;
}
