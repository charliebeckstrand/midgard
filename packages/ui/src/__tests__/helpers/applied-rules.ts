/** A style rule that a browser applies, with its selector as the browser reads it. */
type AppliedRule = { selector: string; style: CSSStyleDeclaration }

/**
 * The style rules in `rules` that a browser applies. With `dir`, the browser
 * has `:dir()`. Without `dir`, it is Chrome 111 to 119, which has no `:dir()`:
 * the forgiving list of `:where()` drops only the `:dir()` argument, and the
 * browser drops each other rule that names it. An `@supports` rule on
 * `selector(:dir())` applies as the browser has `:dir()`.
 */
export function appliedRules(rules: Iterable<CSSRule>, dir: boolean): AppliedRule[] {
	const applied: AppliedRule[] = []

	for (const rule of rules) {
		if (rule instanceof CSSSupportsRule && rule.conditionText.includes('selector(:dir(')) {
			if (rule.conditionText.trim().startsWith('not') === dir) continue
		}

		if (rule instanceof CSSStyleRule) {
			const selector = dir
				? rule.selectorText
				: rule.selectorText.replace(/:where\(\s*:dir\([a-z]+\)\s*,\s*/g, ':where(')

			if (dir || !selector.includes(':dir(')) applied.push({ selector, style: rule.style })
		}

		if ('cssRules' in rule) applied.push(...appliedRules(rule.cssRules as CSSRuleList, dir))
	}

	return applied
}

/** Whether a rule of `rules` that sets `property` to `value` applies to `element`. */
export function setsProperty(
	element: Element,
	rules: readonly AppliedRule[],
	property: string,
	value: string,
): boolean {
	return rules.some(
		(rule) =>
			rule.style.getPropertyValue(property).trim() === value && element.matches(rule.selector),
	)
}
