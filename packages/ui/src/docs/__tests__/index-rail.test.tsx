import { act, fireEvent, getByRole, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, vi } from 'vitest'
import { it, onFakeClock } from '../../__tests__/helpers/fake-clock'
import { stubResizeObserver } from '../../__tests__/helpers/stub-resize-observer'
import { UIProvider } from '../../providers/ui'
import { clamp } from '../../utilities/clamp.ts'
import { entryAt, getCenter, getEntries, getLetters, HOLD_DELAY } from '../app/index-rail.tsx'
import { DocsSidebar } from '../app/sidebar.tsx'
import type { PageLink } from '../plugin/pages.ts'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The index rail of the docs sidebar. It has a mark for each section, and a
// dot for each letter of the open components after their own. Each mark has
// a band as high as the mark, so a press selects exactly one mark, and a slide
// moves from mark to mark. A selection scrolls the body to the section or to
// the first page with the letter. The rail shows the mark of the item at the
// top of the body, or of the last jump that the body cannot bring to the top.
// The rail starts on the mark of the current page, in the server markup too.
// A short rail shows the sections only, and a shorter rail shows no mark.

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

/** The height of the band of a section, 1.75rem. */
const ICON = 28

/** The height of the band of a letter, 0.75rem. */
const DOT = 12

/** The count of the letters of the components. */
const LETTER_COUNT = 6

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

	// The track is as high as its marks.
	Object.defineProperty(track, 'getBoundingClientRect', {
		value: () =>
			DOMRect.fromRect({
				y: TRACK_TOP,
				width: 28,
				height: marks()
					.map((key) => (key?.length === 1 ? DOT : ICON))
					.reduce((sum, height) => sum + height, 0),
			}),
	})

	track.setPointerCapture = vi.fn()

	// The layout comes after the mount, so a scroll makes the rail read it.
	fireEvent.scroll(body)

	const marks = () =>
		[...rail.querySelectorAll('[data-slot="index-rail-track"] > [data-mark]')].map(readMark)

	const active = () => readMark(rail.querySelector('[data-active]'))

	const bubble = () =>
		rail.querySelector('[data-slot="index-rail-bubble"]')?.hasAttribute('data-visible')

	return { container, body, rail, track, active, bubble, marks }
}

/** The key of a mark: its letter or its section. */
const readMark = (mark: Element | null) =>
	mark instanceof HTMLElement ? mark.dataset.mark : undefined

/** The height of the band at `index` of a rail with the components open: their icon, their letters, and then a section. */
const bandHeight = (index: number) => (index >= 1 && index <= LETTER_COUNT ? DOT : ICON)

/** The y of a point in the band at `index`: `offset` from the top of the band, or its center. */
function inBand(index: number, offset = bandHeight(index) / 2) {
	let top = TRACK_TOP

	for (let band = 0; band < index; band++) top += bandHeight(band)

	return top + offset
}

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

// Weights of 6, 3, 3, and 6 on a rail 72 px high: bands of 24, 12, 12, and 24 px.
const WEIGHTS = [6, 3, 3, 6]

describe('entryAt', () => {
	it('gives each point of the rail to exactly one band, as high as its mark', () => {
		expect(entryAt(100, 100, 72, WEIGHTS)).toBe(0)

		expect(entryAt(123.9, 100, 72, WEIGHTS)).toBe(0)

		expect(entryAt(124, 100, 72, WEIGHTS)).toBe(1)

		expect(entryAt(135.9, 100, 72, WEIGHTS)).toBe(1)

		expect(entryAt(136, 100, 72, WEIGHTS)).toBe(2)

		expect(entryAt(148, 100, 72, WEIGHTS)).toBe(3)
	})

	it('gives a point past an end to the entry at that end', () => {
		expect(entryAt(0, 100, 72, WEIGHTS)).toBe(0)

		expect(entryAt(172, 100, 72, WEIGHTS)).toBe(3)

		expect(entryAt(1000, 100, 72, WEIGHTS)).toBe(3)
	})
})

describe('getCenter', () => {
	it('gives the center of a mark as a part of the rail', () => {
		expect(getCenter(0, WEIGHTS)).toBe(3 / 18)

		expect(getCenter(1, WEIGHTS)).toBe(7.5 / 18)

		expect(getCenter(3, WEIGHTS)).toBe(15 / 18)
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

		tap(track, inBand(3, DOT - 0.1))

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
			fireEvent.pointerMove(track, { clientY: inBand(1, DOT - 2), pointerId: 1 })

			expect(bubble()).toBe(false)

			fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

			expect(bubble()).toBe(true)

			release(track)
		})

		// A dot has no letter, so a mouse gets the bubble too.
		it('shows the bubble for a mouse that stays on the rail', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			press(track, inBand(1), 'mouse')

			await clock.advance(HOLD_DELAY)

			expect(bubble()).toBe(true)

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

	describe('short', () => {
		/** Gives the rail a height of `rem`. The root font size of jsdom is 16px. */
		function shorten(rem: number) {
			const observers = stubResizeObserver()

			const sidebar = renderSidebar()

			act(() => {
				for (const observer of observers) {
					const entry = { contentRect: DOMRect.fromRect({ width: 28, height: rem * 16 }) }

					observer.callback([entry as ResizeObserverEntry], observer as unknown as ResizeObserver)
				}
			})

			return sidebar
		}

		// Two icons of 1.75rem and six dots of 0.75rem are 8rem, and each mark keeps half of its height.
		it('shows each mark while each mark keeps half of its height', () => {
			const { marks } = shorten(4)

			expect(marks()).toEqual(['components', 'A', 'B', 'C', 'E', 'L', 'U', 'modules'])
		})

		it('shows the sections only when the dots do not fit', () => {
			const { marks } = shorten(3.9)

			expect(marks()).toEqual(['components', 'modules'])
		})

		it('shows no mark when the sections do not fit', () => {
			const { rail } = shorten(1.7)

			expect(rail.querySelector('[data-slot="index-rail-track"]')).toBeNull()
		})
	})
})
