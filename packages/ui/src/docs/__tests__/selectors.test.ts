// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { unwrapSelector, unwrapSelectors } from '../plugin/selectors.ts'

describe('unwrapSelector', () => {
	it.each([
		[':is(.a > *)', '.a > *'],
		[':is(.a *)', '.a *'],
		[':is(.a>*):hover', '.a>:hover'],
		[':is(.a>*)[data-slot=icon]', '.a>[data-slot=icon]'],
		[':is(.a *)::after', '.a ::after'],
		[':is(.a>*)>svg', '.a>*>svg'],
		[':is(.a~.b):not(:first-child)', '.a~.b:not(:first-child)'],
		[':is(:where(.group):hover .a)', ':where(.group):hover .a'],
		[':is(:is(:where(.group)[open] .a)>*)', ':where(.group)[open] .a>*'],
		[':is(.dark\\:a:where(.dark, .dark *)>*)', '.dark\\:a:where(.dark, .dark *)>*'],
		[':is(.a .b\\*):hover', '.a .b\\*:hover'],
		// A quoted parenthesis or comma is part of the attribute value.
		[':is(.a [title=")"] *)', '.a [title=")"] *'],
		[":is(.a [title='x, y'] *)", ".a [title='x, y'] *"],
	])('unwraps %s', (selector, unwrapped) => {
		expect(unwrapSelector(selector)).toBe(unwrapped)
	})

	it.each([
		// A list in `:is()`.
		':is(.a, .b *)',
		// No combinator, so no gain.
		':is(.a):hover',
		// An escaped space is part of the class name.
		':is(.a\\ b)',
		// A `:is()` after a combinator or a compound can match an ancestor that the plain form misses.
		'.b :is(.a *)',
		'.b:is(.a *)',
		':where(.g)[open] :is(:where(.g)[open] .a)',
	])('keeps %s', (selector) => {
		expect(unwrapSelector(selector)).toBe(selector)
	})
})

describe('unwrapSelectors', () => {
	it('changes only the selectors that it unwraps', () => {
		const css =
			'.a{color:red}:is(.b>*){color:blue}@media (hover:hover){:is(.c *):hover{color:green}}'

		expect(unwrapSelectors(css)).toBe(
			'.a{color:red}.b>*{color:blue}@media (hover:hover){.c :hover{color:green}}',
		)
	})

	// A plain selector list is not forgiving, so a selector that a browser does
	// not know must not drop its neighbors.
	it('gives each selector of a list its own rule when one of them changes', () => {
		expect(unwrapSelectors('.a,:is(.b>*){color:red}')).toBe('.a{color:red}.b>*{color:red}')
	})

	it('keeps a list where no selector changes', () => {
		expect(unwrapSelectors('.a,:is(.b){color:red}')).toBe('.a,:is(.b){color:red}')
	})
})
