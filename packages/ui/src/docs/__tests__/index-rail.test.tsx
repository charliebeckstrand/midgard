import { act, fireEvent, getByRole, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, vi } from 'vitest'
import { it, onFakeClock } from '../../__tests__/helpers/fake-clock'
import { stubResizeObserver } from '../../__tests__/helpers/stub-resize-observer'
import { UIProvider } from '../../providers/ui'
import { clamp } from '../../utilities/clamp.ts'
import { entryAt, getEntries, getLetters, getMarks, HOLD_DELAY } from '../app/index-rail.tsx'
import { DocsSidebar } from '../app/sidebar.tsx'
import type { PageLink } from '../plugin/pages.ts'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The index rail of the docs sidebar. It has a mark for each section, and a
// mark for each letter of the open components after their own. Each mark has
// an equal band of the rail, so a press selects exactly one mark, and a slide
// moves from mark to mark. A selection scrolls the body to the section or to
// the first page with the letter. The rail shows the mark of the item at the
// top of the body, or of the last jump that the body cannot bring to the top.
// The rail starts on the mark of the current page, in the server markup too.
// A short rail collapses to some of the marks, with a dot between two of them.

const page = (category: string, name: string): PageLink => ({
	category,
	name,
	path: `/${name.toLowerCase()}`,
	tabs: [],
})

/** The components, the pages with a letter. The letters are A, B, C, E, L, and U. */
const COMPONENTS = [
	page('components', 'Accordion'),
	page('components', 'Alert'),
	page('components', 'Badge'),
	page('components', 'Button'),
	page('components', 'Calendar'),
	page('components', 'Card'),
	page('components', 'Editor'),
	page('components', 'Locale'),
	page('components', 'UI'),
]

/**
 * The pages in the order of the plugin: the components first, then each other
 * section, by name. The rail has eight marks: Components, the six letters, and Modules.
 */
const PAGES = [
	...COMPONENTS,
	page('modules', 'Chart'),
	page('modules', 'Editor'),
	page('modules', 'Form'),
	page('modules', 'Grid'),
]

const HEADING = 30

const ITEM = 40

/** The height of the visible part of the body. */
const VIEW = 200

/** The height of the band of each letter. */
const BAND = 24

/** The top of the rail. */
const TRACK_TOP = 100

/**
 * Gives the body a layout that jsdom does not compute: a heading, then one
 * row for each item, in each section. The body scrolls between 0 and the end
 * of its content, as a browser clamps it. An item of a closed section has no
 * box, and the other boxes do not move.
 */
function layOut(body: HTMLElement) {
	let scroll = 0

	let y = 0

	const place = (element: Element, top: number, height: number, hidden = () => false) => {
		Object.defineProperty(element, 'getBoundingClientRect', {
			value: () =>
				hidden() ? new DOMRect() : DOMRect.fromRect({ y: top - scroll, width: 200, height }),
		})
	}

	for (const section of body.querySelectorAll('[data-slot="sidebar-section"]')) {
		const items = section.querySelectorAll('[data-slot="sidebar-item"]')

		const title = section.querySelector('[data-slot="collapse-trigger"]')

		const closed = () => title?.getAttribute('aria-expanded') === 'false'

		place(section, y, HEADING + items.length * ITEM)

		if (title) place(title, y, HEADING)

		y += HEADING

		for (const item of items) {
			place(item, y, ITEM, closed)

			const link = item.querySelector('[data-rail-mark]')

			if (link) place(link, y, ITEM, closed)

			y += ITEM
		}
	}

	const end = y - VIEW

	Object.defineProperty(body, 'getBoundingClientRect', {
		value: () => DOMRect.fromRect({ width: 200, height: VIEW }),
	})

	Object.defineProperty(body, 'clientHeight', { value: VIEW })

	Object.defineProperty(body, 'scrollHeight', { value: y })

	Object.defineProperty(body, 'scrollTop', {
		get: () => scroll,
		set: (value: number) => {
			scroll = clamp(value, 0, end)
		},
	})
}

/** The sidebar, with `pathname` as the path of the current page. */
const sidebar = (pages: readonly PageLink[], pathname?: string) => (
	<MemoryRouter>
		<UIProvider pathname={pathname}>
			<DocsSearch>
				<DocsSidebar pages={pages} />
			</DocsSearch>
		</UIProvider>
	</MemoryRouter>
)

