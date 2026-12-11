import { afterEach, describe, expect, it } from 'vitest'
import { STYLED } from '../../../scripts/docs/probes.ts'

/** The value of a browser expression in the document of the test. */
const evaluate = (expression: string): unknown => new Function(`return ${expression}`)()

/** Adds a stylesheet link with a precedence and a loaded sheet to the head. */
function addLoadedStylesheet(href: string): void {
	const link = document.createElement('link')

	link.rel = 'stylesheet'

	link.href = href

	link.dataset.precedence = 'default'

	Object.defineProperty(link, 'sheet', { value: {} })

	document.head.append(link)
}

describe('STYLED', () => {
	afterEach(() => {
		for (const link of document.head.querySelectorAll('link')) link.remove()
	})

	// The critical stylesheet loads before the first paint, and before the hydration.
	it('is false with only the critical stylesheet of the page', () => {
		addLoadedStylesheet('/assets/critical-0123456789abcdef.css')

		expect(evaluate(STYLED)).toBe(false)
	})

	it('is true when the full stylesheet loaded', () => {
		addLoadedStylesheet('/assets/critical-0123456789abcdef.css')

		addLoadedStylesheet('/assets/app-0123.css')

		expect(evaluate(STYLED)).toBe(true)
	})
})
