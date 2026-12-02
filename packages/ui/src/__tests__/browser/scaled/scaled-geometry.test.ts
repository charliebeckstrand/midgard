import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

/**
 * Spike S4 (scratch, not for merge): a chart drawn with no measure. Each mark
 * coordinate is a percent of the plot box plus a pixel offset, in CSS geometry
 * on SVG elements, and a path scales in a `viewBox` with a non-scaling stroke.
 * The cases prove the CSS features in each engine.
 */
const NS = 'http://www.w3.org/2000/svg'

/** Plot boxes on each side of the bar cap: (10% − 4px) / 2 is under 24px at 300px, over at 900px. */
const WIDTHS = [300, 900]

const HEIGHT = 200

let host: HTMLDivElement | null = null

// The hit tests read points across the widest plot.
beforeAll(() => page.viewport(1000, 400))

afterEach(() => {
	host?.remove()
	host = null
})

function plot(width: number): SVGSVGElement {
	host = document.createElement('div')
	host.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${HEIGHT}px`
	const svg = document.createElementNS(NS, 'svg')
	svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible'
	host.append(svg)
	document.body.append(host)
	return svg
}

function add<K extends keyof SVGElementTagNameMap>(svg: SVGSVGElement, tag: K, style: string) {
	const el = document.createElementNS(NS, tag)
	el.setAttribute('style', style)
	svg.append(el)
	return el
}

function hits(el: Element, x: number, y: number): boolean {
	return document.elementFromPoint(x, y) === el
}

describe('CSS geometry on SVG', () => {
	it.each(WIDTHS)('places a bar with calc(), min(), and var() at %ipx', (width) => {
		const svg = plot(width)
		const bar = add(
			svg,
			'rect',
			'--th:min(24px, calc((10% - 4px) / 2));x:calc(18.75% - (2 * var(--th) + 4px) / 2 + 1 * (var(--th) + 4px));width:var(--th);y:25%;height:calc(50% + 4px);fill:black',
		)
		const th = Math.min(24, (0.1 * width - 4) / 2)
		const box = bar.getBBox()
		expect(box.width).toBeCloseTo(th, 1)

		expect(box.x).toBeCloseTo(0.1875 * width - (2 * th + 4) / 2 + th + 4, 1)

		expect(box.y).toBeCloseTo(0.25 * HEIGHT, 1)

		expect(box.height).toBeCloseTo(0.5 * HEIGHT + 4, 1)
	})

	it('rounds the data end with rx and cuts the base corners with clip-path', () => {
		const svg = plot(900)
		const bar = add(
			svg,
			'rect',
			'x:100px;width:24px;y:50px;height:calc(50% + 4px);rx:4px;clip-path:inset(0 0 4px 0);fill:black',
		)
		const r = svg.getBoundingClientRect()
		// The middle of the bar hits.
		expect(hits(bar, r.left + 112, r.top + 100)).toBe(true)

		// The rounded top corner does not.
		expect(hits(bar, r.left + 100.5, r.top + 50.5)).toBe(false)

		// The square base corner (just above the cut) does.
		expect(hits(bar, r.left + 100.5, r.top + 148.5)).toBe(true)

		// The 4px past the base are cut.
		expect(hits(bar, r.left + 112, r.top + 152)).toBe(false)
	})

	it.each(WIDTHS)('places a disc with cx and cy in percent and r in px at %ipx', (width) => {
		const svg = plot(width)
		const disc = add(svg, 'circle', 'cx:40%;cy:30%;r:5.5px;fill:black')
		const box = disc.getBBox()
		expect(box.x + box.width / 2).toBeCloseTo(0.4 * width, 1)

		expect(box.y + box.height / 2).toBeCloseTo(0.3 * HEIGHT, 1)

		expect(box.width).toBeCloseTo(11, 1)

		expect(box.height).toBeCloseTo(11, 1)
	})
})

describe('a path in a stretched viewBox', () => {
	it.each(WIDTHS)('keeps its stroke width with a non-scaling stroke at %ipx', (width) => {
		const svg = plot(width)
		// The box stretches the y axis 4 times and the x axis by width / 100.
		svg.setAttribute('viewBox', '0 0 100 50')
		svg.setAttribute('preserveAspectRatio', 'none')
		const path = document.createElementNS(NS, 'path')
		path.setAttribute('d', 'M 0 25 L 100 25')
		path.setAttribute(
			'style',
			'fill:none;stroke:black;stroke-width:2px;vector-effect:non-scaling-stroke',
		)
		svg.append(path)
		const r = svg.getBoundingClientRect()
		const y = r.top + 100
		const x = r.left + width / 2
		expect(hits(path, x, y)).toBe(true)

		expect(hits(path, x, y + 0.6)).toBe(true)

		// A stroke scaled by the viewBox would be 8px on the y axis.
		expect(hits(path, x, y + 2.5)).toBe(false)

		expect(path.getBoundingClientRect().width).toBeCloseTo(width, 0)
	})
})
