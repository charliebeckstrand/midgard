/** A style rule that a browser applies, with its selector as the browser reads it. */
type AppliedRule = { selector: string; style: CSSStyleDeclaration }

/** The style rules in `rules`, with the rules nested in a group rule. */
export function appliedRules(rules: Iterable<CSSRule>): AppliedRule[] {
	const applied: AppliedRule[] = []

	for (const rule of rules) {
		if (rule instanceof CSSStyleRule)
			applied.push({ selector: rule.selectorText, style: rule.style })

		if ('cssRules' in rule) applied.push(...appliedRules(rule.cssRules as CSSRuleList))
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
