import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { IndexRail } from '../../../docs/app/index-rail/index-rail.tsx'
import type { PageLink } from '../../../docs/plugin/pages.ts'
import { getSlot, renderUI } from '../../helpers'

/**
 * The letters of the index rail of the docs sidebar shrink to the height of
 * their row.
 *
 * In the drawer of a phone, the rail was taller than the list beside it, so
 * the sidebar scrolled as well as the list. The letters of a section are a
 * flex item with a height and no smallest height. WebKit gave them an
 * automatic smallest height that was their full height, so they did not
 * shrink, and the track overflowed the rail. The row of the test is lower
 * than the full height of the letters and higher than the height at which
 * the rail hides them (`railHeightRules`), so the letters show and must
 * shrink.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout. Chromium shrank the letters and WebKit did not, so the claim needs
 * each engine.
 */

/** The pages of `category` whose names start with each of `letters`. */
const makePages = (category: string, letters: string): PageLink[] =>
	[...letters].map((letter) => ({
		category,
		name: `${letter}page`,
		path: `/${category}/${letter.toLowerCase()}`,
		tabs: [],
	}))

/**
 * Two open sections with 20 letters. In full, the letters are 15rem high
 * (`DOT`), and the gap between the sections is 0.5rem. The rail hides the
 * letters below 8rem (`MIN_DOT` and `GAP`).
 */
const SECTIONS = [
	{ section: 'components', links: makePages('components', 'ABCDEFGHIJKL') },
	{ section: 'modules', links: makePages('modules', 'MNOPQRST') },
]

describe('the letters of the docs index rail (real browser)', () => {
	it('shrink to a row lower than their full height', () => {
		const { container } = renderUI(
			<div style={{ display: 'flex', height: '12rem' }}>
				<div style={{ flex: 1 }} />
				<IndexRail sections={SECTIONS} isOpen={() => true} mode="rail" bodyRef={createRef()} />
			</div>,
		)

		const track = getSlot(container, 'index-rail-track')

		const letters = [...track.querySelectorAll<HTMLElement>('[data-docs-rail]')]

		expect(letters.map((group) => getComputedStyle(group).display)).toEqual(['flex', 'flex'])

		expect(track.scrollHeight).toBeLessThanOrEqual(track.clientHeight)

		const bottom = track.getBoundingClientRect().bottom

		for (const group of letters) {
			expect(group.getBoundingClientRect().bottom, group.dataset.docsRail).toBeLessThanOrEqual(
				bottom + 0.5,
			)
		}
	})
})
