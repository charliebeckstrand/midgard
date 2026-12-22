import { describe, expect, it } from 'vitest'
import { prepareCapture } from '../../modules/chart/engine/chart-export'
import { attach } from '../helpers'

/** Gives `element` a fixed border box, since jsdom measures each box as empty. */
function sized(element: Element, left: number, top: number, width: number, height: number) {
	const rect = DOMRect.fromRect({ x: left, y: top, width, height })

	Object.defineProperty(element, 'getBoundingClientRect', { value: () => rect })
}

/** A chart root of 320 × 200 with a legend, and a plot that holds `drawing` when set. */
function chart(drawing?: { width: number; height: number; left?: number }): HTMLElement {
	const root = document.createElement('div')

	root.innerHTML =
		'<div data-slot="chart-legend"><span>Revenue</span></div>' +
		`<div data-slot="chart-plot">${drawing ? '<svg></svg>' : ''}</div>`

	attach(root)

	sized(root, 0, 0, 320, 200)

	const svg = root.querySelector('svg')

	if (svg && drawing) sized(svg, drawing.left ?? 20, 30, drawing.width, drawing.height)

	return root
}

/**
 * An export without the legend crops to the drawing. The browser suite
 * measures a real chart. These cases hold the fallback, where no drawing gives
 * a box, so the capture keeps the whole root.
 */
describe('prepareCapture crop without the legend', () => {
	it('crops to the drawing that the plot holds', () => {
		expect(prepareCapture(chart({ width: 100, height: 50 }), false).box).toEqual({
			x: 20,
			y: 30,
			width: 100,
			height: 50,
		})
	})

	it('keeps the full root when the drawing has no size', () => {
		const capture = prepareCapture(chart({ width: 0, height: 50 }), false)

		expect(capture.box).toEqual({ x: 0, y: 0, width: 320, height: 200 })

		// The legend stays as an empty, hidden box, so the clone keeps its layout.
		const legend = capture.clone.querySelector<HTMLElement>('[data-slot="chart-legend"]')

		expect(legend?.childElementCount).toBe(0)

		expect(legend?.style.visibility).toBe('hidden')
	})

	it('keeps the full root when the drawing lies outside it', () => {
		const capture = prepareCapture(chart({ width: 100, height: 50, left: 400 }), false)

		expect(capture.box).toEqual({ x: 0, y: 0, width: 320, height: 200 })
	})

	it('keeps the full root when the plot holds no drawing', () => {
		expect(prepareCapture(chart(), false).box).toEqual({ x: 0, y: 0, width: 320, height: 200 })
	})
})

describe('prepareCapture buttons', () => {
	it.for([{ includeLegend: true }, { includeLegend: false }])(
		'leaves the buttons of the chart out with includeLegend $includeLegend',
		({ includeLegend }) => {
			const root = chart({ width: 100, height: 50 })

			root.insertAdjacentHTML(
				'beforeend',
				'<div data-slot="chart-actions"><button>View data</button></div>' +
					'<div data-slot="chart-menu-button"><button>More</button></div>',
			)

			const { clone } = prepareCapture(root, includeLegend)

			expect(clone.querySelector('button')).toBeNull()

			expect(root.querySelectorAll('button')).toHaveLength(2)
		},
	)
})

describe('prepareCapture root margin', () => {
	it('drops the margin of the root, so the clone starts at the origin of the box', () => {
		const root = chart()

		root.style.margin = '24px auto'

		const { clone } = prepareCapture(root, true)

		for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
			expect(clone.style[`margin${side}`]).toMatch(/^0(px)?$/)
		}
	})
})
