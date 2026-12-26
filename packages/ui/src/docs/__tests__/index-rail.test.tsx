import { act, fireEvent, getByRole, render, renderHook } from '@testing-library/react'
import type { PointerEvent } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, vi } from 'vitest'
import { clearCookies } from '../../__tests__/helpers/clear-cookies'
import { it, onFakeClock } from '../../__tests__/helpers/fake-clock'
import { tick } from '../../__tests__/helpers/frames'
import { writeCookie } from '../../core/cookie.ts'
import { UIProvider } from '../../providers/ui'
import { clamp } from '../../utilities/clamp.ts'
import { RAIL_PARTS, RAIL_RULES, railHeightRules, railRootClasses } from '../app/index-rail/mode.ts'
import {
	bandAt,
	getEntries,
	getGroups,
	getHeights,
	getLetters,
	hasGap,
	toKey,
} from '../app/index-rail/model.ts'
import { DOT_REVEAL, HOLD_DELAY, useRailGesture } from '../app/index-rail/use-rail-gesture.ts'
import { RailModeField } from '../app/rail-mode-field.tsx'
import { sectionTint } from '../app/section-icon.tsx'
import { DocsSidebar } from '../app/sidebar.tsx'
import type { PageLink } from '../plugin/pages.ts'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// The index rail of the docs sidebar. With the icons, it has a mark for each
// section, and a dot for each letter of each open section after its own.
// Without the icons, it has the dots only. Each mark has a band as high as the
// mark, so a press selects exactly one mark, and a slide moves from mark to
// mark. A selection scrolls the body to the section or to the first page of
// the section with the letter. A short rail shows the sections only, and a
// shorter rail shows no mark.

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
 * of its content, as a browser clamps it.
 */
