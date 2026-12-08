/**
 * A selector as Chrome 111 to 119 reads it, which has no `:dir()`. The
 * forgiving list of `:where()` drops only the `:dir()` argument. Outside such
 * a list, the browser drops the rule, and the result is the empty string.
 */
export function withoutDir(selector: string): string {
	const forgiven = selector.replace(/:where\(\s*:dir\([a-z]+\)\s*,\s*/g, ':where(')

	return forgiven.includes(':dir(') ? '' : forgiven
}
