import { describe, expect, it } from 'vitest'
import type { CodeBlockProps } from '../../../components/code'
import { CodeBlock, primeCodeBlock } from '../../../components/code'
import { allBySlot, getSlot, present, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The line numbers and the bands of a code block. Each one is a layer of its
 * own beside the Shiki markup, so only the layout keeps it on its code line.
 * The primed markup has the shape of the Shiki output, so no worker runs.
 */

const LINES = [
	'const first = 1',
	`const second = '${'wide '.repeat(60)}'`,
	'const third = 3',
	'last()',
]

/** Renders a narrow block of `LINES`, whose second line overflows it. */
function renderLines(props: Omit<CodeBlockProps, 'code'>, dir: 'ltr' | 'rtl' = 'ltr') {
	const code = LINES.join('\n')

	const lines = LINES.map((line) => `<span class="line"><span>${line}</span></span>`).join('\n')

	primeCodeBlock({
		code,
		bg: '#0d1117',
		type: 'dark',
		html: `<pre class="shiki" style="background-color:#0d1117;color:#e6edf3" tabindex="-1"><code>${lines}</code></pre>`,
	})

	const { container } = renderUI(
		<div dir={dir} style={{ width: 320 }}>
			<CodeBlock code={code} {...props} />
		</div>,
	)

	const block = getSlot(container, 'code-block')

	return {
		block,
		scroller: present(block.querySelector<HTMLElement>(':scope > [dir="ltr"]'), 'the scroll box'),
		rows: [...block.querySelectorAll<HTMLElement>('.line')].map((line) =>
			line.getBoundingClientRect(),
		),
	}
}

/** The box of the text of line `index` in the column of the numbers. */
function numberBox(column: HTMLElement, index: number) {
	const text = column.firstChild

	if (!(text instanceof Text)) throw new Error('expected the numbers to be one text node')

	const range = document.createRange()

	range.setStart(text, index * 2)

	range.setEnd(text, index * 2 + 1)

	return range.getBoundingClientRect()
}

describe('the lines of a code block (real browser)', () => {
	it.each(['xs', 'md', 'xl'] as const)(
		'puts each number and each band on its line (%s)',
		(size) => {
			const { block, rows } = renderLines({ size, lineNumbers: true, markedLines: [1, [3, 4]] })

			const column = getSlot(block, 'code-block-line-numbers')

			for (const [index, row] of rows.entries()) {
				expect(numberBox(column, index).top).toBeNear(row.top, PIXEL)
			}

			const [first, second] = allBySlot(block, 'code-block-mark').map((band) =>
				band.getBoundingClientRect(),
			)

			const middle = (index: number) => {
				const row = rows[index]

				if (!row) throw new Error(`expected a row at ${index}`)

				return (row.top + row.bottom) / 2
			}

			expect(first?.top).toBeLessThan(middle(0))

			expect(first?.bottom).toBeGreaterThan(middle(0))

			expect(first?.bottom).toBeLessThan(middle(1))

			expect(second?.top).toBeGreaterThan(middle(1))

			expect(second?.top).toBeLessThan(middle(2))

			expect(second?.bottom).toBeGreaterThan(middle(3))
		},
	)

	it('keeps the numbers and the bands in place while the code scrolls', () => {
		const { block, scroller } = renderLines({ lineNumbers: true, markedLines: [2] })

		const [band] = allBySlot(block, 'code-block-mark')

		const parts = [getSlot(block, 'code-block-line-numbers'), present(band, 'the band')]

		const before = parts.map((part) => part.getBoundingClientRect().left)

		scroller.scrollLeft = 200

		expect(scroller.scrollLeft).toBe(200)

		expect(parts.map((part) => part.getBoundingClientRect().left)).toEqual(before)

		expect(parts[1]?.getBoundingClientRect().width).toBe(block.getBoundingClientRect().width)
	})

	it.each(['ltr', 'rtl'] as const)('puts the numbers at the left of the code (%s)', (dir) => {
		const { block, scroller } = renderLines({ lineNumbers: true }, dir)

		const numbers = getSlot(block, 'code-block-line-numbers')

		const column = numbers.getBoundingClientRect()

		// The inset is on the left of the numbers, and the scroll box gives the gap.
		const digit = numberBox(numbers, 0)

		expect(digit.right).toBeNear(column.right, PIXEL)

		expect(digit.left - column.left).toBeGreaterThan(PIXEL)

		expect(column.right).toBeLessThanOrEqual(scroller.getBoundingClientRect().left)

		expect(column.left).toBeGreaterThanOrEqual(block.getBoundingClientRect().left)
	})

	it('leaves the numbers and the text of the marks out of a selection', () => {
		const { block } = renderLines({ lineNumbers: true, markedLines: [2], copy: false })

		const selection = document.getSelection()

		selection?.selectAllChildren(block)

		expect(selection?.toString().trim()).toBe(LINES.join('\n'))
	})

	it('puts a band under the code, so the pointer reaches the text', () => {
		const { scroller, rows } = renderLines({ markedLines: [1] })

		const row = rows[0]

		if (!row) throw new Error('expected a first row')

		// The hit order is the paint order, so the top element is the code.
		const hit = document.elementFromPoint(row.left + 10, (row.top + row.bottom) / 2)

		expect(scroller).toContainElement(hit as HTMLElement | null)
	})

	it('shows the bands through the background that Shiki writes on the markup', () => {
		const { block } = renderLines({ markedLines: [1] })

		const pre = present(block.querySelector('pre.shiki'), 'the primed markup')

		expect(getComputedStyle(pre).backgroundColor).toBe('rgba(0, 0, 0, 0)')

		const [band] = allBySlot(block, 'code-block-mark')

		// The canvas and the bands have one level, so the later one paints on top.
		const canvas = present(block.querySelector('[data-canvas]'), 'the canvas layer')

		expect(canvas.compareDocumentPosition(present(band, 'the band'))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})
})
