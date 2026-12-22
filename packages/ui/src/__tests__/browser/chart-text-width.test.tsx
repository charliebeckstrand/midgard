import { describe, expect, it, vi } from 'vitest'
import type { ChartTextStyle } from '../../modules/chart/engine/chart-text-width'
import { TICK_TEXT_STYLE } from '../../modules/chart/engine/chart-text-width'
import { LEAD_STYLE, TAIL_STYLE } from '../../modules/chart/engine/use-chart-reference-label-width'
import { useChartTextWidth } from '../../modules/chart/engine/use-chart-text-width'
import { CALLOUT_TEXT_STYLE } from '../../modules/chart/sector-chart/sector-chart-callouts'
import { textExtent } from '../../utilities/text-extent'
import { act, getAllSlots, getSlot, present, renderUI, waitFor } from '../helpers'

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
	letterSpacing,
	style = { className: 'text-sm', face: 'sm' },
	hidden = false,
	texts = TEXTS,
	onRender,
}: {
	font?: string
	style?: ChartTextStyle
	hidden?: boolean
	texts?: readonly string[]
	letterSpacing?: string
	onRender?: (widths: number[]) => void
}) {
	const { width, hostRef } = useChartTextWidth(texts, style, 1)

	onRender?.(texts.map(width))

	return (
		<div
			ref={hostRef}
			style={{ fontFamily: font, letterSpacing, display: hidden ? 'none' : undefined }}
		>
			<output data-slot="probe-widths">{texts.map(width).join(',')}</output>
		</div>
	)
}

/** The text of the check of the table against the DOM. */
const AGREEMENT = 'AVATAR Wave 0123456789 Toyo fiyj'

const widths = (container: HTMLElement) =>
	(getSlot(container, 'probe-widths').textContent ?? '').split(',').map(Number)

/** The host of the probe text. */
const getHost = (container: HTMLElement) =>
	present(getSlot(container, 'probe-widths').parentElement, 'host')

/**
 * Makes a resize observer now. `read` observes a hidden host with it, and gives
 * the result of `read` in the delivery that first finds the host shown.
 */
function onShow() {
	let deliver = () => {}

	const observer = new ResizeObserver(() => deliver())

	return {
		read: <T,>(host: Element, read: () => T) =>
			new Promise<T>((resolve) => {
				deliver = () => {
					if (host.getBoundingClientRect().width === 0) return

					observer.disconnect()

					resolve(read())
				}

				observer.observe(host)
			}),
	}
}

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
	// The font joins `ffi` into one glyph. A ligature of three letters kerns as one glyph,
	// which a table of letter pairs cannot give.
	'Traffic',
	'fff ttt',
	// The browser composes `e` and a combining acute into `é`.
	'Cafe\u0301',
]

/** Reads `node` from a text in `className`, in the font of ui, while the text is in the DOM. */
function readText<T>(text: string, className: string, read: (node: SVGTextElement) => T): T {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')

	const node = document.createElementNS('http://www.w3.org/2000/svg', 'text')

	node.setAttribute('class', className)

	node.textContent = text

	svg.append(node)

	document.body.append(svg)

	try {
		return read(node)
	} finally {
		svg.remove()
	}
}

/** The length of `text` that the DOM draws in `className`, in the font of ui. */
const drawnLength = (text: string, className: string) =>
	readText(text, className, (node) => node.getComputedTextLength())

const STYLES = [
	['tick', TICK_TEXT_STYLE],
	['callout', CALLOUT_TEXT_STYLE],
	['reference lead', LEAD_STYLE],
	['reference tail', TAIL_STYLE],
] as const

