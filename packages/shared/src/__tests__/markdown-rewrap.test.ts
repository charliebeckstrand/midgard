import { describe, expect, it } from 'vitest'
import { rewrapMarkdown } from '../../scripts/markdown/rewrap'

// `scripts/markdown/rewrap.ts` puts each sentence of a Markdown file on its own
// line. CommonMark renders a single newline as a space, so the script must not
// change a block: a line that it writes must not open a list, a heading, a
// quote, or a numbered clause of a rule document.

describe('rewrapMarkdown', () => {
	it('puts each sentence of a paragraph on its own line', () => {
		expect(rewrapMarkdown('One. Two! Three? Four.\n')).toBe('One.\nTwo!\nThree?\nFour.\n')
	})

	it('joins a sentence that the source breaks over lines', () => {
		expect(rewrapMarkdown('One sentence\nover two lines. Two.\n')).toBe(
			'One sentence over two lines.\nTwo.\n',
		)
	})

	it('indents each line after the first line of a list item to its content', () => {
		expect(rewrapMarkdown('- One. Two.\n10. Three. Four.\n')).toBe(
			'- One.\n  Two.\n10. Three.\n    Four.\n',
		)
	})

	it('keeps the marker of a quote on each line', () => {
		expect(rewrapMarkdown('> One. Two.\n>\n> - Three. Four.\n')).toBe(
			'> One.\n> Two.\n>\n> - Three.\n>   Four.\n',
		)
	})

	it('does not change a heading, a table row, a code block, or front matter', () => {
		const source = [
			'---',
			'description: One. Two.',
			'---',
			'',
			'## 1. One. Two.',
			'',
			'| One. Two. | Three. |',
			'',
			'```ts',
			'// One. Two.',
			'```',
			'',
		].join('\n')

		expect(rewrapMarkdown(source)).toBe(source)
	})

	it('does not split in a code span, in a link, or after an abbreviation', () => {
		const source = 'Run `a. B` and see [One. Two](x.md), e.g. This one.\n'

		expect(rewrapMarkdown(source)).toBe(source)
	})

	it('does not open a line with a block marker or a number', () => {
		const source = 'Use one. 1.2 is a clause. - is a dash. # is a hash.\n'

		expect(rewrapMarkdown(source)).toBe(source)
	})

	it('splits after a closing mark of emphasis or a parenthesis', () => {
		expect(rewrapMarkdown('**Bold one.** Two. (Three.) Four.\n')).toBe(
			'**Bold one.**\nTwo.\n(Three.)\nFour.\n',
		)
	})

	it('keeps a hard break and the heading of an underline', () => {
		const source = 'One. Two.\\\nThree.\n\nTitle. Two.\n===\n'

		expect(rewrapMarkdown(source)).toBe('One.\nTwo.\\\nThree.\n\nTitle. Two.\n===\n')
	})

	it('keeps a hard break of two spaces', () => {
		expect(rewrapMarkdown('One. Line one  \nline two.\n')).toBe('One.\nLine one  \nline two.\n')
	})

	it('keeps a heading with an underline of one or two characters', () => {
		const source = 'Title. Two\n--\n\nTitle. Two\n=\n'

		expect(rewrapMarkdown(source)).toBe(source)
	})

	it('keeps each line of an indented block after a blank line', () => {
		const source = 'Text.\n\n    const a = 1\n    const b = 2\n    const c = 3\n'

		expect(rewrapMarkdown(source)).toBe(source)
	})

	it('gives the same text when it runs on its own output', () => {
		const once = rewrapMarkdown('- One. Two\n  three. Four.\n\n> Five. Six.\n')

		expect(rewrapMarkdown(once)).toBe(once)
	})
})
