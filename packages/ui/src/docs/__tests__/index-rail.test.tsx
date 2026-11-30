import { act, fireEvent, getByRole, render, renderHook } from '@testing-library/react'
import type { PointerEvent } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, vi } from 'vitest'
import { clearCookies } from '../../__tests__/helpers/clear-cookies'
import { it, onFakeClock } from '../../__tests__/helpers/fake-clock'
import { stubResizeObserver } from '../../__tests__/helpers/stub-resize-observer'
import { UIProvider } from '../../providers/ui'
import { clamp } from '../../utilities/clamp.ts'
import { writeCookie } from '../../utilities/cookie.ts'
import { RAIL_RULES, railRootClasses } from '../app/index-rail/mode.ts'
import {
	bandAt,
	dotAt,
	getEntries,
	getGroups,
	getLetters,
	readingLine,
	toKey,
} from '../app/index-rail/model.ts'
import { HOLD_DELAY, useRailGesture } from '../app/index-rail/use-rail-gesture.ts'
import { RailModeField } from '../app/rail-mode-field.tsx'
import { sectionTint } from '../app/section-icon.tsx'
import { DocsSidebar } from '../app/sidebar.tsx'
import type { PageLink } from '../plugin/pages.ts'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The index rail of the docs sidebar. It has a mark for each section, and a
// dot for each letter of each open section after its own. Each mark has
// a band as high as the mark, so a press selects exactly one mark, and a slide
// moves from mark to mark. A selection scrolls the body to the section or to
// the first page of the section with the letter. The rail shows the mark of the item at the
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

/** The bands of an icon on the rail of {@link PAGES}: Components, six dots, then Modules. */
const ICON_BANDS = new Set([0, 7])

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

	const marks = () =>
		[...rail.querySelectorAll('[data-slot="index-rail-track"] [data-mark]')].map(readMark)

	// The track is as high as its marks, and each mark is as high as its band,
	// one under the other from the top of the track.
	const height = (key: string | undefined) => (key?.includes('/') ? DOT : ICON)

	Object.defineProperty(track, 'getBoundingClientRect', {
		value: () =>
			DOMRect.fromRect({
				y: TRACK_TOP,
				width: 28,
				height: marks().reduce((sum, key) => sum + height(key), 0),
			}),
	})

	const box = HTMLElement.prototype.getBoundingClientRect

	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement,
	) {
		if (this.dataset.mark === undefined || !track.contains(this)) return box.call(this)

		const keys = marks()

		const before = keys.slice(0, keys.indexOf(this.dataset.mark))

		const y = TRACK_TOP + before.reduce((sum, key) => sum + height(key), 0)

		return DOMRect.fromRect({ y, width: 28, height: height(this.dataset.mark) })
	})

	track.setPointerCapture = vi.fn()

	// The layout comes after the mount, so a scroll makes the rail read it.
	fireEvent.scroll(body)

	const label = () => rail.querySelector('[data-slot="index-rail-bubble"]')?.textContent

	const active = () => readMark(rail.querySelector('[data-active]'))

	const bubble = () =>
		rail.querySelector('[data-slot="index-rail-bubble"]')?.hasAttribute('data-visible')

	// Whether the letters of the section of the letter `key` draw the line, in place of their dots.
	const lined = (key: string) =>
		rail
			.querySelector(`[data-docs-rail]:has(> [data-mark="${key}"])`)
			?.className.includes('before:w-px') ?? false

	return { container, body, rail, track, active, bubble, marks, label, lined }
}

/** The key of a mark: its letter or its section. */
const readMark = (mark: Element | null) =>
	mark instanceof HTMLElement ? mark.dataset.mark : undefined

/** The height of the band at `index` of the rail of {@link PAGES}, or of the components alone. */
const bandHeight = (index: number) => (ICON_BANDS.has(index) ? ICON : DOT)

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