function layOut(body: HTMLElement) {
	let scroll = 0

	let y = 0

	const place = (element: Element, top: number, height: number) => {
		Object.defineProperty(element, 'getBoundingClientRect', {
			value: () => DOMRect.fromRect({ y: top - scroll, width: 200, height }),
		})
	}

	for (const section of body.querySelectorAll('[data-slot="sidebar-section"]')) {
		const items = section.querySelectorAll('[data-slot="sidebar-item"]')

		place(section, y, HEADING + items.length * ITEM)

		y += HEADING

		for (const item of items) {
			place(item, y, ITEM)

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
	const { container, unmount } = render(sidebar(pages, pathname))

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

	const label = () => rail.querySelector('[data-slot="index-rail-bubble"]')?.textContent

	const selected = () => readMark(rail.querySelector('[data-selected]'))

	const bubble = () =>
		rail.querySelector('[data-slot="index-rail-bubble"]')?.hasAttribute('data-visible')

	// Whether the letters of the section of the letter `key` draw the line, in place of their dots.
	const lined = (key: string) =>
		rail
			.querySelector(`[data-docs-rail]:has(> [data-mark="${key}"])`)
			?.className.includes('before:w-px') ?? false

	return { container, unmount, body, rail, track, selected, bubble, marks, label, lined }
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

	const WITH_ICONS = RAIL_PARTS['rail-icons']

	it('gives each section, with the letters of each open section', () => {
		expect(getGroups(SECTIONS, isModules, WITH_ICONS)).toEqual([
			{ section: 'components', letters: [] },
			{ section: 'modules', letters: ['C', 'E', 'F', 'G'] },
		])
	})

	// Two icons of 1.75rem and four dots of 0.375rem at the smallest: 5rem for
	// the letters, and 3.5rem for the sections only.
	it('gives the heights of the letters and of the sections with the icons', () => {
		expect(getHeights(SECTIONS, isModules, WITH_ICONS)).toEqual({ letters: 5, sections: 3.5 })
	})

	// Without the icons, four dots of 0.375rem at the smallest: 1.5rem. No
	// section with letters comes before the modules, so no gap is above them.
	// The sections without letters have no entry, so both heights are the same.
	it('gives one height without the icons', () => {
		expect(getHeights(SECTIONS, isModules, RAIL_PARTS.rail)).toEqual({
			letters: 1.5,
			sections: 1.5,
		})

		// A gap of 0.5rem comes before the modules, after the letters of the components.
		expect(getHeights(SECTIONS, () => true, RAIL_PARTS.rail)).toEqual({
			letters: 4.25,
			sections: 4.25,
		})
	})

	// A gap is not an entry, so a rail without the icons and no open section has no entry.
	it('gives no entry without the icons when no section is open', () => {
		expect(
			getEntries(
				getGroups(SECTIONS, () => false, RAIL_PARTS.rail),
				RAIL_PARTS.rail,
			),
		).toEqual([])

		expect(getGroups(SECTIONS, () => false, WITH_ICONS)).toHaveLength(2)
	})

	it('gives the sections only without the letters, and no entry with neither part', () => {
		expect(getGroups(SECTIONS, isModules, RAIL_PARTS.icons)).toEqual([
			{ section: 'components', letters: [] },
			{ section: 'modules', letters: [] },
		])

		expect(getEntries(getGroups(SECTIONS, isModules, RAIL_PARTS.none), RAIL_PARTS.none)).toEqual([])
	})
})

describe('hasGap', () => {
	const group = (section: string, letters: string[]) => ({ section, letters })

	// A gap is between two sections, so it comes only after a section with letters.
	it('gives a gap only to a section after a section with letters', () => {
		const groups = [
			group('a', []),
			group('b', []),
			group('c', ['A']),
			group('d', []),
			group('e', ['B']),
		]

		expect(groups.map((_, index) => hasGap(groups, index))).toEqual([
			false,
			false,
			false,
			true,
			true,
		])
	})
})

describe('getEntries', () => {
	it('gives each section, with its letters after it', () => {
		expect(
			getEntries(
				[
					{ section: 'components', letters: [] },
					{ section: 'modules', letters: ['C', 'E'] },
				],
				RAIL_PARTS['rail-icons'],
			),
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

	it('gives a mark to the letter of a section with one letter', () => {
		const { marks } = renderSidebar([...PAGES, page('structure', 'Flex')])

		expect(marks()).toContain('structure/F')
	})

	it('selects the mark whose band holds the press, at each edge of the band', () => {
		const { track, selected } = renderSidebar()

		tap(track, inBand(3, 0))

		expect(selected()).toBe('components/C')

		tap(track, inBand(3, DOT - 0.1))

		expect(selected()).toBe('components/C')

		tap(track, inBand(4, 0))

		expect(selected()).toBe('components/E')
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
		const { body, track, selected } = renderSidebar([
			...PAGES,
			page('structure', 'Box'),
			page('structure', 'Flex'),
			page('structure', 'Stack'),
			page('structure', 'Split'),
		])

		tap(track, inBand(7))

		// The modules come after the heading and the nine components.
		expect(body.scrollTop).toBe(HEADING + ITEM * 9)

		expect(selected()).toBe('modules')

		body.scrollTop = 150

		tap(track, inBand(0))

		expect(body.scrollTop).toBe(0)

		expect(selected()).toBe('components')
	})

	it('scrolls the first page of the letter in its own section', () => {
		const { body, track, selected, label } = renderSidebar([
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

		expect(selected()).toBe('modules/E')

		expect(label()).toBe('E')
	})

	// A press has no active state on the rail: the dot that it selects keeps the soft tint.
	it('gives the dot that a press selects no tint of its own', () => {
		const { rail, track } = renderSidebar()

		const tint = (key: string) =>
			rail.querySelector(`[data-mark="${key}"] > span:first-child`)?.className.split(' ')

		press(track, inBand(2))

		expect(tint('components/B')).toContain('bg-current/40')

		release(track)
	})

	it('follows a slide from mark to mark, and past an end of the rail', () => {
		const { track, selected } = renderSidebar()

		press(track, inBand(1))

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(selected()).toBe('components/B')

		fireEvent.pointerMove(track, { clientY: inBand(5), pointerId: 1 })

		expect(selected()).toBe('components/L')

		fireEvent.pointerMove(track, { clientY: TRACK_TOP + 1000, pointerId: 1 })

		expect(selected()).toBe('modules/G')

		fireEvent.pointerMove(track, { clientY: 0, pointerId: 1 })

		expect(selected()).toBe('components')

		release(track)

		// A move after the release is a hover, not a slide.
		fireEvent.pointerMove(track, { clientY: inBand(3), pointerId: 1 })

		expect(selected()).toBe('components')
	})

	// The one-axis touch rule: a finger slides only once it drags along the rail,
	// past the slop of a tap. A mouse does not pan, so it slides from its first move.
	it('slides a touch only past the slop of a tap, and a mouse at once', () => {
		const { track, selected } = renderSidebar()

		press(track, inBand(1, DOT - 1))

		// Into the next band, but inside the slop.
		fireEvent.pointerMove(track, { clientY: inBand(2, 2), pointerId: 1 })

		expect(selected()).toBe('components/A')

		fireEvent.pointerMove(track, { clientY: inBand(2, 10), pointerId: 1 })

		expect(selected()).toBe('components/B')

		release(track)

		press(track, inBand(1, DOT - 1), 'mouse')

		fireEvent.pointerMove(track, { clientY: inBand(2, 2), pointerId: 1, pointerType: 'mouse' })

		expect(selected()).toBe('components/B')

		release(track)
	})

	// A move across the rail is the pan of the browser, so the gesture ends.
	it('ends the gesture of a touch that moves across the rail', () => {
		const { track, selected, bubble } = renderSidebar()

		press(track, inBand(1))

		fireEvent.pointerMove(track, { clientX: 20, clientY: inBand(1), pointerId: 1 })

		fireEvent.pointerMove(track, { clientX: 20, clientY: inBand(4), pointerId: 1 })

		expect(selected()).toBe('components/A')

		expect(bubble()).toBe(false)
	})

	// Escape and a context menu end the gesture at the entry that it selected last.
	it.each([
		['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
		['a context menu', () => fireEvent.contextMenu(window)],
	])('ends the gesture of a mouse on %s', (_name, cancel) => {
		const { track, selected } = renderSidebar()

		press(track, inBand(1), 'mouse')

		cancel()

		fireEvent.pointerMove(track, {
			clientY: inBand(4),
			pointerId: 1,
			pointerType: 'mouse',
			buttons: 1,
		})

		expect(selected()).toBe('components/A')

		release(track)
	})

	// A touch that holds still sends a context menu on Android, and the hold
	// shows the bubble.
	it('keeps the gesture of a touch through a context menu', () => {
		const { track, selected } = renderSidebar()

		press(track, inBand(1))

		fireEvent.contextMenu(window)

		fireEvent.pointerMove(track, { clientY: inBand(4), pointerId: 1, pointerType: 'touch' })

		expect(selected()).toBe('components/E')

		release(track)
	})

	// A rail that leaves the page during a gesture gives Escape back to the page.
	it('releases its claim of Escape when it unmounts during a gesture', () => {
		const { track, unmount } = renderSidebar()

		press(track, inBand(1), 'mouse')

		unmount()

		expect(fireEvent.keyDown(window, { key: 'Escape' })).toBe(true)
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
	})

	// While a pen slides, the touch of a palm is a primary press too.
	it('keeps a pen slide from a palm that lands on the rail', () => {
		const { track, selected } = renderSidebar()

		press(track, inBand(1), 'pen')

		const palm = { pointerId: 2, pointerType: 'touch', isPrimary: true, button: 0 }

		fireEvent.pointerDown(track, { ...palm, clientY: inBand(5) })

		fireEvent.pointerMove(track, { ...palm, clientY: inBand(4) })

		expect(selected()).toBe('components/A')

		fireEvent.pointerUp(track, { pointerId: 2 })

		fireEvent.pointerMove(track, { clientY: inBand(2), pointerId: 1 })

		expect(selected()).toBe('components/B')

		release(track)
	})

	// A finger on the rail covers the marks under it, so a coarse pointer keeps the bubble 2rem off the track.
	it('keeps the bubble near the track for a fine pointer and clear of a finger for a coarse pointer', () => {
		const { rail } = renderSidebar()

		expect(rail.querySelector('[data-slot="index-rail-bubble"]')).toHaveClass(
			'me-2',
			'pointer-coarse:me-8',
		)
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

		it('gives the section of a touch no wash, for a tap or a hold', async ({ clock }) => {
			const { container, rail, track, selected } = renderSidebar()

			fireEvent.click(getByRole(container, 'button', { name: 'Components' }))

			const { wash } = sectionTint('components')

			const washed = () =>
				rail.querySelector('[data-mark="components"] > span')?.className.includes(wash)

			tap(track, inBand(0))

			expect(selected()).toBe('components')

			await clock.advance(HOLD_DELAY)

			expect(washed()).toBe(false)

			press(track, inBand(0))

			expect(washed()).toBe(false)

			await clock.advance(HOLD_DELAY)

			expect(washed()).toBe(false)

			release(track)
		})

		it('gives the dot under a mouse a tint halfway to the solid tint', () => {
			const { rail, track } = renderSidebar()

			const hovered = (key: string) =>
				rail
					.querySelector(`[data-mark="${key}"] > span:first-child`)
					?.className.split(' ')
					.includes('bg-current/70')

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			expect(hovered('components/B')).toBe(true)

			expect(hovered('components/C')).toBe(false)

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(3) })

			expect(hovered('components/B')).toBe(false)

			expect(hovered('components/C')).toBe(true)

			fireEvent.pointerLeave(track, mouse)

			expect(hovered('components/C')).toBe(false)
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

	describe('mouse dwell', () => {
		// The case decides how long the mouse stays on the rail.
		onFakeClock()

		// A mouse that is not pressed and that stays shows the bubble of the mark
		// under it. The bubble follows it from mark to mark, and it goes away when
		// the mouse leaves.
		it('shows the bubble of the mark under a mouse that stays for the reveal of the dots', async ({
			clock,
		}) => {
			const { track, bubble, label } = renderSidebar()

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			await clock.advance(DOT_REVEAL - 1)

			expect(bubble()).toBe(false)

			await clock.advance(1)

			expect(bubble()).toBe(true)

			expect(label()).toBe('B')

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(7) })

			expect(bubble()).toBe(true)

			expect(label()).toBe('Modules')

			fireEvent.pointerLeave(track, mouse)

			expect(bubble()).toBe(false)
		})

		// A mouse that crosses the rail on its way to the sidebar shows no bubble,
		// and the next hover waits again.
		it('shows no bubble for a mouse that crosses the rail', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			await clock.advance(DOT_REVEAL - 1)

			fireEvent.pointerLeave(track, mouse)

			await clock.advance(DOT_REVEAL)

			expect(bubble()).toBe(false)

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			await clock.advance(DOT_REVEAL - 1)

			expect(bubble()).toBe(false)

			fireEvent.pointerLeave(track, mouse)
		})

		// The bubble fades out with the entry that it showed last. The last selection
		// is in another section, and it does not show in the bubble as it fades.
		it('keeps the entry of the bubble as it fades after a mouse leaves', async ({ clock }) => {
			const { track, bubble, label } = renderSidebar()

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			tap(track, inBand(2))

			expect(label()).toBe('B')

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(8) })

			await clock.advance(DOT_REVEAL)

			expect(bubble()).toBe(true)

			expect(label()).toBe('C')

			fireEvent.pointerLeave(track, mouse)

			expect(bubble()).toBe(false)

			expect(label()).toBe('C')
		})

		// A mouse press during the wait follows the rules of a touch: the bubble
		// shows when the press stays for the hold, not at once.
		it('shows the bubble of a mouse press during the wait after the hold', async ({ clock }) => {
			const { track, bubble } = renderSidebar()

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			press(track, inBand(2), 'mouse')

			await clock.advance(HOLD_DELAY - 1)

			expect(bubble()).toBe(false)

			await clock.advance(1)

			expect(bubble()).toBe(true)

			release(track)
		})

		// A mouse keeps its hover while it presses: the dot keeps its tint, and the
		// bubble stays. The hover follows a slide.
		it('keeps the hover of a mouse through a press and a slide', async ({ clock }) => {
			const { rail, track, bubble, label } = renderSidebar()

			const tint = (key: string) =>
				rail.querySelector(`[data-mark="${key}"] > span:first-child`)?.className.split(' ')

			const mouse = { pointerId: 1, pointerType: 'mouse' }

			fireEvent.pointerEnter(track, { ...mouse, clientY: inBand(2) })

			await clock.advance(DOT_REVEAL)

			press(track, inBand(2), 'mouse')

			expect(tint('components/B')).toContain('bg-current/70')

			expect(bubble()).toBe(true)

			expect(label()).toBe('B')

			fireEvent.pointerMove(track, { ...mouse, clientY: inBand(3) })

			expect(tint('components/C')).toContain('bg-current/70')

			expect(label()).toBe('C')

			release(track)

			expect(bubble()).toBe(true)
		})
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
		const { body, track, selected } = renderSidebar()

		fireEvent.pointerDown(track, {
			clientY: inBand(3),
			...init,
			isPrimary: true,
			pointerId: 1,
			pointerType: 'mouse',
		})

		expect(selected()).toBeUndefined()

		expect(body.scrollTop).toBe(0)
	})

	// jsdom has no container queries, so the docs build checks the hidden parts
	// on a short sidebar in a browser (`docs-build/index-rail.test.ts`).
	it('hides the parts that its height does not hold with the rules of its height', () => {
		const { rail } = renderSidebar()

		const scope = `[data-rail-id="${rail.dataset.railId}"]`

		expect(rail.classList.contains('@container-size')).toBe(true)

		// Two icons of 1.75rem keep their height, and ten dots shrink to 0.375rem: 7.25rem.
		const rules = rail.querySelector('style')?.textContent

		const root = ':root:not(.docs-rail-icons,.docs-rail-none)'

		expect(rules).toContain(
			`@container index-rail (height<7.25rem){${root} ${scope} [data-docs-rail]{display:none}}`,
		)

		expect(rules).toContain(
			`@container index-rail (height<3.5rem){${root} ${scope} [data-slot="index-rail-track"]{display:none}}`,
		)

		// In the panel, the row is a size container, and the rail hides with its room.
		expect(rules).toContain(
			`@container index-rail-row (height<3.5rem){${root} ${scope}{display:none}}`,
		)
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

	/** The place of the icon of the section at `index`: a mark with its icon, or a gap. */
	const iconPlace = (container: HTMLElement, index: number) =>
		container.querySelectorAll('[data-slot="index-rail"] [data-docs-rail-icon]')[index]

	/** Whether the section at `index` shows its icon, or is a gap. */
	const showsIcon = (container: HTMLElement, index: number) =>
		iconPlace(container, index)?.classList.contains('h-7')

	it('shows the rail without the icons by default, with a gap for each section', () => {
		const { container, marks } = renderSidebar()

		// A gap is not a mark, so the rail has the letters only.
		expect(marks()).toHaveLength(10)

		expect(marks().every((key) => key?.includes('/'))).toBe(true)

		expect(showsIcon(container, 0)).toBe(false)

		// A gap is between two sections, so the first section has no gap.
		expect(iconPlace(container, 0)).toHaveClass('h-0')

		expect(iconPlace(container, 1)).toHaveClass('h-2')

		expect(iconPlace(container, 0)?.firstElementChild).toHaveClass('hidden')
	})

	// A gap is not a mark, so a slide goes from the last letter of a section to
	// the first letter of the next one, and the bubble shows no section.
	it('slides from section to section across a gap with the letters only', () => {
		const { track, label } = renderSidebar()

		// Each mark is a letter, one dot high.
		const inLetter = (index: number) => TRACK_TOP + DOT * index + DOT / 2

		press(track, inLetter(4))

		fireEvent.pointerMove(track, { clientY: inLetter(5), pointerId: 1 })

		expect(label()).toBe('U')

		fireEvent.pointerMove(track, { clientY: inLetter(6), pointerId: 1 })

		expect(label()).toBe('C')

		release(track)
	})

	it('shows the icon of each section on the rail with the icons', () => {
		localStorage.setItem('docs-rail', 'rail-icons')

		const { container, marks } = renderSidebar()

		expect(marks()).toHaveLength(12)

		expect(showsIcon(container, 0)).toBe(true)

		expect(showsIcon(container, 1)).toBe(true)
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

	/** Whether the rail takes its room, as wide as a mark, in the end padding of the sidebar. */
	const takesRoom = (container: HTMLElement) => {
		const rail = container.querySelector('[data-slot="index-rail"]')

		return rail?.classList.contains('-me-4') && rail.classList.contains('w-7')
	}

	it('shows no rail, and the body keeps the padding of the sidebar', () => {
		localStorage.setItem('docs-rail', 'none')

		const { container } = render(sidebar(PAGES))

		expect(container.querySelector('[data-slot="index-rail-track"]')).toBeNull()

		expect(takesRoom(container)).toBe(false)
	})

	// The rail without the icons has no mark while each section is closed. The
	// server does not know the open sections, so the room stays, and the body
	// does not move after the first paint.
	it('keeps the room of the rail while the rail has no mark', () => {
		const { container } = render(sidebar(PAGES))

		expect(takesRoom(container)).toBe(true)

		for (const title of container.querySelectorAll('[data-slot="collapse-trigger"]')) {
			fireEvent.click(title)
		}

		expect(container.querySelector('[data-slot="index-rail-track"]')).toBeNull()

		expect(takesRoom(container)).toBe(true)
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

		fireEvent.click(getByRole(container, 'combobox', { name: 'Navigation' }))

		fireEvent.click(getByRole(document.body, 'option', { name: 'Rail' }))

		expect(document.documentElement).not.toHaveClass('docs-rail-none')

		expect(container.querySelector('[data-slot="index-rail-track"]')).not.toBeNull()
	})

	// A copy of the sidebar that mounts after the change, as in a drawer that
	// opens, must not find the class of the load.
	it('removes the root class on a change in another tab', async ({ signal }) => {
		document.documentElement.classList.add('docs-rail-none')

		writeCookie('docs-rail', 'none')

		const { container } = render(sidebar(PAGES))

		// The write of another tab comes in a later task.
		await tick()

		signal.throwIfAborted()

		writeCookie('docs-rail', 'rail')

		act(() => {
			window.dispatchEvent(new StorageEvent('storage', { key: 'docs-rail', newValue: 'rail' }))
		})

		expect(document.documentElement).not.toHaveClass('docs-rail-none')

		expect(container.querySelector('[data-slot="index-rail-track"]')).not.toBeNull()
	})

	it('changes the rail from the settings, and stores the choice', () => {
		const { container } = render(
			<>
				{sidebar(PAGES)}
				<RailModeField />
			</>,
		)

		const picker = getByRole(container, 'combobox', { name: 'Navigation' })

		expect(picker).toHaveTextContent('Rail')

		fireEvent.click(picker)

		fireEvent.click(getByRole(document.body, 'option', { name: 'None' }))

		expect(container.querySelector('[data-slot="index-rail-track"]')).toBeNull()

		expect(localStorage.getItem('docs-rail')).toBe('none')

		expect(document.cookie).toContain('docs-rail=none')
	})
})

describe('railHeightRules', () => {
	const heights = ({ icons, letters }: { icons: boolean; letters: boolean }) => ({
		letters: (icons ? 4 : 2) + (letters ? 1 : 0),
		sections: icons ? 4 : 2 + (letters ? 1 : 0),
	})

	// The server markup has the default rail, and the root class has the stored
	// choice until the choice changes. The rules of each choice apply while the
	// root class has it, and the rules of the render while no root class has another choice.
	it('gives the rules of the rendered choice and of each choice of a root class', () => {
		expect(railHeightRules('.rail', 'rail', heights)).toBe(
			[
				'@container index-rail (height<3rem){:root:not(.docs-rail-rail-icons,.docs-rail-icons,.docs-rail-none) .rail [data-slot="index-rail-track"]{display:none}}',
				'@container index-rail-row (height<3rem){:root:not(.docs-rail-rail-icons,.docs-rail-icons,.docs-rail-none) .rail{display:none}}',
				'@container index-rail (height<5rem){:root.docs-rail-rail-icons .rail [data-docs-rail]{display:none}}',
				'@container index-rail (height<4rem){:root.docs-rail-rail-icons .rail [data-slot="index-rail-track"]{display:none}}',
				'@container index-rail-row (height<4rem){:root.docs-rail-rail-icons .rail{display:none}}',
				'@container index-rail (height<4rem){:root.docs-rail-icons .rail [data-slot="index-rail-track"]{display:none}}',
				'@container index-rail-row (height<4rem){:root.docs-rail-icons .rail{display:none}}',
			].join(''),
		)
	})

	it('gives no rule to a choice with no part', () => {
		expect(railHeightRules('.rail', 'none', heights)).not.toContain(':root:not(')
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
