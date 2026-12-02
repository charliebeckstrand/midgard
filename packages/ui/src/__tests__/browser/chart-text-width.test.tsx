import { describe, expect, it } from 'vitest'
import { type ChartTextStyle, TICK_TEXT_STYLE } from '../../modules/chart/engine/chart-text-width'
import { LEAD_STYLE, TAIL_STYLE } from '../../modules/chart/engine/use-chart-reference-label-width'
import { useChartTextWidth } from '../../modules/chart/engine/use-chart-text-width'
import { CALLOUT_TEXT_STYLE } from '../../modules/chart/sector-chart/sector-chart-callouts'
import { textExtent } from '../../utilities/text-extent'
import { act, getSlot, renderUI, waitFor } from '../helpers'

/**
 * `useChartTextWidth` gives the width that a label renders at. In the font of
 * ui, the table of text widths gives it with no DOM, so the server and the
 * first client render agree with the drawn text. In another font, the hook
 * measures the text in the DOM. It measures again when a web font or a
 * stylesheet finishes loading, because each can change every width.
 *
 * Rides the real browser because the claim is a computed one: jsdom has no
 * text layout.
 */
const TEXTS = ['Organic search 42%', 'Direct 26%'] as const

function Probe({
	font = 'monospace',
	style = { className: 'text-sm', face: 'sm' },
	onRender,
}: {
	font?: string
	style?: ChartTextStyle
	onRender?: (widths: number[]) => void
}) {
	const { width, hostRef } = useChartTextWidth(TEXTS, style, 1)

	onRender?.(TEXTS.map(width))

	return (
		<div ref={hostRef} style={{ fontFamily: font }}>
			<output data-slot="probe-widths">{TEXTS.map(width).join(',')}</output>
		</div>
	)
}

const widths = (container: HTMLElement) =>
	(getSlot(container, 'probe-widths').textContent ?? '').split(',').map(Number)

/**
 * The browser rounds each advance, so the length of a text in the DOM differs
 * from the table by a few hundredths of a pixel.
 */
const ROUNDING = 0.05

/** The labels that each face of a chart is checked with. */
const LABELS = [
	'Jan',
	'May',
	'Wednesday',
	'1,234.5',
	'−12%',
	'AVATAR',
	'Taxes 2026',
	'Café',
	'fifty',
]

/** The length of `text` that the DOM draws in `className`, in the font of ui. */
function drawnLength(text: string, className: string): number {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')

	const node = document.createElementNS('http://www.w3.org/2000/svg', 'text')

	node.setAttribute('class', className)

	node.textContent = text

	svg.append(node)

	document.body.append(svg)

	try {
		return node.getComputedTextLength()
	} finally {
		svg.remove()
	}
}

describe('the table of text widths (real browser)', () => {
	it.each([
		['tick', TICK_TEXT_STYLE],
		['callout', CALLOUT_TEXT_STYLE],
		['reference lead', LEAD_STYLE],
		['reference tail', TAIL_STYLE],
	] as const)('gives the length that the DOM draws for a %s label', (_, { className, face }) => {
		for (const label of LABELS) {
			const table = textExtent(label, face)?.advance ?? 0

			expect(Math.abs(drawnLength(label, className) - table), label).toBeLessThanOrEqual(ROUNDING)
		}
	})
})

describe('useChartTextWidth (real browser)', () => {
	it('gives the widths of the table from the first render in the font of ui', async () => {
		const renders: number[][] = []

		renderUI(
			<Probe
				font="var(--font-sans)"
				style={TICK_TEXT_STYLE}
				onRender={(widths) => renders.push(widths)}
			/>,
		)

		const table = TEXTS.map((text) => textExtent(text, TICK_TEXT_STYLE.face)?.width)

		// The check of the table runs in a layout effect. It agrees, so no render
		// after the first one changes a width.
		await waitFor(() => expect(renders.length).toBeGreaterThan(0))

		for (const widths of renders) expect(widths).toEqual(table)
	})

	it('measures the rendered width in place of the estimate', async () => {
		const { container } = renderUI(<Probe />)

		// The estimate is 1 px for each character, far under any rendered glyph.
		await waitFor(() => {
			const [organic = 0, direct = 0] = widths(container)

			expect(organic).toBeGreaterThan(TEXTS[0].length * 5)

			expect(direct).toBeGreaterThan(TEXTS[1].length * 5)
		})
	})

	it('measures again after a font loads', async () => {
		const { container, rerender } = renderUI(<Probe />)

		await waitFor(() => expect(widths(container)[0]).toBeGreaterThan(TEXTS[0].length))

		const [monospace] = widths(container)

		// A font change alone does not measure again, because the texts did not change.
		// The new font is the font of ui, which the setup loads before each file. A
		// second generic family, such as `serif`, can map to a face of the same
		// width as `monospace` on a host with few fonts, and the case then fails.
		rerender(<Probe font='"Google Sans Flex"' />)

		expect(widths(container)[0]).toBe(monospace)

		// A finished font load does.
		act(() => {
			document.fonts.dispatchEvent(new Event('loadingdone'))
		})

		await waitFor(() => expect(widths(container)[0]).not.toBe(monospace))
	})

	it('measures again after a stylesheet loads', async () => {
		const { container } = renderUI(<Probe style={{ className: 'probe-face', face: 'sm' }} />)

		await waitFor(() => expect(widths(container)[0]).toBeGreaterThan(TEXTS[0].length))

		const [unstyled = 0] = widths(container)

		// The stylesheet that sets the class loads after the first measure, as the
		// full stylesheet of a prerendered page loads after hydration.
		const sheet = document.createElement('link')

		sheet.rel = 'stylesheet'

		sheet.href = 'data:text/css,.probe-face{font-size:40px}'

		document.head.append(sheet)

		try {
			await waitFor(() => expect(widths(container)[0]).toBeGreaterThan(unstyled * 2))
		} finally {
			sheet.remove()
		}
	})
})