// Bands of 24, 12, 12, and 24 px from 100 px.
const BANDS = [
	{ key: 'components', top: 100, bottom: 124 },
	{ key: 'components/A', top: 124, bottom: 136 },
	{ key: 'components/B', top: 136, bottom: 148 },
	{ key: 'modules', top: 160, bottom: 184 },
]

describe('bandAt', () => {
	it('gives each point of a band to that band', () => {
		expect(bandAt(100, BANDS)?.key).toBe('components')

		expect(bandAt(123.9, BANDS)?.key).toBe('components')

		expect(bandAt(124, BANDS)?.key).toBe('components/A')

		expect(bandAt(136, BANDS)?.key).toBe('components/B')

		expect(bandAt(183.9, BANDS)?.key).toBe('modules')
	})

	it('gives a point between two bands to the band below it', () => {
		expect(bandAt(150, BANDS)?.key).toBe('modules')
	})

	it('gives a point past an end to the band at that end', () => {
		expect(bandAt(0, BANDS)?.key).toBe('components')

		expect(bandAt(1000, BANDS)?.key).toBe('modules')
	})

	it('gives no band on a rail with no marks', () => {
		expect(bandAt(100, [])).toBeUndefined()
	})
})

describe('getLetters', () => {
	it('gives each letter that starts a page once, in alphabetical order', () => {
		expect(getLetters(COMPONENTS)).toEqual(['A', 'B', 'C', 'E', 'L', 'U'])
	})
})

describe('getGroups', () => {
	const SECTIONS = [
		{ section: 'components', links: COMPONENTS },
		{ section: 'modules', links: PAGES.slice(COMPONENTS.length) },
	]

	const isModules = (section: string) => section === 'modules'

	it('gives each section, with the letters of each open section', () => {
		expect(getGroups(SECTIONS, isModules, undefined)).toEqual([
			{ section: 'components', letters: [] },
			{ section: 'modules', letters: ['C', 'E', 'F', 'G'] },
		])
	})

	// Two icons of 1.75rem and four dots of 0.375rem at the smallest: 5rem.
	it('keeps the letters while each dot keeps half of its height', () => {
		expect(getGroups(SECTIONS, isModules, 5).map(({ letters }) => letters.length)).toEqual([0, 4])
	})

	it('gives the sections only when the dots do not fit, and no section when the icons do not', () => {
		expect(getGroups(SECTIONS, isModules, 4.9).map(({ letters }) => letters.length)).toEqual([0, 0])

		expect(getGroups(SECTIONS, isModules, 3.4)).toEqual([])
	})

	// Without the icons, two gaps of 0.5rem and four dots of 0.375rem at the smallest: 2.5rem.
	it('gives no section without the icons when the dots do not fit', () => {
		expect(getGroups(SECTIONS, isModules, 2.5, false).map(({ letters }) => letters.length)).toEqual(
			[0, 4],
		)

		expect(getGroups(SECTIONS, isModules, 2.4, false)).toEqual([])
	})

	it('gives no section without the icons when no section is open', () => {
		expect(getGroups(SECTIONS, () => false, undefined, false)).toEqual([])

		expect(getGroups(SECTIONS, () => false, undefined)).toHaveLength(2)
	})
})

describe('readingLine', () => {
	// A view of 200 px on 580 px of content: the scroll ends at 380 px, and its last view starts at 180 px.
	it('keeps the line at the top of the view before the last view', () => {
		expect(readingLine(0, 200, 580)).toBe(0)

		expect(readingLine(180, 200, 580)).toBe(180)
	})

	it('moves the line down through the last view, to the end of the content', () => {
		expect(readingLine(280, 200, 580)).toBe(380)

		expect(readingLine(380, 200, 580)).toBe(580)
	})

	it('holds the line at an end for a scroll past it, as the bounce of iOS', () => {
		expect(readingLine(420, 200, 580)).toBe(580)

		expect(readingLine(-30, 200, 580)).toBe(0)
	})

	it('moves the line through the whole scroll when it is shorter than a view', () => {
		expect(readingLine(50, 200, 300)).toBe(150)
	})
})