function renderSidebar(pages = PAGES, pathname?: string) {
	const { container } = render(sidebar(pages, pathname))

	const body = container.querySelector<HTMLElement>('[data-slot="sidebar-body"]')

	const rail = container.querySelector<HTMLElement>('[data-slot="index-rail"]')

	const track = container.querySelector<HTMLElement>('[data-slot="index-rail-track"]')

	if (!body || !rail || !track) throw new Error('The sidebar did not render its body and its rail.')

	layOut(body)

	// Each mark of the track is a band high, so a collapsed track is shorter.
	Object.defineProperty(track, 'getBoundingClientRect', {
		value: () =>
			DOMRect.fromRect({
				y: TRACK_TOP,
				width: 28,
				height: BAND * track.querySelectorAll(':scope > :not([data-slot])').length,
			}),
	})

	track.setPointerCapture = vi.fn()

	// The layout comes after the mount, so a scroll makes the rail read it.
	fireEvent.scroll(body)

	const active = () => readMark(rail.querySelector('[data-active]'))

	const bubble = () =>
		rail.querySelector('[data-slot="index-rail-bubble"]')?.hasAttribute('data-visible')

	const marks = () =>
		[...rail.querySelectorAll('[data-slot="index-rail-track"] > :not([data-slot])')].map(readMark)

	return { container, body, rail, track, active, bubble, marks }
}

/** The key of a mark: its letter or its section, or the text of a dot. */
const readMark = (mark: Element | null) =>
	mark instanceof HTMLElement ? (mark.dataset.mark ?? mark.textContent) : undefined

/** The y of a point in the band at `index`: `offset` from the top of the band. */
const inBand = (index: number, offset = BAND / 2) => TRACK_TOP + index * BAND + offset

const press = (track: HTMLElement, y: number, pointerType = 'touch') => {
	fireEvent.pointerDown(track, {
		clientY: y,
		button: 0,
		isPrimary: true,
		pointerId: 1,
		pointerType,
	})
}

const release = (track: HTMLElement) => {
	fireEvent.pointerUp(track, { pointerId: 1 })
}

const tap = (track: HTMLElement, y: number, pointerType?: string) => {
	press(track, y, pointerType)

	release(track)
}