describe('the table of text widths (real browser)', () => {
	it.each(STYLES)(
		'gives the length that the DOM draws for a %s label',
		(_, { className, face }) => {
			for (const label of LABELS) {
				const table = textExtent(label, face)?.advance ?? 0

				expect(Math.abs(drawnLength(label, className) - table), label).toBeLessThanOrEqual(ROUNDING)
			}
		},
	)

	// With font hinting, as a Linux screen can set, the browser otherwise
	// rounds each advance to a whole pixel, and the table does not agree.
	it.each(STYLES)('draws a %s label at the precision of the font', (_, { className }) => {
		const rendering = readText('Jan', className, (node) => getComputedStyle(node).textRendering)

		expect(rendering.toLowerCase()).toBe('geometricprecision')
	})
})

describe('useChartTextWidth (real browser)', () => {
	it('gives the widths of the table from the first render in the font of ui', () => {
		const renders: number[][] = []

		renderUI(
			<Probe
				font="var(--font-sans)"
				style={TICK_TEXT_STYLE}
				onRender={(widths) => renders.push(widths)}
			/>,
		)

		const table = TEXTS.map((text) => textExtent(text, TICK_TEXT_STYLE.face)?.width)

		// The check of the table runs in a layout effect, which renders again
		// before the render returns. The check agrees, so no render changes a width.
		expect(renders.length).toBeGreaterThan(1)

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

	it('checks the table again after a stylesheet loads, while it draws from the table', async () => {
		const style: ChartTextStyle = {
			className: `table-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const { container } = renderUI(<Probe font="var(--font-sans)" style={style} />)

		const table = TEXTS.map((text) => textExtent(text, 'sm')?.width)

		expect(widths(container)).toEqual(table)

		const sheet = document.createElement('link')

		sheet.rel = 'stylesheet'

		sheet.href = 'data:text/css,.table-face{font-size:40px}'

		document.head.append(sheet)

		try {
			await waitFor(() => expect(widths(container)[0]).toBeGreaterThan((table[0] ?? 0) * 2))
		} finally {
			sheet.remove()
		}
	})

	it('checks the table for each font that a host passes down', () => {
		const style: ChartTextStyle = {
			className: `host-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const table = TEXTS.map((text) => textExtent(text, 'sm')?.width)

		const { container } = renderUI(
			<>
				<Probe font="var(--font-sans)" style={style} />
				<Probe font="monospace" style={style} />
			</>,
		)

		const [sans, mono] = getAllSlots(container, 'probe-widths').map((output) =>
			(output.textContent ?? '').split(',').map(Number),
		)

		expect(sans).toEqual(table)

		// The second host draws in another font, so its check does not agree.
		expect(mono).not.toEqual(table)
	})

	it('checks the table again for a host that spaces its letters', () => {
		const style: ChartTextStyle = {
			className: `tracking-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const table = TEXTS.map((text) => textExtent(text, 'sm')?.width ?? 0)

		const { container } = renderUI(
			<>
				<Probe font="var(--font-sans)" style={style} />
				<Probe font="var(--font-sans)" letterSpacing="0.1em" style={style} />
			</>,
		)

		const [plain, spaced] = getAllSlots(container, 'probe-widths').map((output) =>
			(output.textContent ?? '').split(',').map(Number),
		)

		expect(plain).toEqual(table)

		// The spaced host draws each label wider than the table, so it measures in the DOM.
		expect(spaced?.[0]).toBeGreaterThan(table[0] ?? 0)
	})

	it('keeps no check from a host with no layout', () => {
		const style: ChartTextStyle = {
			className: `hidden-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const table = TEXTS.map((text) => textExtent(text, 'sm')?.width)

		// A hidden host draws no text, so its check proves nothing.
		renderUI(<Probe font="var(--font-sans)" style={style} hidden />)

		const renders: number[][] = []

		renderUI(
			<Probe font="var(--font-sans)" style={style} onRender={(next) => renders.push(next)} />,
		)

		for (const next of renders) expect(next).toEqual(table)
	})

	it.each([
		['text that the table does not hold', 'var(--font-sans)', ['東京 🚚', '大阪 🚢']],
		['text in another font', 'monospace', TEXTS],
	])('measures %s when its hidden host shows', async (_, font, texts) => {
		const style: ChartTextStyle = {
			className: `shown-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		// The width that a host with a layout gives.
		const shown = renderUI(<Probe font={font} style={style} texts={texts} />)

		const measured = widths(shown.container)

		const { container, rerender } = renderUI(
			<Probe font={font} style={style} texts={texts} hidden />,
		)

		// A hidden host gives no measure, and a zero is not a width.
		for (const width of widths(container)) expect(width).toBeGreaterThan(0)

		// An observer made after the one of the hook reads the DOM that the frame paints.
		const painted = onShow().read(getHost(container), () => widths(container))

		rerender(<Probe font={font} style={style} texts={texts} />)

		expect(await painted).toEqual(measured)
	})

	it('measures again after a font that loads as the host shows', async () => {
		const style: ChartTextStyle = {
			className: `race-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const texts = ['東京 🚚', '大阪 🚢']

		// Observers run in the order of their making, so this load ends before the hook measures.
		const showing = onShow()

		const { container, rerender } = renderUI(
			<Probe font="var(--font-sans)" style={style} texts={texts} hidden />,
		)

		const loaded = showing.read(getHost(container), () =>
			document.fonts.dispatchEvent(new Event('loadingdone')),
		)

		rerender(<Probe font="var(--font-sans)" style={style} texts={texts} />)

		await loaded

		// The estimate is 1 px for each character.
		await waitFor(() => expect(widths(container)[0]).toBeGreaterThan(20))
	})

	it('drops the widths of the font before a load that ends as the host shows', async () => {
		const style: ChartTextStyle = {
			className: `stale-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const [first, second] = TEXTS

		const showing = onShow()

		const { container, rerender } = renderUI(<Probe style={style} texts={[first]} />)

		const [monospace] = widths(container)

		// The new label waits for a measure, so the hook watches the hidden host.
		rerender(<Probe style={style} texts={[first, second]} hidden />)

		const loaded = showing.read(getHost(container), () =>
			document.fonts.dispatchEvent(new Event('loadingdone')),
		)

		// The wider letters stand for the loaded font: the table does not agree with them.
		rerender(<Probe letterSpacing="0.2em" style={style} texts={[first, second]} />)

		await loaded

		await waitFor(() => expect(widths(container)[1]).toBeGreaterThan(second.length * 2))

		expect(widths(container)[0]).toBeGreaterThan(monospace ?? 0)
	})

	it('keeps a check from a font load for that load only', () => {
		const style: ChartTextStyle = {
			className: `loading-face ${TICK_TEXT_STYLE.className}`,
			face: 'sm',
		}

		const status = vi.spyOn(document.fonts, 'status', 'get').mockReturnValue('loaded')

		const ready = vi
			.spyOn(document.fonts, 'ready', 'get')
			.mockReturnValue(new Promise<FontFaceSet>(() => {}))

		const probe = vi.spyOn(SVGTextContentElement.prototype, 'getComputedTextLength')

		const checks = () =>
			(probe.mock.contexts as SVGTextContentElement[]).filter(
				(node) => node.textContent === AGREEMENT,
			).length

		renderUI(<Probe font="var(--font-sans)" style={style} />).unmount()

		expect(checks()).toBe(1)

		// A load that starts can change the length of the text, so a check from before it does not hold.
		status.mockReturnValue('loading')

		renderUI(<Probe font="var(--font-sans)" style={style} />).unmount()

		expect(checks()).toBe(2)

		// An instance that mounts in the same load takes the check of that load.
		renderUI(<Probe font="var(--font-sans)" style={style} />).unmount()

		expect(checks()).toBe(2)

		// A new load checks again.
		ready.mockReturnValue(new Promise<FontFaceSet>(() => {}))

		renderUI(<Probe font="var(--font-sans)" style={style} />).unmount()

		expect(checks()).toBe(3)

		// So does the first instance after the load ends, with no instance mounted to hear the end.
		status.mockReturnValue('loaded')

		renderUI(<Probe font="var(--font-sans)" style={style} />)

		expect(checks()).toBe(4)
	})
})
