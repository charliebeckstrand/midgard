import postcss from 'postcss'

// Node runs this file in a worker of `writeCriticalCss` with the types
// removed (`styles-worker.ts`), so it uses only the TypeScript syntax that
// Node can remove.

// The quotes of a string in a selector.
const QUOTES = new Set(['"', "'"])

// The change of depth at each parenthesis and bracket.
const DEPTH_STEP: Readonly<Record<string, number>> = { '(': 1, '[': 1, ')': -1, ']': -1 }

/**
 * Gives each character of `selector` from `start` to `visit`, with the depth
 * of the parentheses and brackets around it, until `visit` returns `true`.
 * Returns the index of that character, or -1. An escaped character and the
 * text of a quoted string do not go to `visit`, so a `(` in a class name or
 * in an attribute value does not count.
 */
function findChar(
	selector: string,
	start: number,
	visit: (char: string, depth: number) => boolean,
): number {
	let depth = 0

	let quote = ''

	for (let index = start; index < selector.length; index++) {
		const char = selector[index] ?? ''

		if (char === '\\') {
			index++

			continue
		}

		if (quote) {
			if (char === quote) quote = ''

			continue
		}

		if (QUOTES.has(char)) {
			quote = char

			continue
		}

		depth += DEPTH_STEP[char] ?? 0

		if (visit(char, depth)) return index
	}

	return -1
}

/** Tells if `selector` holds a character that `chars` matches outside each parenthesis and bracket. */
function hasTopLevel(selector: string, chars: RegExp): boolean {
	return findChar(selector, 0, (char, depth) => depth === 0 && chars.test(char)) >= 0
}

/**
 * Removes the `:is()` at the start of `selector` when it holds one complex
 * selector, such as `:is(.a > *):hover` to `.a > :hover`. It repeats while a
 * new `:is()` comes to the start.
 *
 * The variants of Tailwind, such as `*:`, `**:`, and `group-*`, make these
 * selectors. The fast paths of the browser cannot see the class and the
 * ancestors in `:is()`. Thus the browser tests the rule on each element when
 * it calculates the style. The two forms match the same elements. They have
 * the same specificity, because `:is()` takes the specificity of its argument.
 *
 * A `:is()` after a combinator or after a compound stays. `.b :is(.a *)` also
 * matches an element whose `.b` ancestor is in `.a`, but `.b .a *` does not.
 * A `:is()` with a list stays. A `:is()` with no combinator gives no gain.
 */
export function unwrapSelector(selector: string): string {
	let result = selector

	while (result.startsWith(':is(')) {
		// The parenthesis that closes the `:is(` at the start.
		const close = findChar(result, 3, (char, depth) => char === ')' && depth === 0)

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
 * A selector list is not forgiving. When the browser does not know one
 * selector, it drops the rule. In `:is()`, the browser dropped only that
 * selector. Thus a rule whose selectors change becomes one rule for each
 * selector, and an unknown selector drops only its own rule. The rules are
 * next to each other and have the same declarations. Thus the cascade does
 * not change.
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
