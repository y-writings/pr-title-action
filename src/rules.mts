const defaults = {
	types: [
		"build",
		"chore",
		"ci",
		"docs",
		"feat",
		"fix",
		"perf",
		"refactor",
		"revert",
		"style",
		"test",
	],
	"max-length": 72,
	"require-scope": false,
};

export type Rules = typeof defaults;

export function parseRules(value: unknown): Rules {
	if (!value || typeof value !== "object" || Array.isArray(value))
		throw new Error("Expected a JSON object");
	for (const key of Object.keys(value)) {
		if (!Object.hasOwn(defaults, key)) throw new Error(`Unknown rule: ${key}`);
	}
	const rules = { ...defaults, ...value };
	const { types, "max-length": limit } = rules;
	if (
		!Array.isArray(types) ||
		!types.length ||
		types.some(
			(type) => typeof type !== "string" || !/^[^\s!():]+$/u.test(type),
		)
	)
		throw new Error(
			"types must be a non-empty array of type names without whitespace or !():",
		);
	if (!Number.isSafeInteger(limit) || limit < 1)
		throw new Error("max-length must be a positive safe integer");
	if (typeof rules["require-scope"] !== "boolean")
		throw new Error("require-scope must be a boolean");
	return rules;
}

export function validate(title: string, rules: Rules): string[] {
	const errors: string[] = [];
	const length = [...title].length;
	if (length > rules["max-length"])
		errors.push(
			`Title length ${length} exceeds the limit of ${rules["max-length"]} code points`,
		);
	const trimmed = title.trim();
	if (trimmed !== title) errors.push("Remove leading or trailing whitespace");
	if (/[\r\n\u2028\u2029]/u.test(title)) errors.push("Use a single line");
	if (/[.。]$/u.test(trimmed)) errors.push("Remove the final period (. or 。)");
	const header = /^([^\s!():]+)(?:\(([^()]*)\))?!?:/u.exec(trimmed);
	if (!header) {
		errors.push("Expected type(scope)!: description with optional scope and !");
	} else {
		const [, type, scope] = header;
		if (!rules.types.includes(type))
			errors.push(`Allowed types: ${rules.types.join(", ")}`);
		if (scope === undefined && rules["require-scope"])
			errors.push("A scope is required");
		if (scope !== undefined && (!scope.trim() || scope.trim() !== scope))
			errors.push("Scope must be non-empty with no surrounding whitespace");
		const rest = trimmed.slice(header[0].length);
		if (!rest.trim()) errors.push("A description is required");
		else if (!/^ \S/u.test(rest))
			errors.push("Use exactly one ASCII space after the colon");
	}
	return errors;
}
