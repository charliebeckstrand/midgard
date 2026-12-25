import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { MinBreakpoint } from '../../src/utilities/responsive.ts'
import { BREAKPOINT_WIDTHS, SIZE_CLASSES } from '../../src/utilities/responsive.ts'

const STYLESHEET = fileURLToPath(new URL('../../styles/tailwind.css', import.meta.url))

/** An `@source inline(...)` rule, with its pattern. */
const SOURCE_INLINE = /@source\s+inline\('([^']+)'\);/g

/** The breakpoints that a class prefix names, in ascending order. */
export const MIN_BREAKPOINTS = Object.keys(BREAKPOINT_WIDTHS) as MinBreakpoint[]

/**
 * The breakpoints that the defaults of `ui` name. A default names size classes,
 * not breakpoints (`mobile-first-boundary.test.ts`), so these are the
 * breakpoints of `SIZE_CLASSES`.
 */
export const DEFAULT_BREAKPOINTS: readonly MinBreakpoint[] = MIN_BREAKPOINTS.filter((breakpoint) =>
	Object.values<string>(SIZE_CLASSES).includes(breakpoint),
)

/** The parts of `text` between its commas, other than a comma inside brackets. */
function splitList(text: string): string[] {
	const parts = ['']

	let depth = 0

	for (const char of text) {
		if ('([{'.includes(char)) depth++
		else if (')]}'.includes(char)) depth--

		if (char === ',' && depth === 0) parts.push('')
		else parts[parts.length - 1] += char
	}

	return parts
}

/** Each class that a pattern of `@source inline(...)` gives, as Tailwind expands its braces. */
export function expandPattern(pattern: string): string[] {
	const open = pattern.indexOf('{')

	if (open === -1) return [pattern]

	let close = open

	for (let depth = 0; close < pattern.length; close++) {
		if (pattern[close] === '{') depth++
		else if (pattern[close] === '}' && --depth === 0) break
	}

	const tails = expandPattern(pattern.slice(close + 1))

	return splitList(pattern.slice(open + 1, close))
		.flatMap(expandPattern)
		.flatMap((part) => tails.map((tail) => pattern.slice(0, open) + part + tail))
}

/**
 * The classes that `ui/tailwind.css` builds at each breakpoint with
 * `@source inline(...)`, without the prefix. A recipe puts the prefix on such a
 * class at run time, and the class with no prefix is a literal in the source
 * (`responsive-variants-boundary.test.ts`).
 */
export function inlineBreakpointClasses(): string[] {
	const classes = [...readFileSync(STYLESHEET, 'utf8').matchAll(SOURCE_INLINE)].flatMap((match) =>
		expandPattern(match[1] ?? ''),
	)

	return [...new Set(classes.map((name) => name.slice(name.indexOf(':') + 1)))]
}