describe('entryAt', () => {
	it('gives each point of a full rail to exactly one band', () => {
		expect(entryAt(100, 100, 120, 5, 5)).toBe(0)

		expect(entryAt(123.9, 100, 120, 5, 5)).toBe(0)

		expect(entryAt(124, 100, 120, 5, 5)).toBe(1)

		expect(entryAt(219.9, 100, 120, 5, 5)).toBe(4)
	})

	it('gives a point past an end to the entry at that end', () => {
		expect(entryAt(0, 100, 120, 5, 5)).toBe(0)

		expect(entryAt(220, 100, 120, 5, 5)).toBe(4)

		expect(entryAt(1000, 100, 120, 5, 9)).toBe(8)
	})

	// Five marks of 24 for nine entries: the entries 0, 4, and 8 have a mark.
	it('gives the center of a mark to its entry on a collapsed rail', () => {
		expect(entryAt(12, 0, 120, 5, 9)).toBe(0)

		expect(entryAt(60, 0, 120, 5, 9)).toBe(4)

		expect(entryAt(108, 0, 120, 5, 9)).toBe(8)
	})

	it('gives the points of a collapsed rail to each entry, in order', () => {
		const entries = Array.from({ length: 121 }, (_, y) => entryAt(y, 0, 120, 5, 9))

		expect([...new Set(entries)]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
	})
})

describe('getMarks', () => {
	const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']

	it('gives each entry when each entry fits', () => {
		expect(getMarks(LETTERS, 9)).toEqual(LETTERS)

		expect(getMarks(LETTERS, 20)).toEqual(LETTERS)
	})

	it('gives the first entry, the last entry, and a dot between two entries when the entries do not fit', () => {
		expect(getMarks(LETTERS, 7)).toEqual(['A', undefined, 'D', undefined, 'F', undefined, 'I'])
	})

	it('gives an odd count of marks, so the last mark is an entry', () => {
		expect(getMarks(LETTERS, 6)).toEqual(['A', undefined, 'E', undefined, 'I'])
	})

	it('gives no mark when the fewest marks do not fit', () => {
		expect(getMarks(LETTERS, 4)).toEqual([])
	})
})

describe('getLetters', () => {
	it('gives each letter that starts a page once, in alphabetical order', () => {
		expect(getLetters(COMPONENTS)).toEqual(['A', 'B', 'C', 'E', 'L', 'U'])
	})
})

describe('getEntries', () => {
	const SECTIONS = [
		{ section: 'components', links: COMPONENTS },
		{ section: 'modules', links: PAGES.slice(COMPONENTS.length) },
	]

	it('gives each section, with the letters of the first section after it', () => {
		expect(getEntries(SECTIONS, true)).toEqual([
			{ section: 'components' },
			...['A', 'B', 'C', 'E', 'L', 'U'].map((letter) => ({ section: 'components', letter })),
			{ section: 'modules' },
		])
	})

	// Chart and Editor start with C and E, but only the components have letters.
	it('gives each section only, when the first section has no letters', () => {
		expect(getEntries(SECTIONS, false)).toEqual([{ section: 'components' }, { section: 'modules' }])
	})
})

describe('IndexRail', () => {
	it('shows the letter of the component at the top of the body', () => {
		const { body, active } = renderSidebar()

		expect(active()).toBe('A')

		// Accordion and Alert are above the top, so Badge is the first page there.
		body.scrollTop = 100

		fireEvent.scroll(body)

		expect(active()).toBe('B')
	})

	it('shows the section of a page past the components', () => {
		const { body, active } = renderSidebar()

		// UI, the last component, is half in view at the top.
		body.scrollTop = HEADING + ITEM * 8 + ITEM / 2 - 1

		fireEvent.scroll(body)

		expect(active()).toBe('U')

		// The modules are at the top. Chart and Editor start with C and E, but their mark is the section.
		body.scrollTop = HEADING * 2 + ITEM * 9

		fireEvent.scroll(body)

		expect(active()).toBe('modules')
	})

	it('renders the mark of the current page in the server markup', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES, '/locale'))

		expect(readMark(markup.querySelector('[data-slot="index-rail"] [data-active]'))).toBe('L')

		markup.innerHTML = renderToString(sidebar(PAGES, '/grid'))

		expect(readMark(markup.querySelector('[data-slot="index-rail"] [data-active]'))).toBe('modules')
	})

	it('renders no active mark in the server markup without a current page', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES))

		expect(markup.querySelector('[data-slot="index-rail"] [data-active]')).toBeNull()
	})

	it('keeps the letter of the current page until the body scrolls', () => {
		// With no section after the components, Editor cannot come to the top, and Badge is there.
		const { body, active } = renderSidebar(COMPONENTS, '/editor')

		expect(active()).toBe('E')

		body.scrollTop = 100

		fireEvent.scroll(body)

		expect(active()).toBe('B')
	})

	it('selects the mark whose band holds the press, at each edge of the band', () => {
		const { track, active } = renderSidebar()

		tap(track, inBand(3, 0))

		expect(active()).toBe('C')

		tap(track, inBand(3, BAND - 0.1))

		expect(active()).toBe('C')

		tap(track, inBand(4, 0))

		expect(active()).toBe('E')
	})

	it('scrolls the first page of the letter to the top of the body', () => {
		const { body, track } = renderSidebar()

		tap(track, inBand(3))

		// Calendar is the first page with C, after a heading and four items.
		expect(body.scrollTop).toBe(HEADING + 4 * ITEM)
	})

	it('brings the heading of a section with the first page of the section', () => {
		const { body, track } = renderSidebar()

		body.scrollTop = 150

		tap(track, inBand(1))

		expect(body.scrollTop).toBe(0)
	})

	it('scrolls the section of a section mark to the top of the body', () => {
		// A section after the modules lets the modules come to the top.
		const { body, track, active } = renderSidebar([
			...PAGES,
			page('structure', 'Box'),
			page('structure', 'Flex'),
			page('structure', 'Stack'),
			page('structure', 'Split'),
		])

		tap(track, inBand(7))

		// The modules come after the heading and the nine components.
		expect(body.scrollTop).toBe(HEADING + ITEM * 9)

		expect(active()).toBe('modules')

		body.scrollTop = 150

		tap(track, inBand(0))

		expect(body.scrollTop).toBe(0)

		expect(active()).toBe('components')
	})

	it('keeps the mark of a jump that the body cannot bring to the top', () => {
		const { body, track, active } = renderSidebar(COMPONENTS)

		tap(track, inBand(4))

		// With no section after the components, Editor is near the end, so the body stops at the end of its content.
		expect(body.scrollTop).toBe(HEADING + ITEM * 9 - VIEW)

		fireEvent.scroll(body)

		expect(active()).toBe('E')

		body.scrollTop = 100

		fireEvent.scroll(body)

		expect(active()).toBe('B')
	})

	it('follows a slide from mark to mark, and past an end of the rail', () => {
		const { track, active } = renderSidebar()

		press(track, inBand(1))

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(active()).toBe('B')

		fireEvent.pointerMove(track, { clientY: inBand(5), pointerId: 1 })

		expect(active()).toBe('L')

		fireEvent.pointerMove(track, { clientY: TRACK_TOP + 1000, pointerId: 1 })

		expect(active()).toBe('modules')

		fireEvent.pointerMove(track, { clientY: 0, pointerId: 1 })

		expect(active()).toBe('components')

		release(track)

		// A move after the release is a hover, not a slide.
		fireEvent.pointerMove(track, { clientY: inBand(3), pointerId: 1 })

		expect(active()).toBe('components')
	})

	describe('closed components', () => {
		const close = (container: HTMLElement) => {
			const title = getByRole(container, 'button', { name: 'Components' })

			fireEvent.click(title)
		}

		it('fold their letters into their own mark', () => {
			const { container, marks } = renderSidebar()

			close(container)

			expect(marks()).toEqual(['components', 'modules'])

			close(container)

			expect(marks()).toEqual(['components', 'A', 'B', 'C', 'E', 'L', 'U', 'modules'])
		})

		it('show a letter at the top as their own mark', () => {
			const { container, body, active } = renderSidebar()

			body.scrollTop = 100

			fireEvent.scroll(body)

			close(container)

			expect(active()).toBe('components')
		})

		it('carry their mark on their title at the top of the body', () => {
			const { container, body, active } = renderSidebar()

			close(container)

			body.scrollTop = 1

			fireEvent.scroll(body)

			expect(active()).toBe('components')
		})
	})

	// While a pen slides, the touch of a palm is a primary press too.
	it('keeps a pen slide from a palm that lands on the rail', () => {
		const { track, active } = renderSidebar()

		press(track, inBand(1), 'pen')

		const palm = { pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(track, { ...palm, clientY: inBand(5) })

		fireEvent.pointerMove(track, { ...palm, clientY: inBand(4) })

		expect(active()).toBe('A')

		fireEvent.pointerUp(track, { pointerId: 2 })

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(active()).toBe('B')

		release(track)
	})

	describe('touch hold', () => {
		// The case decides when the hold of a touch ends.
		onFakeClock()

		it('shows no bubble for a tap', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			press(track, inBand(1))

			expect(bubble()).toBe(false)

			release(track)

			await clock.advance(HOLD_DELAY)

			expect(bubble()).toBe(false)
		})

		it('shows the bubble when a touch stays on the rail', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			press(track, inBand(1))

			await clock.advance(HOLD_DELAY - 1)

			expect(bubble()).toBe(false)

			await clock.advance(1)

			expect(bubble()).toBe(true)

			release(track)

			expect(bubble()).toBe(false)
		})

		it('shows the bubble when a touch slides to a second mark', () => {
			const { track, bubble } = renderSidebar()

			press(track, inBand(1, 2))

			// A move in the band of the first mark is not a slide yet.
			fireEvent.pointerMove(track, { clientY: inBand(1, BAND - 2), pointerId: 1 })

			expect(bubble()).toBe(false)

			fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

			expect(bubble()).toBe(true)

			release(track)
		})

		it('shows no bubble for a mouse', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			press(track, inBand(1), 'mouse')

			fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

			await clock.advance(HOLD_DELAY)

			expect(bubble()).toBe(false)

			release(track)
		})
	})

	it('names the section of a section mark in the bubble', () => {
		const { track, rail } = renderSidebar()

		tap(track, inBand(7))

		expect(rail.querySelector('[data-slot="index-rail-bubble"]')?.textContent).toBe('Modules')
	})

	it('holds the drag cursor through a mouse slide', () => {
		const { track } = renderSidebar()

		const rule = () => document.head.querySelector('style[data-drag-cursor]')?.textContent

		press(track, inBand(1), 'mouse')

		expect(track.setPointerCapture).toHaveBeenCalledWith(1)

		expect(rule()).toContain('cursor:pointer')

		release(track)

		expect(rule()).toBeUndefined()
	})

	it.each([
		['a secondary button', { button: 2 }],
		// The macOS secondary click: the primary button with Ctrl.
		['a Ctrl+primary', { button: 0, ctrlKey: true }],
	])('ignores %s press', (_, init) => {
		const { body, track, active } = renderSidebar()

		fireEvent.pointerDown(track, {
			clientY: inBand(3),
			...init,
			isPrimary: true,
			pointerId: 1,
			pointerType: 'mouse',
		})

		expect(active()).toBe('A')

		expect(body.scrollTop).toBe(0)
	})

	describe('collapsed', () => {
		// The root font size of jsdom is 16px, so the smallest mark is 14px high.
		/** Gives the rail a height that holds `slots` marks of the smallest height. */
		function collapse(slots: number) {
			const observers = stubResizeObserver()

			const sidebar = renderSidebar()

			act(() => {
				for (const observer of observers) {
					const entry = { contentRect: DOMRect.fromRect({ width: 28, height: slots * 14 }) }

					observer.callback([entry as ResizeObserverEntry], observer as unknown as ResizeObserver)
				}
			})

			const label = () => sidebar.rail.querySelector('[data-slot="index-rail-bubble"]')?.textContent

			return { ...sidebar, label }
		}

		/** The y of the center of the mark at `index`. */
		const atMark = (index: number) => TRACK_TOP + index * BAND + BAND / 2

		it('shows the first entry, the last entry, and an entry between them, with dots', () => {
			const { marks } = collapse(5)

			expect(marks()).toEqual(['components', '•', 'E', '•', 'modules'])
		})

		it('shows each entry when each entry fits', () => {
			const { marks } = collapse(8)

			expect(marks()).toEqual(['components', 'A', 'B', 'C', 'E', 'L', 'U', 'modules'])
		})

		it('shows no mark when the fewest marks do not fit', () => {
			const { rail } = collapse(4)

			expect(rail.querySelector('[data-slot="index-rail-track"]')).toBeNull()
		})

		it('selects the entry of a mark, and the entries between two marks', () => {
			const { track, label } = collapse(5)

			tap(track, atMark(2))

			expect(label()).toBe('E')

			tap(track, atMark(1))

			expect(label()).toBe('B')

			tap(track, atMark(3))

			expect(label()).toBe('L')
		})

		it('gets to each entry in a slide', () => {
			const { track, label } = collapse(5)

			const seen: (string | null | undefined)[] = []

			press(track, TRACK_TOP)

			for (let y = TRACK_TOP; y < TRACK_TOP + 5 * BAND; y++) {
				fireEvent.pointerMove(track, { clientY: y, pointerId: 1 })

				seen.push(label())
			}

			release(track)

			expect([...new Set(seen)]).toEqual(['Components', 'A', 'B', 'C', 'E', 'L', 'U', 'Modules'])
		})

		it('shows the mark nearest to a hidden active entry as active', () => {
			const { body, active } = collapse(5)

			body.scrollTop = 100

			fireEvent.scroll(body)

			// B is hidden, and the dot after Components is nearest to it.
			expect(active()).toBe('•')
		})

		describe('mouse', () => {
			onFakeClock()

			it('shows the bubble for a mouse that stays on the rail', async ({ clock }) => {
				const { track, bubble } = collapse(5)

				press(track, atMark(1), 'mouse')

				await clock.advance(HOLD_DELAY)

				expect(bubble()).toBe(true)

				release(track)
			})
		})
	})
})