describe('dotAt', () => {
	const STOPS = [
		{ line: 10, y: 34 },
		{ line: 90, y: 46 },
	]

	it('moves the dot between two stops in proportion to the line', () => {
		expect(dotAt(50, STOPS)).toBe(40)
	})

	it('holds the dot at the first and the last stop past each end', () => {
		expect(dotAt(-5, STOPS)).toBe(34)

		expect(dotAt(500, STOPS)).toBe(46)
	})

	it('gives no place with no stops', () => {
		expect(dotAt(50, [])).toBeUndefined()
	})
})

describe('getEntries', () => {
	it('gives each section, with its letters after it', () => {
		expect(
			getEntries([
				{ section: 'components', letters: [] },
				{ section: 'modules', letters: ['C', 'E'] },
			]),
		).toEqual([
			{ section: 'components' },
			{ section: 'modules' },
			{ section: 'modules', letter: 'C' },
			{ section: 'modules', letter: 'E' },
		])
	})
})

describe('useRailGesture', () => {
	const ENTRIES = [
		{ section: 'components' },
		...['A', 'B', 'C'].map((letter) => ({ section: 'components', letter })),
	]

	/** A track with a band 10 px high for each entry, from 0. */
	function makeTrack() {
		const track = document.createElement('div')

		for (const [index, entry] of ENTRIES.entries()) {
			const mark = document.createElement('span')

			mark.dataset.mark = toKey(entry)

			mark.getBoundingClientRect = () => DOMRect.fromRect({ y: index * 10, width: 28, height: 10 })

			track.append(mark)
		}

		track.setPointerCapture = vi.fn()

		return track
	}

	/** A pointer event of `pointerType` at `y` on `track`, with the fields that the hook reads. */
	const pointer = (track: HTMLElement, y: number, pointerType: string) =>
		({
			pointerType,
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientY: y,
			currentTarget: track,
			preventDefault: vi.fn(),
		}) as unknown as PointerEvent<HTMLDivElement>

	it('shows the dots of a new hover from the letter where the mouse enters', () => {
		const track = makeTrack()

		const { result } = renderHook(() => useRailGesture(ENTRIES, vi.fn()))

		act(() => result.current.handlers.onPointerEnter(pointer(track, 15, 'mouse')))

		expect(result.current).toMatchObject({ revealed: 'components', from: 0 })

		act(() => result.current.handlers.onPointerLeave(pointer(track, 15, 'mouse')))

		act(() => result.current.handlers.onPointerEnter(pointer(track, 35, 'mouse')))

		expect(result.current).toMatchObject({ revealed: 'components', from: 2 })
	})

	it('shows the dots of a new press from the letter of the press', () => {
		const track = makeTrack()

		const { result } = renderHook(() => useRailGesture(ENTRIES, vi.fn()))

		act(() => result.current.handlers.onPointerDown(pointer(track, 15, 'touch')))

		act(() => result.current.handlers.onPointerUp(pointer(track, 15, 'touch')))

		act(() => result.current.handlers.onPointerDown(pointer(track, 35, 'touch')))

		expect(result.current.from).toBe(2)

		act(() => result.current.handlers.onPointerUp(pointer(track, 35, 'touch')))
	})
})

