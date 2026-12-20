import postcss from 'postcss'

// Node runs this file in a worker of `writeCriticalCss` with the types
// removed (`styles-worker.ts`), so it uses only the TypeScript syntax that
// Node can remove.

/**
 * Returns the index of the parenthesis that closes the parenthesis at `open`
 * in `selector`, or -1. An escaped character, such as `\(` in a class name,
 * does not count.
 */
function findClose(selector: string, open: number): number {
	let depth = 0

	for (let index = open; index < selector.length; index++) {
		const char = selector[index]

		if (char === '\\') index++
		else if (char === '(') depth++
		else if (char === ')' && --depth === 0) return index
	}

	return -1
}

/**
 * Tells if `selector` holds `chars` outside each parenthesis. An escaped
 * character does not count.
 */
function hasTopLevel(selector: string, chars: RegExp): boolean {
	let depth = 0

	for (let index = 0; index < selector.length; index++) {
		const char = selector[index] ?? ''

		if (char === '\\') index++
		else if (char === '(') depth++
		else if (char === ')') depth--
		else if (depth === 0 && chars.test(char)) return true
	}

	return false
}

/**
 * Removes the `:is()` at the start of `selector` when it holds one complex
 * selector, such as `:is(.a > *):hover` to `.a > *:hover`. It repeats while a
 * new `:is()` comes to the start.
 *
 * The variants of Tailwind, such as `*:`, `**:`, and `group-*`, make these
 * selectors. In `:is()`, the class and each ancestor of the selector are
 * hidden from the fast paths of the browser, so the browser tests the rule on
 * each element when it calculates the style. The two forms match the same
 * elements and have the same specificity, because the specificity of `:is()`
 * is the specificity of its one argument.
 *
 * A `:is()` after a combinator, or after a compound, stays: `.b :is(.a *)`
 * also matches an element whose `.b` ancestor is in `.a`, and `.b .a *` does
 * not. A `:is()` with a list stays, and a `:is()` with no combinator gives no
 * gain.
 */
export function unwrapSelector(selector: string): string {
	let result = selector

	while (result.startsWith(':is(')) {
		const close = findClose(result, 3)

		if (close < 0) break

		const inner = result.slice(4, close)

		if (hasTopLevel(inner, /,/) || !hasTopLevel(inner, /[ >~+]/)) break

		const rest = result.slice(close + 1)

		// A `*` after a combinator and a simple selector after it give a compound, so the `*` can go.
		result =
			/[ >~+]\*$/.test(inner) && /^[:[.#]/.test(rest) ? inner.slice(0, -1) + rest : inner + rest
	}

	return result
}

/**
 * Applies {@link unwrapSelector} to each selector of `css`, and returns the
 * stylesheet.
 *
 * A selector list is not forgiving: when the browser does not know one
 * selector, it drops the rule. In `:is()`, the browser dropped only that
 * selector. Thus a rule whose selectors change becomes one rule for each
 * selector, and an unknown selector drops only its own rule. The rules are
 * next to each other and have the same declarations, so the cascade does not
 * change.
 */
export function unwrapSelectors(css: string): string {
	const root = postcss.parse(css)

	root.walkRules((rule) => {
		const { selectors } = rule

		const unwrapped = selectors.map(unwrapSelector)

		if (unwrapped.every((selector, index) => selector === selectors[index])) return

		const before = rule.raws.before

		const copies = unwrapped.map((selector) => rule.cloneBefore({ selector }))

		// An insert at the start of a container changes the spaces before the
		// nodes. Each copy gets the spaces of the rule, so a minified stylesheet
		// stays minified.
		for (const copy of copies) copy.raws.before = before

		rule.remove()
	})

	return root.toString()
}
