import type { CSSProperties } from 'react'
import { describe, expect, it } from 'vitest'
import { Banner } from '../../components/banner'
import { getSlot, renderUI } from '../helpers'

/**
 * The fill of a sticky Banner (real paint). The soft fill is a 15% wash, so
 * the text that scrolls under a sticky banner showed through it. A sticky
 * banner paints the fill of its host under its own fill: `::before` reads
 * `--surface-fill`, and `::after` repeats the fill of the banner over it. jsdom
 * compiles no Tailwind and resolves no custom property, so only a real browser
 * reads the fills back.
 */
describe('banner sticky fill (real browser)', () => {
	/** A color that no recipe paints, set as the fill of the host. */
	const MARKER = 'rgb(1, 2, 3)'

	function layers(banner: HTMLElement) {
		return {
			fill: getComputedStyle(banner).backgroundColor,
			ground: getComputedStyle(banner, '::before').backgroundColor,
			tint: getComputedStyle(banner, '::after').backgroundColor,
		}
	}

	it('paints the fill of the host under the soft fill of a sticky banner', () => {
		const { container } = renderUI(
			<div style={{ '--surface-fill': MARKER } as CSSProperties}>
				<Banner sticky severity="info" title="Release notes" closable={false} />
			</div>,
		)

		const banner = getSlot(container, 'banner')

		const { fill, ground, tint } = layers(banner)

		expect(ground).toBe(MARKER)

		expect(tint).toBe(fill)
	})

	it('repeats the inset ring of an outline banner over the ground', () => {
		const { container } = renderUI(
			<Banner sticky variant="outline" severity="info" title="Release notes" closable={false} />,
		)

		const banner = getSlot(container, 'banner')

		const ring = getComputedStyle(banner).boxShadow

		expect(ring).toContain('inset')

		expect(getComputedStyle(banner, '::after').boxShadow).toBe(ring)
	})

	it('paints the page ground with no host fill', () => {
		const { container } = renderUI(<Banner sticky title="Release notes" closable={false} />)

		expect(layers(getSlot(container, 'banner')).ground).toBe('rgb(255, 255, 255)')
	})

	it('paints no layer under a banner that is not sticky', () => {
		const { container } = renderUI(<Banner title="Release notes" closable={false} />)

		const banner = getSlot(container, 'banner')

		expect(getComputedStyle(banner, '::before').content).toBe('none')

		expect(getComputedStyle(banner, '::after').content).toBe('none')
	})
})