// These cases use the rail with the icons. The choice of the rail tells the
// rail without the icons.
describe('IndexRail', () => {
	beforeEach(() => {
		localStorage.setItem('docs-rail', 'rail-icons')
	})

	afterEach(() => {
		localStorage.clear()
	})

	it('shows the letter of the component at the top of the body', () => {
		const { body, active } = renderSidebar()

		expect(active()).toBe('components/A')

		// Accordion and Alert are above the top, so Badge is the first page there.
		body.scrollTop = 100

		fireEvent.scroll(body)

		expect(active()).toBe('components/B')
	})

	it('shows the letter of a page in another section', () => {
		const { body, active } = renderSidebar()

		// The last view of the scroll starts at 180 px. At 270 px, the line is 45% of
		// the view below the top, at 360 px: UI, the last component, is at the line.
		body.scrollTop = 270

		fireEvent.scroll(body)

		expect(active()).toBe('components/U')

		// At 280 px, the line is at 380 px, and UI is more than half above it. Chart
		// starts with C, as Calendar does, but its mark is C of the modules.
		body.scrollTop = 280

		fireEvent.scroll(body)

		expect(active()).toBe('modules/C')
	})

	// The line of the body goes down through the last view, so the end of the
	// scroll gives the last page, which cannot come to the top.
	it('shows the last letter at the end of the scroll', () => {
		const { body, active } = renderSidebar()

		body.scrollTop = 1000

		fireEvent.scroll(body)

		expect(active()).toBe('modules/G')
	})

	// Before the last view, the line is at the top. At 50 px, it is between the
	// stop of A (10 px, the top of its mark at 28 px) and the stop of B (90 px,
	// at 40 px), so the dot is at 34 px. Its home is the share of Accordion, the
	// first of the two pages of A, at 31 px, so the dot is 3 px below its home.
	it('moves the dot with each pixel of the scroll, from its home', () => {
		const { body, rail, active } = renderSidebar()

		const dot = () => rail.querySelector<HTMLElement>('[data-slot="index-rail-dot"]')

		body.scrollTop = 50

		fireEvent.scroll(body)

		expect(active()).toBe('components/A')

		expect(dot()?.style.translate).toBe('0px 3px')

		body.scrollTop = 70

		fireEvent.scroll(body)

		expect(dot()?.style.translate).toBe('0px 6px')
	})

	// At 270 px, the line is at 360 px, three quarters of the way through UI, the
	// last component: the dot is 3 px below the center of U, on the way to its
	// bottom. When the line comes to the modules, the dot glides across the icon
	// of the modules to the top of their first letter, and it stays there while
	// the title of the modules goes past the line.
	it('glides the dot to the first letter of the next section', () => {
		const { body, rail, active } = renderSidebar()

		const dot = () => rail.querySelector<HTMLElement>('[data-slot="index-rail-dot"]')

		body.scrollTop = 270

		fireEvent.scroll(body)

		expect(active()).toBe('components/U')

		expect(dot()?.style.translate).toBe('0px 3px')

		expect(dot()).not.toHaveAttribute('data-gliding')

		body.scrollTop = 280

		fireEvent.scroll(body)

		expect(active()).toBe('modules/C')

		expect(dot()).toHaveAttribute('data-gliding')

		expect(dot()?.style.translate).toBe('0px -6px')
	})

	// Button is the second of the two pages of B, so the server markup puts the
	// dot at the center of the second half of the mark.
	it('renders the dot at the share of the current page in the server markup', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES, '/button'))

		const dot = markup.querySelector('[data-slot="index-rail-dot"]')

		expect(readMark(dot?.closest('[data-mark]') ?? null)).toBe('components/B')

		// The box of the home of the dot holds the box of its exit.
		expect(dot?.parentElement?.parentElement?.getAttribute('style')).toBe('top:75%')
	})

	it('renders the mark of the current page in the server markup', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES, '/locale'))

		expect(readMark(markup.querySelector('[data-slot="index-rail"] [data-active]'))).toBe(
			'components/L',
		)

		markup.innerHTML = renderToString(sidebar(PAGES, '/grid'))

		expect(readMark(markup.querySelector('[data-slot="index-rail"] [data-active]'))).toBe(
			'modules/G',
		)
	})

	it('renders no active mark in the server markup without a current page', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES))

		expect(markup.querySelector('[data-slot="index-rail"] [data-active]')).toBeNull()
	})

	it('keeps the letter of the current page until the body scrolls', () => {
		// With no section after the components, Editor cannot come to the top, and Badge is there.
		const { body, active } = renderSidebar(COMPONENTS, '/editor')

		expect(active()).toBe('components/E')

		body.scrollTop = 50

		fireEvent.scroll(body)

		expect(active()).toBe('components/B')
	})

	it('selects the mark whose band holds the press, at each edge of the band', () => {
		const { track, active } = renderSidebar()

		tap(track, inBand(3, 0))

		expect(active()).toBe('components/C')

		tap(track, inBand(3, DOT - 0.1))

		expect(active()).toBe('components/C')

		tap(track, inBand(4, 0))

		expect(active()).toBe('components/E')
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

	it('scrolls the first page of the letter in its own section', () => {
		const { body, track, active, label } = renderSidebar([
			...PAGES,
			page('structure', 'Box'),
			page('structure', 'Flex'),
			page('structure', 'Stack'),
			page('structure', 'Split'),
		])

		// E of the modules, after the six dots of the components and the icon of the modules.
		tap(track, inBand(9))

		// Editor of the modules, not Editor of the components.
		expect(body.scrollTop).toBe(HEADING * 2 + ITEM * 10)

		expect(active()).toBe('modules/E')

		expect(label()).toBe('E')
	})

	it('keeps the mark of a jump that the body cannot bring to the top', () => {
		const { body, track, active } = renderSidebar(COMPONENTS)

		tap(track, inBand(4))

		// With no section after the components, Editor is near the end, so the body stops at the end of its content.
		expect(body.scrollTop).toBe(HEADING + ITEM * 9 - VIEW)

		fireEvent.scroll(body)

		expect(active()).toBe('components/E')

		body.scrollTop = 50

		fireEvent.scroll(body)

		expect(active()).toBe('components/B')
	})

	it('follows a slide from mark to mark, and past an end of the rail', () => {
		const { track, active } = renderSidebar()

		press(track, inBand(1))

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(active()).toBe('components/B')

		fireEvent.pointerMove(track, { clientY: inBand(5), pointerId: 1 })

		expect(active()).toBe('components/L')

		fireEvent.pointerMove(track, { clientY: TRACK_TOP + 1000, pointerId: 1 })

		expect(active()).toBe('modules/G')

		fireEvent.pointerMove(track, { clientY: 0, pointerId: 1 })

		expect(active()).toBe('components')

		release(track)

		// A move after the release is a hover, not a slide.
		fireEvent.pointerMove(track, { clientY: inBand(3), pointerId: 1 })

		expect(active()).toBe('components')
	})

	/** The marks of the open components and of the open modules. */
	const LETTERS = ['A', 'B', 'C', 'E', 'L', 'U'].map((letter) => `components/${letter}`)

	const MODULE_LETTERS = ['C', 'E', 'F', 'G'].map((letter) => `modules/${letter}`)

	const MODULES = ['modules', ...MODULE_LETTERS]

	describe('closed components', () => {
		const close = (container: HTMLElement) => {
			const title = getByRole(container, 'button', { name: 'Components' })

			fireEvent.click(title)
		}

		it('fold their dots into their own mark', () => {
			const { container, marks } = renderSidebar()

			close(container)

			expect(marks()).toEqual(['components', ...MODULES])

			close(container)

			expect(marks()).toEqual(['components', ...LETTERS, ...MODULES])
		})

		it('show a letter at the top as their own mark', () => {
			const { container, body, active } = renderSidebar()

			body.scrollTop = 100

			fireEvent.scroll(body)

			close(container)

			expect(active()).toBe('components')
		})

		// A closed section has no dot, so the dot goes past it to the next letter.
		it('give the top of the body to the next letter', () => {
			const { container, body, active } = renderSidebar()

			close(container)

			body.scrollTop = 1

			fireEvent.scroll(body)

			expect(active()).toBe('modules/C')
		})
	})

	// While a pen slides, the touch of a palm is a primary press too.
	it('keeps a pen slide from a palm that lands on the rail', () => {
		const { track, active } = renderSidebar()

		press(track, inBand(1), 'pen')

		const palm = { pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(track, { ...palm, clientY: inBand(5) })

		fireEvent.pointerMove(track, { ...palm, clientY: inBand(4) })

		expect(active()).toBe('components/A')

		fireEvent.pointerUp(track, { pointerId: 2 })

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(active()).toBe('components/B')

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

		it('gives the current section a wash for a hold, and not for a tap', async ({ clock }) => {
			const { container, rail, track, active } = renderSidebar()

			fireEvent.click(getByRole(container, 'button', { name: 'Components' }))

			const { wash } = sectionTint('components')

			const washed = () =>
				rail.querySelector('[data-mark="components"] > span')?.className.includes(wash)

			tap(track, inBand(0))

			expect(active()).toBe('components')

			await clock.advance(HOLD_DELAY)

			expect(washed()).toBe(false)

			press(track, inBand(0))

			expect(washed()).toBe(false)

			await clock.advance(HOLD_DELAY)

			expect(washed()).toBe(true)

			release(track)

			expect(washed()).toBe(false)
		})

		it('gives the dot under a mouse the tint of the current dot', () => {
			const { rail, track } = renderSidebar()

			const solid = (key: string) =>
				rail
					.querySelector(`[data-mark="${key}"] > span:first-child`)
					?.className.split(' ')
					.includes('bg-current')

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			expect(solid('components/B')).toBe(true)

			expect(solid('components/C')).toBe(false)

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(3) })

			expect(solid('components/B')).toBe(false)

			expect(solid('components/C')).toBe(true)

			fireEvent.pointerLeave(track, mouse)

			expect(solid('components/C')).toBe(false)
		})

		it('gives the icon under a mouse a wash', () => {
			const { rail, track } = renderSidebar()

			const washed = (section: string) =>
				rail
					.querySelector(`[data-mark="${section}"] > span`)
					?.className.includes(sectionTint(section).wash)

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(7) })

			expect(washed('modules')).toBe(true)

			expect(washed('components')).toBe(false)

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(2) })

			expect(washed('modules')).toBe(false)

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(0) })

			expect(washed('components')).toBe(true)

			fireEvent.pointerLeave(track, mouse)

			expect(washed('components')).toBe(false)
		})

		it('shows the dots of the section under a hold only, and moves them with a slide', async ({
			clock,
		}) => {
			const { track, lined } = renderSidebar()

			press(track, inBand(1))

			expect([...LETTERS, ...MODULE_LETTERS].every(lined)).toBe(true)

			await clock.advance(HOLD_DELAY)

			expect(LETTERS.some(lined)).toBe(false)

			expect(MODULE_LETTERS.every(lined)).toBe(true)

			// The icon of the modules brings their dots, and the components go back to their line.
			fireEvent.pointerMove(track, { clientY: inBand(7), pointerId: 1 })

			expect(LETTERS.every(lined)).toBe(true)

			expect(MODULE_LETTERS.some(lined)).toBe(false)

			release(track)

			expect([...LETTERS, ...MODULE_LETTERS].every(lined)).toBe(true)
		})

		it('shows the dots of the section under a mouse only', () => {
			const { track, lined } = renderSidebar()

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			expect(LETTERS.some(lined)).toBe(false)

			expect(MODULE_LETTERS.every(lined)).toBe(true)

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(8) })

			expect(LETTERS.every(lined)).toBe(true)

			expect(MODULE_LETTERS.some(lined)).toBe(false)

			fireEvent.pointerLeave(track, mouse)

			expect([...LETTERS, ...MODULE_LETTERS].every(lined)).toBe(true)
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

	// A mouse that is not pressed shows the bubble of the mark under it, and the
	// bubble follows it from mark to mark. It goes away when the mouse leaves.
	it('shows the bubble of the mark under a mouse', () => {
		const { track, bubble, label } = renderSidebar()

		const mouse = { pointerId: 1, pointerType: 'mouse' }

		fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

		expect(bubble()).toBe(true)

		expect(label()).toBe('B')

		fireEvent.pointerMove(track, { ...mouse, clientY: inBand(7) })

		expect(label()).toBe('Modules')

		fireEvent.pointerLeave(track, mouse)

		expect(bubble()).toBe(false)
	})

	it('names the section of a section mark in the bubble', () => {
		const { track, label } = renderSidebar()

		tap(track, inBand(7))

		expect(label()).toBe('Modules')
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

		expect(active()).toBe('components/A')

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

		// Two icons of 1.75rem keep their height, and ten dots shrink to 0.375rem: 7.25rem.
		it('shows each mark while each dot keeps half of its height', () => {
			const { marks } = shorten(7.25)

			expect(marks()).toEqual(['components', ...LETTERS, ...MODULES])
		})

		it('shows the sections only when the dots do not fit', () => {
			const { marks } = shorten(7.2)

			expect(marks()).toEqual(['components', 'modules'])
		})

		it('shows no mark when the sections do not fit', () => {
			const { rail } = shorten(3.4)

			expect(rail.querySelector('[data-slot="index-rail-track"]')).toBeNull()
		})
	})
})

// The reader chooses the rail, the rail with the icons of the sections, the
// icons only, or no rail in the settings. The choice is stored, and the docs server marks the
// root element with it, so the first paint has the final layout.
describe('the choice of the rail', () => {
	afterEach(() => {
		localStorage.clear()

		clearCookies()

		document.documentElement.classList.remove(
			'docs-rail-rail-icons',
			'docs-rail-icons',
			'docs-rail-none',
		)
	})

	/** Whether the mark of `section` shows its icon, or is a gap. */
	const showsIcon = (container: HTMLElement, section: string) =>
		container.querySelector(`[data-mark="${section}"]`)?.classList.contains('h-7')

	it('shows the rail without the icons by default, with a gap for each section', () => {
		const { container, marks } = renderSidebar()

		expect(marks()).toHaveLength(12)

		expect(showsIcon(container, 'components')).toBe(false)

		expect(container.querySelector('[data-mark="components"]')).toHaveClass('h-2')

		expect(container.querySelector('[data-mark="components"] > span')).toHaveClass('hidden')
	})

	// A gap shows nothing, so a mouse on it shows no bubble. A dot shows its bubble.
	it('shows no bubble for a mouse on the gap of a section', () => {
		const { track, bubble, label } = renderSidebar()

		const mouse = { pointerId: 1, pointerType: 'mouse' }

		fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(7) })

		expect(bubble()).toBe(false)

		fireEvent.pointerMove(track, { ...mouse, clientY: inBand(2) })

		expect(bubble()).toBe(true)

		expect(label()).toBe('B')

		fireEvent.pointerMove(track, { ...mouse, clientY: inBand(7) })

		expect(bubble()).toBe(false)
	})

	it('shows the icon of each section on the rail with the icons', () => {
		localStorage.setItem('docs-rail', 'rail-icons')

		const { container, marks } = renderSidebar()

		expect(marks()).toHaveLength(12)

		expect(showsIcon(container, 'components')).toBe(true)

		expect(showsIcon(container, 'modules')).toBe(true)
	})

	it('gives the gap the icon of its section with a root class of a choice with icons', () => {
		expect(RAIL_RULES).toContain(
			':root.docs-rail-rail-icons [data-slot="index-rail"] [data-docs-rail-icon]{height:1.75rem}',
		)

		expect(RAIL_RULES).toContain(
			':root.docs-rail-icons [data-slot="index-rail"] [data-docs-rail-icon]>*{display:flex}',
		)
	})

	it('shows the icons of the sections only, and the bubble of an icon', async ({ clock }) => {
		localStorage.setItem('docs-rail', 'icons')

		const { track, marks, bubble, label } = renderSidebar()

		expect(marks()).toEqual(['components', 'modules'])

		// The second icon is below the first: 1.75rem down, at the center of its band.
		press(track, TRACK_TOP + ICON + ICON / 2)

		await clock.advance(HOLD_DELAY)

		expect(bubble()).toBe(true)

		expect(label()).toContain('Modules')

		release(track)
	})

	it('shows no rail, and the body keeps the padding of the sidebar', () => {
		localStorage.setItem('docs-rail', 'none')

		const { container } = render(sidebar(PAGES))

		expect(container.querySelector('[data-slot="index-rail"]')).toBeNull()

		expect(container.querySelector('[data-slot="sidebar-body"]')?.parentElement).not.toHaveClass(
			'-me-4',
		)
	})

	it('renders the whole rail in the server markup, which the root class then trims', () => {
		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar(PAGES))

		expect(markup.querySelector('[data-docs-rail]')).not.toBeNull()

		expect(markup.querySelector('style')?.textContent).toContain(RAIL_RULES)
	})

	// The letters leave in the render after hydration, and their exit runs. The
	// root class must still hide them, or they show again and the icons move.
	it('keeps the root class while it gives the stored choice', () => {
		document.documentElement.classList.add('docs-rail-icons')

		writeCookie('docs-rail', 'icons')

		renderSidebar()

		expect(document.documentElement).toHaveClass('docs-rail-icons')
	})

	it('removes the root class when the reader changes the choice', () => {
		document.documentElement.classList.add('docs-rail-none')

		writeCookie('docs-rail', 'none')

		const { container } = render(
			<>
				{sidebar(PAGES)}
				<RailModeField />
			</>,
		)

		fireEvent.click(getByRole(container, 'combobox', { name: 'Sidebar navigation' }))

		fireEvent.click(getByRole(document.body, 'option', { name: 'Rail' }))

		expect(document.documentElement).not.toHaveClass('docs-rail-none')

		expect(container.querySelector('[data-slot="index-rail"]')).not.toBeNull()
	})

	// A copy of the sidebar that mounts after the change, as in a drawer that
	// opens, must not find the class of the load.
	it('removes the root class on a change in another tab', () => {
		document.documentElement.classList.add('docs-rail-none')

		writeCookie('docs-rail', 'none')

		const { container } = render(sidebar(PAGES))

		writeCookie('docs-rail', 'rail')

		act(() => {
			window.dispatchEvent(new StorageEvent('storage', { key: 'docs-rail', newValue: 'rail' }))
		})

		expect(document.documentElement).not.toHaveClass('docs-rail-none')

		expect(container.querySelector('[data-slot="index-rail"]')).not.toBeNull()
	})

	it('changes the rail from the settings, and stores the choice', () => {
		const { container } = render(
			<>
				{sidebar(PAGES)}
				<RailModeField />
			</>,
		)

		const picker = getByRole(container, 'combobox', { name: 'Sidebar navigation' })

		expect(picker).toHaveTextContent('Rail')

		fireEvent.click(picker)

		fireEvent.click(getByRole(document.body, 'option', { name: 'None' }))

		expect(container.querySelector('[data-slot="index-rail"]')).toBeNull()

		expect(localStorage.getItem('docs-rail')).toBe('none')

		expect(document.cookie).toContain('docs-rail=none')
	})
})

describe('railRootClasses', () => {
	it.each([
		['docs-rail=icons', ['docs-rail-icons']],
		['docs-rail=rail-icons', ['docs-rail-rail-icons']],
		['theme=dark; docs-rail=none', ['docs-rail-none']],
		['docs-rail=rail', []],
		['docs-rail=bad', []],
		['', []],
	])('gives the class of the choice in %j', (cookies, classes) => {
		expect(railRootClasses(cookies)).toEqual(classes)
	})
})
