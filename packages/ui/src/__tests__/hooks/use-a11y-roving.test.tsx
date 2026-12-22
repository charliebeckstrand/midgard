import { renderHook, waitFor } from '@testing-library/react'
import type { RefObject } from 'react'
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import {
	clearVirtualActive,
	clearVirtualActiveIndexed,
	isVirtualTopMatchSeated,
	queryItems,
	seedVirtualTopMatch,
	setVirtualActive,
	setVirtualActiveIndexed,
	useA11yRoving,
} from '../../hooks/a11y/use-a11y-roving'
import { NO_HOVER_QUERY } from '../../utilities/media-query'
import { attach, makeKeyEvent, mockDomGeometry, present, stubMatchMedia } from '../helpers'

describe('queryItems', () => {
	it('returns empty array for null container', () => {
		expect(queryItems(null, 'button')).toEqual([])
	})

	it('returns matching elements', () => {
		const container = document.createElement('div')

		container.innerHTML = '<button>A</button><button>B</button><span>C</span>'

		const items = queryItems(container, 'button')

		expect(items).toHaveLength(2)
	})
})

describe('setVirtualActive', () => {
	function makeItems(count: number) {
		const items = Array.from({ length: count }, (_, index) => {
			const option = document.createElement('div')

			option.setAttribute('role', 'option')

			option.id = `opt-${index}`

			return option
		})

		const owner = document.createElement('input')

		return { items, owner }
	}

	it('moves data-active and mirrors aria-selected + aria-activedescendant', () => {
		const { items, owner } = makeItems(3)

		setVirtualActive(items, 0, { current: owner })

		expect(items[0]).toHaveAttribute('data-active')

		expect(items[0]?.getAttribute('aria-selected')).toBe('true')

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-0')

		setVirtualActive(items, 1, { current: owner })

		expect(items[0]).not.toHaveAttribute('data-active')

		expect(items[0]?.getAttribute('aria-selected')).toBe('false')

		expect(items[1]?.getAttribute('aria-selected')).toBe('true')

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-1')
	})

	it('clears the active state and aria-activedescendant on a negative index', () => {
		const { items, owner } = makeItems(3)

		setVirtualActive(items, 1, { current: owner })

		setVirtualActive(items, -1, { current: owner })

		expect(items.some((item) => item.hasAttribute('data-active'))).toBe(false)

		expect(items[1]?.getAttribute('aria-selected')).toBe('false')

		expect(owner).not.toHaveAttribute('aria-activedescendant')
	})

	it('only toggles data-active when no owner ref is given', () => {
		const { items } = makeItems(3)

		setVirtualActive(items, 0)

		expect(items[0]).toHaveAttribute('data-active')

		expect(items[0]).not.toHaveAttribute('aria-selected')
	})
})

describe('clearVirtualActive', () => {
	it('drops the owner aria-activedescendant (rows already unmounted)', () => {
		const owner = document.createElement('input')

		owner.setAttribute('aria-activedescendant', 'opt-1')

		clearVirtualActive({ current: owner })

		expect(owner).not.toHaveAttribute('aria-activedescendant')
	})
})

function makeLabeledContainer(labels: string[]) {
	const container = document.createElement('div')

	for (const label of labels) {
		const button = document.createElement('button')

		button.setAttribute('role', 'option')

		button.setAttribute('tabindex', '-1')

		button.textContent = label

		container.appendChild(button)
	}

	attach(container)

	return container
}

/** A container of `count` option buttons, labeled by index. */
function makeContainer(count: number) {
	return makeLabeledContainer(Array.from({ length: count }, (_, index) => String(index)))
}

type RovingOptions = Parameters<typeof useA11yRoving>[1]

/** Renders the handler over `container`, matching `[role="option"]` unless `options` say otherwise. */
function renderRoving(container: HTMLElement, options: Partial<RovingOptions> = {}) {
	return renderHook(() => {
		const ref = useRef<HTMLElement>(container)

		return useA11yRoving(ref, { itemSelector: '[role="option"]', ...options })
	}).result
}

/**
 * A `VirtualItemSource` of `count` items with a spy `scrollToIndex`. The key
 * of index `i` is `${prefix}-${i}`, and `overrides` spread last.
 */
function makeSource(
	count: number,
	overrides: Partial<VirtualItemSource> = {},
	prefix = 'opt',
): VirtualItemSource {
	return {
		count,
		getKey: (index) => `${prefix}-${index}`,
		scrollToIndex: vi.fn(),
		...overrides,
	}
}

/**
 * Appends a `role="option"` row to `container`, with `id` as its id and its
 * text. A `focusable` row gets `tabIndex` -1, so that it can take focus.
 */
function mountOption(container: HTMLElement, id: string, { focusable = false } = {}) {
	const row = document.createElement('div')

	row.id = id

	if (focusable) row.tabIndex = -1

	row.setAttribute('role', 'option')

	row.textContent = id

	container.appendChild(row)

	return row
}

describe('useA11yRoving', () => {
	it('returned handler is referentially stable across renders', () => {
		const { result, rerender } = renderHook(() => {
			const ref = useRef<HTMLDivElement>(null)

			return useA11yRoving(ref, { itemSelector: '[role="option"]' })
		})

		const first = result.current

		rerender()

		expect(result.current).toBe(first)
	})

	it('does nothing when the container has no items', () => {
		const empty = attach(document.createElement('div'))

		const result = renderRoving(empty)

		expect(() => result.current(makeKeyEvent('ArrowDown'))).not.toThrow()
	})

	it('focus mode: moves focus to the next item on ArrowDown', () => {
		const container = makeContainer(3)

		const items = container.querySelectorAll('button')

		;(items[0] as HTMLButtonElement).focus()

		const result = renderRoving(container)

		const event = makeKeyEvent('ArrowDown')

		result.current(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(document.activeElement).toBe(items[1])
	})

	it('reads an orientation function at each key', () => {
		const container = makeContainer(3)

		const items = container.querySelectorAll('button')

		;(items[0] as HTMLButtonElement).focus()

		let axis: 'horizontal' | 'vertical' = 'vertical'

		const result = renderRoving(container, { orientation: () => axis })

		result.current(makeKeyEvent('ArrowRight'))

		expect(document.activeElement).toBe(items[0])

		axis = 'horizontal'

		result.current(makeKeyEvent('ArrowRight'))

		expect(document.activeElement).toBe(items[1])
	})

	// Such a chord is for the browser, such as Alt+ArrowLeft for its history.
	it.each([
		['ArrowDown', { altKey: true }],
		['ArrowUp', { ctrlKey: true }],
		['End', { metaKey: true }],
	])('leaves %s with a browser modifier to the browser', (key, modifier) => {
		const container = makeContainer(3)

		const items = container.querySelectorAll('button')

		;(items[0] as HTMLButtonElement).focus()

		const result = renderRoving(container)

		const event = makeKeyEvent(key, modifier)

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(document.activeElement).toBe(items[0])
	})

	it('focus mode: does nothing when no item is focused and focusOnEmpty is false', () => {
		const result = renderRoving(makeContainer(3))

		const event = makeKeyEvent('ArrowDown')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()
	})

	it('focus mode: focuses first item when focusOnEmpty is true and nothing is focused', () => {
		const container = makeContainer(3)

		const result = renderRoving(container, { focusOnEmpty: true })

		result.current(makeKeyEvent('ArrowDown'))

		expect(document.activeElement).toBe(container.querySelectorAll('button')[0])
	})

	it('virtual mode: marks the first item active on ArrowDown when empty', () => {
		const container = makeContainer(3)

		const result = renderRoving(container, { mode: 'virtual' })

		result.current(makeKeyEvent('ArrowDown'))

		const items = container.querySelectorAll('button')

		expect(items[0]).toHaveAttribute('data-active')
	})

	it('virtual mode: moves the active marker between items', () => {
		const container = makeContainer(3)

		const items = Array.from(container.querySelectorAll('button'))

		items[0]?.setAttribute('data-active', '')

		const result = renderRoving(container, { mode: 'virtual' })

		result.current(makeKeyEvent('ArrowDown'))

		expect(items[0]).not.toHaveAttribute('data-active')

		expect(items[1]).toHaveAttribute('data-active')
	})

	it.each<[string, Partial<RovingOptions>, string]>([
		['activation key clicks the active item', {}, 'Enter'],
		// Space (' ') is a listed activation key, so it activates like Enter.
		[
			'any key in an activationKey list clicks the active item',
			{ activationKey: ['Enter', ' '] },
			' ',
		],
	])('virtual mode: %s', (_name, options, key) => {
		const container = makeContainer(3)

		const items = Array.from(container.querySelectorAll('button'))

		items[1]?.setAttribute('data-active', '')

		const clickSpy = vi.fn()

		items[1]?.addEventListener('click', clickSpy)

		const result = renderRoving(container, { mode: 'virtual', ...options })

		result.current(makeKeyEvent(key))

		expect(clickSpy).toHaveBeenCalledTimes(1)
	})

	it.each<[string, boolean, number]>([
		['Tab enters at the first item', false, 0],
		['Shift+Tab enters at the last item', true, 2],
	])('trapTab: %s when the container holds the focus', (_name, shiftKey, expected) => {
		const container = makeContainer(3)

		container.tabIndex = -1

		container.focus()

		renderRoving(container, { trapTab: true }).current(makeKeyEvent('Tab', { shiftKey }))

		expect(document.activeElement).toBe(container.querySelectorAll('button')[expected])
	})

	it('virtual mode: mirrors the active item into aria-selected and aria-activedescendant', () => {
		const container = makeContainer(3)

		const items = Array.from(container.querySelectorAll('button'))

		items.forEach((item, index) => {
			item.id = `opt-${index}`
		})

		const controller = attach(document.createElement('input'))

		const result = renderRoving(container, {
			mode: 'virtual',
			activeDescendantRef: { current: controller },
		})

		result.current(makeKeyEvent('ArrowDown'))

		expect(items[0]?.getAttribute('aria-selected')).toBe('true')

		expect(controller.getAttribute('aria-activedescendant')).toBe('opt-0')

		result.current(makeKeyEvent('ArrowDown'))

		expect(items[0]?.getAttribute('aria-selected')).toBe('false')

		expect(items[1]?.getAttribute('aria-selected')).toBe('true')

		expect(controller.getAttribute('aria-activedescendant')).toBe('opt-1')
	})

	it('virtual mode: leaves ARIA untouched when no activeDescendantRef is given', () => {
		const container = makeContainer(3)

		const items = Array.from(container.querySelectorAll('button'))

		const result = renderRoving(container, { mode: 'virtual' })

		result.current(makeKeyEvent('ArrowDown'))

		expect(items[0]).not.toHaveAttribute('aria-selected')
	})

	it('virtual mode: activation key is a no-op when nothing is active', () => {
		const result = renderRoving(makeContainer(3), { mode: 'virtual' })

		const event = makeKeyEvent('Enter')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()
	})

	it('type-ahead: a letter focuses the matching item when enabled', () => {
		const container = makeLabeledContainer(['Apple', 'Banana', 'Cherry'])

		const items = container.querySelectorAll('button')

		const result = renderRoving(container, { typeahead: true })

		const event = makeKeyEvent('c')

		result.current(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(document.activeElement).toBe(items[2])
	})

	it('type-ahead: an item with aria-labelledby matches by the referenced text, not its own text', () => {
		const container = makeLabeledContainer(['Apple 12', 'Banana'])

		const items = container.querySelectorAll('button')

		const first = present(items[0], 'first item')

		const second = present(items[1], 'second item')

		// The own text of the second item starts with "c", but its label does not.
		second.textContent = ''

		const label = document.createElement('span')

		label.id = 'roving-typeahead-label'

		label.textContent = 'Date'

		const count = document.createElement('span')

		count.textContent = 'Cherry'

		second.append(label, count)

		second.setAttribute('aria-labelledby', label.id)

		first.focus()

		renderRoving(container, { typeahead: true }).current(makeKeyEvent('c'))

		expect(document.activeElement).toBe(first)

		renderRoving(container, { typeahead: true }).current(makeKeyEvent('d'))

		expect(document.activeElement).toBe(second)
	})

	it.each<[string, Partial<RovingOptions>, string]>([
		['printable keys are ignored when disabled', {}, 'b'],
		['a non-matching letter is consumed without moving focus', { typeahead: true }, 'z'],
	])('type-ahead: %s', (_name, options, key) => {
		const result = renderRoving(makeLabeledContainer(['Apple', 'Banana']), options)

		const event = makeKeyEvent(key)

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()
	})
})

describe('useA11yRoving: paging', () => {
	/**
	 * A container of `count` options that scrolls: a scrollport of `viewport` px
	 * and rows of `rowHeight` px, so one page moves `viewport / rowHeight - 1`
	 * rows.
	 */
	function makePagedContainer(count: number, viewport: number, rowHeight: number) {
		const container = makeContainer(count)

		container.style.overflowY = 'auto'

		mockDomGeometry(container, { clientHeight: viewport })

		for (const item of container.querySelectorAll('button')) {
			mockDomGeometry(item, { offsetHeight: rowHeight })
		}

		return container
	}

	function focusItem(container: HTMLElement, index: number) {
		;(container.querySelectorAll('button')[index] as HTMLButtonElement).focus()
	}

	function focusedIndex(container: HTMLElement) {
		return Array.from(container.querySelectorAll('button')).indexOf(
			document.activeElement as HTMLButtonElement,
		)
	}

	it('moves the rows that fit in the scrollport, less one', () => {
		const container = makePagedContainer(20, 100, 20)

		focusItem(container, 0)

		const result = renderRoving(container, { paging: true })

		const event = makeKeyEvent('PageDown')

		result.current(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(focusedIndex(container)).toBe(4)

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(container)).toBe(8)

		result.current(makeKeyEvent('PageUp'))

		expect(focusedIndex(container)).toBe(4)
	})

	it('measures the scrollport of an ancestor', () => {
		const scroller = attach(document.createElement('div'))

		scroller.style.overflowY = 'auto'

		mockDomGeometry(scroller, { clientHeight: 60 })

		const container = makePagedContainer(10, 0, 20)

		container.style.overflowY = ''

		scroller.appendChild(container)

		focusItem(container, 0)

		const result = renderRoving(container, { paging: true })

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(container)).toBe(2)
	})

	// A Menu with a title scrolls its rows in a viewport under the title, so the
	// panel is taller than the scrollport of the rows.
	it('measures the scroller of the rows, not of the container', () => {
		const container = attach(document.createElement('div'))

		container.style.overflowY = 'auto'

		mockDomGeometry(container, { clientHeight: 200 })

		const viewport = makePagedContainer(20, 60, 20)

		container.appendChild(viewport)

		focusItem(viewport, 0)

		const result = renderRoving(container, { paging: true })

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(viewport)).toBe(2)
	})

	it('measures the height of the current row', () => {
		const container = makePagedContainer(20, 100, 20)

		mockDomGeometry(container.querySelectorAll('button')[0] as HTMLElement, { offsetHeight: 50 })

		focusItem(container, 1)

		const result = renderRoving(container, { paging: true })

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(container)).toBe(5)
	})

	it('moves ten rows when nothing can be measured', () => {
		const container = makeContainer(30)

		focusItem(container, 0)

		const result = renderRoving(container, { paging: true })

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(container)).toBe(10)
	})

	it('stops at the ends and does not wrap', () => {
		const container = makePagedContainer(6, 100, 20)

		focusItem(container, 3)

		const result = renderRoving(container, { paging: true })

		const down = makeKeyEvent('PageDown')

		result.current(down)

		expect(focusedIndex(container)).toBe(5)

		result.current(down)

		// The key stays with the list at its end, so the browser does not scroll it.
		expect(down.preventDefault).toHaveBeenCalledTimes(2)

		expect(focusedIndex(container)).toBe(5)

		result.current(makeKeyEvent('PageUp'))

		result.current(makeKeyEvent('PageUp'))

		expect(focusedIndex(container)).toBe(0)
	})

	it('goes to the first item from an empty focus with focusOnEmpty', () => {
		const container = makePagedContainer(20, 100, 20)

		const result = renderRoving(container, { paging: true, focusOnEmpty: true })

		result.current(makeKeyEvent('PageDown'))

		expect(focusedIndex(container)).toBe(0)
	})

	it.each<[string, Partial<RovingOptions>]>([
		['without paging', {}],
		['on a horizontal axis', { paging: true, orientation: 'horizontal' }],
		['in a grid of columns', { paging: true, cols: 4 }],
	])('leaves the key to the browser %s', (_, options) => {
		const container = makePagedContainer(20, 100, 20)

		focusItem(container, 0)

		const result = renderRoving(container, options)

		const event = makeKeyEvent('PageDown')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(focusedIndex(container)).toBe(0)
	})

	// Ctrl+PageDown switches the tab of the browser.
	it('leaves a page key with a browser modifier to the browser', () => {
		const container = makePagedContainer(20, 100, 20)

		focusItem(container, 0)

		const result = renderRoving(container, { paging: true })

		const event = makeKeyEvent('PageDown', { ctrlKey: true })

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(focusedIndex(container)).toBe(0)
	})

	it('virtual mode: pages the highlight', () => {
		const container = makePagedContainer(20, 100, 20)

		const result = renderRoving(container, { mode: 'virtual', paging: true })

		result.current(makeKeyEvent('PageDown'))

		result.current(makeKeyEvent('PageDown'))

		expect(container.querySelectorAll('button')[4]).toHaveAttribute('data-active')
	})

	describe('an indexed source', () => {
		function setup(source: VirtualItemSource, activeIndex: number) {
			const container = attach(document.createElement('div'))

			const activeIndexRef = { current: activeIndex }

			const result = renderRoving(container, {
				mode: 'virtual',
				paging: true,
				itemSource: { current: source },
				activeIndexRef,
			})

			return { result, activeIndexRef }
		}

		it('pages by index past the rendered window', () => {
			const source = makeSource(100)

			const { result, activeIndexRef } = setup(source, 5)

			result.current(makeKeyEvent('PageDown'))

			expect(activeIndexRef.current).toBe(15)

			expect(source.scrollToIndex).toHaveBeenCalledWith(15, { align: 'auto' })
		})

		it('walks on past a disabled target', () => {
			const disabled = new Set([10, 11])

			const { result, activeIndexRef } = setup(
				makeSource(100, { isDisabled: (index) => disabled.has(index) }),
				0,
			)

			result.current(makeKeyEvent('PageDown'))

			expect(activeIndexRef.current).toBe(12)
		})

		it('walks back from a disabled end', () => {
			const disabled = new Set([97, 98, 99])

			const { result, activeIndexRef } = setup(
				makeSource(100, { isDisabled: (index) => disabled.has(index) }),
				93,
			)

			result.current(makeKeyEvent('PageDown'))

			expect(activeIndexRef.current).toBe(96)

			result.current(makeKeyEvent('PageDown'))

			expect(activeIndexRef.current).toBe(96)
		})

		it('walks back up from a disabled start', () => {
			const disabled = new Set([0, 1])

			const { result, activeIndexRef } = setup(
				makeSource(100, { isDisabled: (index) => disabled.has(index) }),
				5,
			)

			result.current(makeKeyEvent('PageUp'))

			expect(activeIndexRef.current).toBe(2)
		})
	})
})

describe('useA11yRoving: nested containers', () => {
	// A Segment in a Toolbar: the inner container moves the focus for a key on
	// its item, so the outer container does not move it again.
	it('leaves a key whose target is in a nearer roving container to that container', () => {
		const outer = attach(document.createElement('div'))

		outer.innerHTML =
			'<button>Bold</button><div data-inner><button>A</button><button>B</button></div><button>Italic</button>'

		const inner = present(outer.querySelector<HTMLElement>('[data-inner]'), 'the inner container')

		const [bold, a, b] = Array.from(outer.querySelectorAll('button'), (button, index) =>
			present(button, `button ${index}`),
		)

		const outerHandler = renderRoving(outer, { itemSelector: 'button' }).current

		const innerHandler = renderRoving(inner, { itemSelector: 'button' }).current

		expect(inner).toHaveAttribute('data-roving-root')

		present(a, 'A').focus()

		const event = makeKeyEvent('ArrowDown', { target: present(a, 'A') })

		innerHandler(event)

		outerHandler(event)

		expect(document.activeElement).toBe(b)

		// A key on an item of the outer container still moves the outer focus.
		present(bold, 'Bold').focus()

		outerHandler(makeKeyEvent('ArrowDown', { target: present(bold, 'Bold') }))

		expect(document.activeElement).toBe(a)
	})

	it('gives the keys of its items back to the outer container when it turns off', () => {
		const outer = attach(document.createElement('div'))

		outer.innerHTML = '<div data-inner><button>A</button><button>B</button></div><button>C</button>'

		const inner = present(outer.querySelector<HTMLElement>('[data-inner]'), 'the inner container')

		const [, b, c] = Array.from(outer.querySelectorAll('button'), (button, index) =>
			present(button, `button ${index}`),
		)

		const outerHandler = renderRoving(outer, { itemSelector: 'button' }).current

		const { rerender } = renderHook(
			({ enabled }: { enabled: boolean }) => {
				const ref = useRef<HTMLElement>(inner)

				return useA11yRoving(ref, { itemSelector: 'button', enabled })
			},
			{ initialProps: { enabled: true } },
		)

		rerender({ enabled: false })

		present(b, 'B').focus()

		outerHandler(makeKeyEvent('ArrowDown', { target: present(b, 'B') }))

		expect(document.activeElement).toBe(c)
	})

	// The inner container keeps its own Tab stop. When the outer container also
	// wrote it, the two observers wrote it again with no end, and the page
	// stopped (a Segment after a button in a Toolbar).
	it('leaves the Tab stop of an item in a nearer roving container to that container', async () => {
		const outer = attach(document.createElement('div'))

		outer.innerHTML =
			'<button>Back</button><div data-inner><button tabindex="-1">A</button><button tabindex="-1">B</button></div>'

		const inner = present(outer.querySelector<HTMLElement>('[data-inner]'), 'the inner container')

		const buttons = Array.from(outer.querySelectorAll('button'))

		const back = present(buttons[0], 'Back')

		const a = present(buttons[1], 'A')

		const b = present(buttons[2], 'B')

		renderRoving(inner, { itemSelector: 'button' })

		const outerHandler = renderRoving(outer, {
			itemSelector: 'button',
			manageTabIndex: true,
		}).current

		// A write of the inner container comes after the outer seat.
		a.tabIndex = 0

		await Promise.resolve()

		expect([back.tabIndex, a.tabIndex, b.tabIndex]).toEqual([0, 0, -1])

		// An arrow key into the inner container moves the focus, and the outer
		// stop stays on its own item.
		back.focus()

		outerHandler(makeKeyEvent('ArrowDown', { target: back }))

		expect(document.activeElement).toBe(a)

		expect(back.tabIndex).toBe(0)
	})
})

describe('useA11yRoving: manageTabIndex', () => {
	// Native <button>s start tabbable (tabIndex 0); the hook collapses them to
	// a single resting stop.
	function makeButtons(count: number, currentIndex?: number) {
		const container = document.createElement('div')

		for (let i = 0; i < count; i++) {
			const button = document.createElement('button')

			button.setAttribute('data-slot', 'item')

			if (i === currentIndex) button.setAttribute('aria-current', 'page')

			button.textContent = String(i)

			container.appendChild(button)
		}

		attach(container)

		return container
	}

	const tabIndices = (container: HTMLElement) =>
		Array.from(container.querySelectorAll('button')).map((button) => button.tabIndex)

	it.each<[string, number | undefined, Parameters<typeof useA11yRoving>[1], number[]]>([
		[
			'seats the resting stop on the activeSelector match',
			2,
			{
				itemSelector: '[data-slot="item"]',
				manageTabIndex: true,
				activeSelector: '[aria-current="page"]',
			},
			[-1, -1, 0],
		],
		[
			'leaves tabindex untouched when manageTabIndex is off (default)',
			undefined,
			{ itemSelector: '[data-slot="item"]' },
			[0, 0, 0],
		],
	])('%s', (_name, current, options, expected) => {
		const container = makeButtons(3, current)

		renderRoving(container, options)

		expect(tabIndices(container)).toEqual(expected)
	})

	it('carries the resting stop to the focused item on arrow', () => {
		const container = makeButtons(3)

		const result = renderRoving(container, {
			itemSelector: '[data-slot="item"]',
			manageTabIndex: true,
		})

		const items = Array.from(container.querySelectorAll('button'))

		items[0]?.focus()

		result.current(makeKeyEvent('ArrowDown'))

		expect(document.activeElement).toBe(items[1])

		expect(tabIndices(container)).toEqual([-1, 0, -1])
	})

	it('carries the resting stop to a focused item without an arrow key (click / programmatic)', () => {
		const container = makeButtons(3)

		renderRoving(container, { itemSelector: '[data-slot="item"]', manageTabIndex: true })

		const items = Array.from(container.querySelectorAll('button'))

		expect(tabIndices(container)).toEqual([0, -1, -1])

		// Focus landing on a control by any route (a click, programmatic focus)
		// makes it the resting stop.
		items[2]?.focus()

		expect(tabIndices(container)).toEqual([-1, -1, 0])
	})

	it('keeps a roved stop when a tabbable item mounts while focus is outside', async () => {
		const container = makeButtons(3)

		const outside = attach(document.createElement('button'))

		renderRoving(container, { itemSelector: '[data-slot="item"]', manageTabIndex: true })

		container.querySelectorAll('button')[1]?.focus()

		outside.focus()

		// A new native button is tabbable before the hook demotes it.
		const added = document.createElement('button')

		added.setAttribute('data-slot', 'item')

		container.append(added)

		await waitFor(() => expect(added.tabIndex).toBe(-1))

		expect(tabIndices(container)).toEqual([-1, 0, -1, -1])
	})

	it('follows a stop that the widget moves to another item while focus is outside', async () => {
		const container = makeButtons(3)

		renderRoving(container, { itemSelector: '[data-slot="item"]', manageTabIndex: true })

		const items = Array.from(container.querySelectorAll('button'))

		expect(tabIndices(container)).toEqual([0, -1, -1])

		items[0]?.setAttribute('tabindex', '-1')

		items[2]?.setAttribute('tabindex', '0')

		// Let the observer run before the assertion.
		await Promise.resolve()

		expect(tabIndices(container)).toEqual([-1, -1, 0])
	})

	describe('aria-current moves', () => {
		const options = {
			itemSelector: '[data-slot="item"]',
			manageTabIndex: true,
			activeSelector: '[aria-current="page"]',
		}

		function moveCurrent(container: HTMLElement, to: number) {
			const items = Array.from(container.querySelectorAll('button'))

			for (const item of items) item.removeAttribute('aria-current')

			items[to]?.setAttribute('aria-current', 'page')
		}

		function setup() {
			const container = makeButtons(3, 0)

			const outside = attach(document.createElement('button'))

			renderRoving(container, options)

			const items = Array.from(container.querySelectorAll('button'))

			return { container, items, outside }
		}

		it('re-seats the stop that the hook seated when focus is outside', async () => {
			const { container } = setup()

			expect(tabIndices(container)).toEqual([0, -1, -1])

			moveCurrent(container, 2)

			await waitFor(() => expect(tabIndices(container)).toEqual([-1, -1, 0]))
		})

		it('re-seats a stop that the user roved to when focus is outside', async () => {
			const { container, items, outside } = setup()

			items[1]?.focus()

			outside.focus()

			expect(tabIndices(container)).toEqual([-1, 0, -1])

			moveCurrent(container, 2)

			await waitFor(() => expect(tabIndices(container)).toEqual([-1, -1, 0]))
		})

		it('keeps the stop on the focused item when focus is inside', async () => {
			const { container, items } = setup()

			items[1]?.focus()

			moveCurrent(container, 2)

			// Let the observer run before the assertion.
			await Promise.resolve()

			expect(tabIndices(container)).toEqual([-1, 0, -1])
		})
	})
})

describe('useA11yRoving: inert items', () => {
	// An exiting group stays in the DOM until its animation ends, with `inert`
	// on it. A key must not move to a row in it, because the row then unmounts.
	// jsdom does not apply `inert`, so these cases read the attribute only.
	/** Options labeled `labels`, each index in `inert` inside an inert group of its own. */
	function makeOptions(labels: string[], inert: readonly number[] = []) {
		const container = makeLabeledContainer(labels)

		const options = Array.from(container.querySelectorAll('button'))

		for (const index of inert) {
			const option = options[index]

			if (!option) continue

			const group = document.createElement('div')

			group.setAttribute('inert', '')

			option.replaceWith(group)

			group.append(option)
		}

		return { container, options }
	}

	/** Moves `container` into an inert layer, as a closing popup or a loading reveal holds it. */
	function underInertLayer(container: HTMLElement) {
		const layer = attach(document.createElement('div'))

		layer.setAttribute('inert', '')

		layer.append(container)
	}

	it.for<{
		name: string
		labels: string[]
		inert: number[]
		options?: Partial<RovingOptions>
		key: string
		expected: number
	}>([
		{
			name: 'moves ArrowDown past the items under an inert ancestor',
			labels: ['0', '1', '2', '3'],
			inert: [1, 2],
			key: 'ArrowDown',
			expected: 3,
		},
		{
			name: 'moves End to the last item that is not under an inert ancestor',
			labels: ['0', '1', '2', '3'],
			inert: [2, 3],
			key: 'End',
			expected: 1,
		},
		{
			name: 'matches type-ahead past the items under an inert ancestor',
			labels: ['Apple', 'Banana', 'Blueberry'],
			inert: [1],
			options: { typeahead: true },
			key: 'b',
			expected: 2,
		},
		{
			name: 'steps Tab past the items under an inert ancestor',
			labels: ['0', '1', '2'],
			inert: [1],
			options: { trapTab: true },
			key: 'Tab',
			expected: 2,
		},
	])('$name', ({ labels, inert, options: rovingOptions, key, expected }) => {
		const { container, options } = makeOptions(labels, inert)

		options[0]?.focus()

		renderRoving(container, rovingOptions).current(makeKeyEvent(key))

		expect(document.activeElement).toBe(options[expected])
	})

	it('does not click an active item under an inert ancestor in virtual mode', () => {
		const { container, options } = makeOptions(['0', '1', '2'], [1])

		options[1]?.setAttribute('data-active', '')

		const clickSpy = vi.fn()

		options[1]?.addEventListener('click', clickSpy)

		const event = makeKeyEvent('Enter')

		renderRoving(container, { mode: 'virtual' }).current(event)

		expect(clickSpy).not.toHaveBeenCalled()
	})

	it('does not click an active row of an indexed source under an inert ancestor', () => {
		const { container, options } = makeOptions(['0', '1', '2'], [1])

		options.forEach((option, index) => {
			option.id = `exit-opt-${index}`
		})

		const clickSpy = vi.fn()

		options[1]?.addEventListener('click', clickSpy)

		renderRoving(container, {
			mode: 'virtual',
			itemSource: { current: makeSource(3, {}, 'exit-opt') },
			activeIndexRef: { current: 1 },
		}).current(makeKeyEvent('Enter'))

		expect(clickSpy).not.toHaveBeenCalled()
	})

	it('makes each key a no-op in virtual mode when the container is under an inert ancestor', () => {
		// A closing popup keeps its rows for the exit, while focus stays on the
		// owner outside the popup.
		const { container, options } = makeOptions(['0', '1', '2'])

		underInertLayer(container)

		options[1]?.setAttribute('data-active', '')

		const clickSpy = vi.fn()

		options[1]?.addEventListener('click', clickSpy)

		const result = renderRoving(container, { mode: 'virtual' })

		const enter = makeKeyEvent('Enter')

		result.current(enter)

		expect(clickSpy).not.toHaveBeenCalled()

		expect(enter.preventDefault).not.toHaveBeenCalled()

		result.current(makeKeyEvent('ArrowDown'))

		expect(options[1]).toHaveAttribute('data-active')

		expect(options[2]).not.toHaveAttribute('data-active')
	})

	it('makes Enter a no-op for an indexed source when the container is under an inert ancestor', () => {
		const { container, options } = makeOptions(['0', '1'])

		options.forEach((option, index) => {
			option.id = `inert-opt-${index}`
		})

		underInertLayer(container)

		const clickSpy = vi.fn()

		options[1]?.addEventListener('click', clickSpy)

		renderRoving(container, {
			mode: 'virtual',
			itemSource: { current: makeSource(2, {}, 'inert-opt') },
			activeIndexRef: { current: 1 },
		}).current(makeKeyEvent('Enter'))

		expect(clickSpy).not.toHaveBeenCalled()
	})

	it('moves the resting stop off an item that turns inert in the container, and not back', async () => {
		// A toolbar with More makes the items that leave its row inert. Tab skips
		// an inert item, so the stop must leave it.
		const { container, options } = makeOptions(['0', '1', '2'])

		renderRoving(container, { manageTabIndex: true })

		expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1])

		options[0]?.setAttribute('inert', '')

		await waitFor(() => expect(options.map((option) => option.tabIndex)).toEqual([-1, 0, -1]))

		options[0]?.removeAttribute('inert')

		await Promise.resolve()

		expect(options.map((option) => option.tabIndex)).toEqual([-1, 0, -1])
	})

	it('seats the resting stop when the container itself is inert', () => {
		const { container, options } = makeOptions(['0', '1', '2'])

		container.setAttribute('inert', '')

		renderRoving(container, { manageTabIndex: true })

		expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1])
	})

	it('seats the resting stop when the container mounts under an inert ancestor', () => {
		// A widget can mount inside an inert layer, such as the content of a
		// loading Reveal. Its Tab stop must be in place when the layer goes live.
		const { container, options } = makeOptions(['0', '1', '2'])

		underInertLayer(container)

		renderRoving(container, { manageTabIndex: true })

		expect(options.map((option) => option.tabIndex)).toEqual([0, -1, -1])
	})
})

describe('useA11yRoving: row actions', () => {
	const ROW = {
		rowSelector: '[data-slot="row"]',
		actionSelector: '[data-slot="action"]:not(:disabled)',
	}

	function makeControl(slot: string, label: string, disabled = false) {
		const button = document.createElement('button')

		button.setAttribute('data-slot', slot)

		button.textContent = label

		button.disabled = disabled

		return button
	}

	// Each row wraps an item with optional prefix/suffix action controls.
	function makeRows(rows: Array<{ prefix?: boolean; suffix?: boolean; suffixDisabled?: boolean }>) {
		const container = document.createElement('div')

		rows.forEach((spec, index) => {
			const row = document.createElement('div')

			row.setAttribute('data-slot', 'row')

			if (spec.prefix) row.appendChild(makeControl('action', `prefix-${index}`))

			row.appendChild(makeControl('item', `item-${index}`))

			if (spec.suffix)
				row.appendChild(makeControl('action', `suffix-${index}`, spec.suffixDisabled))

			container.appendChild(row)
		})

		attach(container)

		return container
	}

	function setup(container: HTMLElement, manageTabIndex = false) {
		return renderRoving(container, { itemSelector: '[data-slot="item"]', row: ROW, manageTabIndex })
	}

	const byText = (container: HTMLElement, label: string) =>
		Array.from(container.querySelectorAll('button')).find((button) => button.textContent === label)

	it('roves from the item into its suffix action on the cross-axis forward arrow', () => {
		const container = makeRows([{ suffix: true }, { suffix: true }])

		const result = setup(container)

		byText(container, 'item-0')?.focus()

		const event = makeKeyEvent('ArrowRight')

		result.current(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(document.activeElement).toBe(byText(container, 'suffix-0'))
	})

	it.each<[string, Parameters<typeof makeRows>[0], string, string, string]>([
		[
			'roves from the item into its prefix action on the cross-axis back arrow',
			[{ prefix: true, suffix: true }],
			'item-0',
			'ArrowLeft',
			'prefix-0',
		],
		[
			'clamps at the row edges instead of wrapping',
			[{ suffix: true }],
			'suffix-0',
			'ArrowRight',
			'suffix-0',
		],
		[
			// The only action is disabled, so the item is the row edge.
			'skips disabled actions',
			[{ suffix: true, suffixDisabled: true }],
			'item-0',
			'ArrowRight',
			'item-0',
		],
	])('%s', (_name, rows, focusLabel, key, expectedActive) => {
		const container = makeRows(rows)

		const result = setup(container)

		byText(container, focusLabel)?.focus()

		result.current(makeKeyEvent(key))

		expect(document.activeElement).toBe(byText(container, expectedActive))
	})

	it('anchors main-axis arrows from an action to the row, landing on the adjacent item', () => {
		const container = makeRows([{ suffix: true }, { suffix: true }])

		const result = setup(container)

		byText(container, 'suffix-0')?.focus()

		const event = makeKeyEvent('ArrowDown')

		result.current(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(document.activeElement).toBe(byText(container, 'item-1'))
	})

	it('leaves a cross-axis arrow with a browser modifier to the browser', () => {
		const container = makeRows([{ suffix: true }])

		const result = setup(container)

		byText(container, 'item-0')?.focus()

		const event = makeKeyEvent('ArrowRight', { altKey: true })

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(document.activeElement).toBe(byText(container, 'item-0'))
	})

	it('leaves cross-axis keys alone when nothing in a row has focus', () => {
		const container = makeRows([{ suffix: true }])

		const result = setup(container)

		const event = makeKeyEvent('ArrowRight')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()
	})

	it('manageTabIndex: pins actions at tabIndex -1 and rests the stop on the item', () => {
		const container = makeRows([{ prefix: true, suffix: true }])

		setup(container, true)

		expect(byText(container, 'prefix-0')?.tabIndex).toBe(-1)

		expect(byText(container, 'suffix-0')?.tabIndex).toBe(-1)

		expect(byText(container, 'item-0')?.tabIndex).toBe(0)

		// Focus landing on an action keeps the resting stop on the row's item.
		byText(container, 'suffix-0')?.focus()

		expect(byText(container, 'item-0')?.tabIndex).toBe(0)

		expect(byText(container, 'suffix-0')?.tabIndex).toBe(-1)
	})

	it('manageTabIndex: moves the resting stop to the item of the row whose action takes focus', () => {
		const container = makeRows([{ suffix: true }, { suffix: true }])

		setup(container, true)

		byText(container, 'suffix-1')?.focus()

		expect(byText(container, 'item-1')?.tabIndex).toBe(0)

		expect(byText(container, 'item-0')?.tabIndex).toBe(-1)
	})
})

describe('useA11yRoving: itemSource (indexed navigation over a windowed list)', () => {
	// Simulates a virtualizer that has only `mountedIds` in the DOM out of a
	// much larger logical `count`: the scenario a 10k-item option list
	// window presents.
	function makeIndexedContainer(mountedIds: string[]) {
		const container = attach(document.createElement('div'))

		for (const id of mountedIds) mountOption(container, id)

		return container
	}

	function setup(
		container: HTMLElement,
		source: VirtualItemSource,
		options: {
			activeIndex?: number
			activeDescendantRef?: RefObject<HTMLElement | null>
			typeahead?: boolean
		} = {},
	) {
		const activeIndexRef = { current: options.activeIndex ?? -1 }

		const result = renderRoving(container, {
			mode: 'virtual',
			itemSource: { current: source },
			activeIndexRef,
			activeDescendantRef: options.activeDescendantRef,
			typeahead: options.typeahead,
		})

		return { result, activeIndexRef }
	}

	it('ArrowDown past the rendered window: scrolls the target index and applies the highlight once it mounts', async () => {
		// Only opt-0..opt-2 are in the DOM (the rendered window); the source
		// reports 10,000 total items, opt-3 is windowed out.
		const container = makeIndexedContainer(['opt-0', 'opt-1', 'opt-2'])

		container.querySelector('#opt-2')?.setAttribute('data-active', '')

		const controller = document.createElement('input')

		attach(controller)

		const source = makeSource(10_000)

		const { result, activeIndexRef } = setup(container, source, {
			activeIndex: 2,
			activeDescendantRef: { current: controller },
		})

		result.current(makeKeyEvent('ArrowDown'))

		expect(source.scrollToIndex).toHaveBeenCalledWith(3, { align: 'auto' })

		expect(activeIndexRef.current).toBe(3)

		// aria-activedescendant points at the predicted id immediately, even
		// before the row mounts.
		expect(controller.getAttribute('aria-activedescendant')).toBe('opt-3')

		// The old active row is cleared immediately; the new one isn't mounted
		// yet, so nothing carries `data-active` for a moment.
		expect(container.querySelector('#opt-2')).not.toHaveAttribute('data-active')

		expect(container.querySelector('[data-active]')).toBeNull()

		// The virtualizer "renders" the target row once it scrolls into view.
		mountOption(container, 'opt-3')

		await waitFor(() => {
			expect(container.querySelector('#opt-3')).toHaveAttribute('data-active')
		})
	})

	it('leaves ARIA untouched when no activeDescendantRef is given', () => {
		const container = makeIndexedContainer(['opt-0', 'opt-1'])

		const prev = container.querySelector('#opt-0')

		prev?.setAttribute('data-active', '')

		const { result } = setup(container, makeSource(2), { activeIndex: 0 })

		result.current(makeKeyEvent('ArrowDown'))

		const next = container.querySelector('#opt-1')

		expect(next).toHaveAttribute('data-active')

		expect(prev).not.toHaveAttribute('aria-selected')

		expect(next).not.toHaveAttribute('aria-selected')
	})

	// Neither key touches the DOM window: the target index comes from the source.
	it.each<[string, string[], number, number]>([
		['Home', ['opt-500', 'opt-501'], 500, 0],
		['End', ['opt-0'], 0, 9_999],
	])('%s jumps straight to the edge index of a 10,000-item source', (key, mounted, from, to) => {
		const container = makeIndexedContainer(mounted)

		const source = makeSource(10_000)

		const { activeIndexRef, result } = setup(container, source, { activeIndex: from })

		result.current(makeKeyEvent(key))

		expect(source.scrollToIndex).toHaveBeenCalledWith(to, { align: 'auto' })

		expect(activeIndexRef.current).toBe(to)
	})

	it('type-ahead matches an offscreen item by its data text value, not the DOM', () => {
		const container = makeIndexedContainer(['opt-0'])

		const labels = ['Apple', 'Banana', 'Cherry', 'Date', 'Cantaloupe']

		const source = makeSource(labels.length, {
			getTextValue: (index) => labels[index] as string,
		})

		const { activeIndexRef, result } = setup(container, source, {
			activeIndex: -1,
			typeahead: true,
		})

		result.current(makeKeyEvent('c'))

		// Matches "Cherry" (index 2), not "Cantaloupe" (index 4): first match
		// from the start.
		expect(activeIndexRef.current).toBe(2)

		expect(source.scrollToIndex).toHaveBeenCalledWith(2, { align: 'auto' })
	})

	it('type-ahead is a no-op (consumed, no move) when the source has no getTextValue', () => {
		const container = makeIndexedContainer(['opt-0'])

		const source = makeSource(100)

		const { activeIndexRef, result } = setup(container, source, {
			activeIndex: -1,
			typeahead: true,
		})

		const event = makeKeyEvent('a')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(activeIndexRef.current).toBe(-1)
	})

	it('skips disabled indices on ArrowDown, wrapping past them', () => {
		const container = makeIndexedContainer(['opt-0', 'opt-1', 'opt-2', 'opt-3'])

		const source = makeSource(4, { isDisabled: (index) => index === 1 || index === 2 })

		const { activeIndexRef, result } = setup(container, source, { activeIndex: 0 })

		result.current(makeKeyEvent('ArrowDown'))

		expect(activeIndexRef.current).toBe(3)

		expect(source.scrollToIndex).toHaveBeenCalledWith(3, { align: 'auto' })
	})

	it('Home skips a disabled first item and lands on the first enabled one', () => {
		const container = makeIndexedContainer(['opt-0', 'opt-1'])

		const source = makeSource(3, { isDisabled: (index) => index === 0 })

		const { activeIndexRef, result } = setup(container, source, { activeIndex: -1 })

		result.current(makeKeyEvent('Home'))

		expect(activeIndexRef.current).toBe(1)
	})

	it('does not move when every index is disabled', () => {
		const container = makeIndexedContainer(['opt-0'])

		const source = makeSource(3, { isDisabled: () => true })

		const { activeIndexRef, result } = setup(container, source, { activeIndex: -1 })

		const event = makeKeyEvent('ArrowDown')

		result.current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(activeIndexRef.current).toBe(-1)
	})

	it('Enter clicks the mounted active row', () => {
		const container = makeIndexedContainer(['opt-0', 'opt-1'])

		const clickSpy = vi.fn()

		container.querySelector('#opt-1')?.addEventListener('click', clickSpy)

		const source = makeSource(1_000)

		const { result } = setup(container, source, { activeIndex: 1 })

		result.current(makeKeyEvent('Enter'))

		expect(clickSpy).toHaveBeenCalled()
	})

	it('Enter is a no-op when the active row jumped past the window and has not mounted yet', () => {
		const container = makeIndexedContainer(['opt-0'])

		const source = makeSource(1_000)

		const { result } = setup(container, source, { activeIndex: 500 })

		expect(() => result.current(makeKeyEvent('Enter'))).not.toThrow()
	})

	it('clamps a stale activeIndexRef when the source shrinks (e.g. a filter narrows the list)', () => {
		const container = makeIndexedContainer(['opt-0', 'opt-1', 'opt-2', 'opt-3', 'opt-4'])

		const source = makeSource(5)

		// Stale index from before a filter shrank the source from 1,000 to 5.
		const { activeIndexRef, result } = setup(container, source, { activeIndex: 50 })

		result.current(makeKeyEvent('ArrowDown'))

		// Clamped to the last valid index (4), then wraps forward to 0.
		expect(activeIndexRef.current).toBe(0)

		expect(source.scrollToIndex).toHaveBeenCalledWith(0, { align: 'auto' })
	})
})

describe('useA11yRoving: itemSource in focus mode', () => {
	// A focus-roving panel (Listbox) over a window of a much larger list.
	const mountRow = (container: HTMLElement, id: string) =>
		mountOption(container, id, { focusable: true })

	function setup(container: HTMLElement, source: VirtualItemSource, typeahead = false) {
		return renderRoving(container, {
			focusOnEmpty: true,
			itemSource: { current: source },
			typeahead,
		})
	}

	const textSource = (count: number) =>
		makeSource(count, { getTextValue: (index) => `item-${index}` })

	it('End focuses the last row once it mounts', async () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		mountRow(container, 'opt-1')

		const source = textSource(5_000)

		setup(container, source).current(makeKeyEvent('End'))

		expect(source.scrollToIndex).toHaveBeenCalledWith(4_999, { align: 'auto' })

		const last = mountRow(container, 'opt-4999')

		await waitFor(() => expect(document.activeElement).toBe(last))
	})

	it('reads the current index from the focused row', () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-41').focus()

		const next = mountRow(container, 'opt-42')

		const source = textSource(5_000)

		setup(container, source).current(makeKeyEvent('ArrowDown'))

		expect(source.scrollToIndex).toHaveBeenCalledWith(42, { align: 'auto' })

		expect(document.activeElement).toBe(next)
	})

	it('leaves an arrow key alone when no other row of the source is enabled', () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		mountRow(container, 'opt-1')

		const source = makeSource(3, { isDisabled: (index) => index !== 0 })

		const event = makeKeyEvent('ArrowDown')

		setup(container, source).current(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})

	it('trapTab steps Tab to the next row of the source', () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		const next = mountRow(container, 'opt-1')

		const source = textSource(5_000)

		renderRoving(container, { itemSource: { current: source }, trapTab: true }).current(
			makeKeyEvent('Tab'),
		)

		expect(source.scrollToIndex).toHaveBeenCalledWith(1, { align: 'auto' })

		expect(document.activeElement).toBe(next)
	})

	it('trapTab steps Tab past a disabled row of the source', () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		mountRow(container, 'opt-1')

		const next = mountRow(container, 'opt-2')

		const source = makeSource(5_000, { isDisabled: (index) => index === 1 })

		renderRoving(container, { itemSource: { current: source }, trapTab: true }).current(
			makeKeyEvent('Tab'),
		)

		expect(source.scrollToIndex).toHaveBeenCalledWith(2, { align: 'auto' })

		expect(document.activeElement).toBe(next)
	})

	it('type-ahead matches an index outside the window', () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		const source = textSource(5_000)

		const handler = setup(container, source, true).current

		for (const key of 'item-499') handler(makeKeyEvent(key))

		expect(source.scrollToIndex).toHaveBeenLastCalledWith(499, { align: 'auto' })
	})

	it('a later move disconnects the watcher of an earlier one', async () => {
		const container = attach(document.createElement('div'))

		mountRow(container, 'opt-0').focus()

		const handler = setup(container, textSource(5_000)).current

		handler(makeKeyEvent('End'))

		handler(makeKeyEvent('Home'))

		mountRow(container, 'opt-4999')

		await Promise.resolve()

		expect(document.activeElement?.id).toBe('opt-0')
	})
})

describe('setVirtualActiveIndexed', () => {
	it('records the index, scrolls it into view, and applies the highlight when the row is mounted', () => {
		const container = attach(document.createElement('div'))

		const row = mountOption(container, 'opt-2')

		const owner = document.createElement('input')

		attach(owner)

		const source = makeSource(5)

		const activeIndexRef = { current: -1 }

		setVirtualActiveIndexed(container, source, 2, activeIndexRef, { current: owner })

		expect(activeIndexRef.current).toBe(2)

		expect(source.scrollToIndex).toHaveBeenCalledWith(2, { align: 'auto' })

		expect(row).toHaveAttribute('data-active')

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-2')
	})

	it('points aria-activedescendant at the predicted id even when the row is not mounted', () => {
		const container = document.createElement('div')

		attach(container)

		const owner = document.createElement('input')

		attach(owner)

		const source = makeSource(5)

		const activeIndexRef = { current: -1 }

		setVirtualActiveIndexed(container, source, 4, activeIndexRef, { current: owner })

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-4')

		expect(container.querySelector('[data-active]')).toBeNull()
	})
})

describe('clearVirtualActiveIndexed', () => {
	it('resets the active index and drops aria-activedescendant', () => {
		const container = attach(document.createElement('div'))

		const row = mountOption(container, 'opt-0')

		row.setAttribute('data-active', '')

		const owner = document.createElement('input')

		owner.setAttribute('aria-activedescendant', 'opt-0')

		attach(owner)

		const activeIndexRef = { current: 0 }

		clearVirtualActiveIndexed(container, activeIndexRef, { current: owner })

		expect(activeIndexRef.current).toBe(-1)

		expect(owner).not.toHaveAttribute('aria-activedescendant')

		expect(row).not.toHaveAttribute('data-active')
	})
})

describe('seedVirtualTopMatch', () => {
	/** Two mounted options in a container, and an owner input. */
	function mountOptions() {
		const container = attach(document.createElement('div'))

		for (const id of ['opt-0', 'opt-1']) mountOption(container, id)

		const owner = document.createElement('input')

		attach(owner)

		return { container, owner }
	}

	const source = makeSource(2)

	it.each([
		{ branch: 'DOM', source: null },
		{ branch: 'indexed source', source },
	])('seeds the top match through the $branch branch', ({ source }) => {
		const { container, owner } = mountOptions()

		const activeIndexRef = { current: -1 }

		seedVirtualTopMatch(container, '[role="option"]', source, activeIndexRef, { current: owner })

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-0')

		expect(container.querySelector('#opt-0')).toHaveAttribute('data-active')
	})

	it.each([
		{ branch: 'DOM', source: null },
		{ branch: 'indexed source', source },
	])('clears the highlight through the $branch branch on a device with no hover', ({ source }) => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const { container, owner } = mountOptions()

		container.querySelector('#opt-1')?.setAttribute('data-active', '')

		owner.setAttribute('aria-activedescendant', 'opt-1')

		const activeIndexRef = { current: 1 }

		seedVirtualTopMatch(container, '[role="option"]', source, activeIndexRef, { current: owner })

		expect(owner).not.toHaveAttribute('aria-activedescendant')

		expect(container.querySelector('[data-active]')).toBeNull()

		if (source) expect(activeIndexRef.current).toBe(-1)
	})

	// The DOM branch gets this from its selector, which leaves out a disabled
	// row. A source has no DOM to filter, so the seed asks `isDisabled`.
	it('seeds the first index of a source that isDisabled does not mark', () => {
		const { container, owner } = mountOptions()

		const activeIndexRef = { current: -1 }

		const disabledTop: VirtualItemSource = {
			...source,
			isDisabled: (index) => index === 0,
			scrollToIndex: vi.fn(),
		}

		seedVirtualTopMatch(container, '[role="option"]', disabledTop, activeIndexRef, {
			current: owner,
		})

		expect(activeIndexRef.current).toBe(1)

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-1')

		expect(container.querySelector('#opt-0')).not.toHaveAttribute('data-active')

		expect(disabledTop.scrollToIndex).toHaveBeenCalledWith(1, { align: 'auto' })
	})

	it('clears the highlight when isDisabled marks each index of a source', () => {
		const { container, owner } = mountOptions()

		owner.setAttribute('aria-activedescendant', 'opt-1')

		const activeIndexRef = { current: 1 }

		seedVirtualTopMatch(
			container,
			'[role="option"]',
			{ ...source, isDisabled: () => true },
			activeIndexRef,
			{ current: owner },
		)

		expect(activeIndexRef.current).toBe(-1)

		expect(owner).not.toHaveAttribute('aria-activedescendant')
	})

	// The indexed branch scrolls through `scrollToIndex`. Without a scroll on the
	// DOM branch, Enter can run a row that is out of view.
	it('scrolls the seated row into view through the DOM branch', () => {
		const { container, owner } = mountOptions()

		// jsdom does no layout. The stubs scroll the list 200px down, so the top
		// row sits above the visible area.
		container.style.overflowY = 'auto'

		mockDomGeometry(container, { clientHeight: 100, scrollHeight: 500, scrollTop: 200 })

		container.scrollTo = vi.fn()

		const box = (y: number, height: number) => () =>
			DOMRect.fromRect({ x: 0, y, width: 100, height })

		container.getBoundingClientRect = box(0, 100)

		const top = container.querySelector<HTMLElement>('#opt-0')

		if (top) top.getBoundingClientRect = box(-200, 20)

		seedVirtualTopMatch(container, '[role="option"]', null, { current: -1 }, { current: owner })

		expect(owner.getAttribute('aria-activedescendant')).toBe('opt-0')

		expect(container.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }))
	})
})

describe('isVirtualTopMatchSeated', () => {
	function mountOptions(ids: string[]) {
		const container = attach(document.createElement('div'))

		for (const id of ids) mountOption(container, id)

		const owner = attach(document.createElement('input'))

		return { container, owner }
	}

	const makeKeyedSource = (keys: string[]) =>
		makeSource(keys.length, { getKey: (index) => keys[index] ?? '' })

	it.each([
		{ branch: 'DOM', source: null },
		{ branch: 'indexed source', source: makeKeyedSource(['opt-0', 'opt-1']) },
	])('holds after a seed through the $branch branch', ({ source }) => {
		const { container, owner } = mountOptions(['opt-0', 'opt-1'])

		const activeIndexRef = { current: -1 }

		const ownerRef = { current: owner }

		seedVirtualTopMatch(container, '[role="option"]', source, activeIndexRef, ownerRef)

		expect(
			isVirtualTopMatchSeated(container, '[role="option"]', source, activeIndexRef, ownerRef),
		).toBe(true)
	})

	it('fails when a source puts a new item at the top', () => {
		const { container, owner } = mountOptions([])

		const activeIndexRef = { current: -1 }

		const ownerRef = { current: owner }

		seedVirtualTopMatch(container, '', makeKeyedSource(['old', 'next']), activeIndexRef, ownerRef)

		const next = makeKeyedSource(['new', 'old', 'next'])

		expect(isVirtualTopMatchSeated(container, '', next, activeIndexRef, ownerRef)).toBe(false)
	})

	// A consumer that keys a row again mounts a new node with the same id. The
	// new node has no `data-active`, so Enter would find no active row.
	it('fails when the top DOM row carries the id but not the marker', () => {
		const { container, owner } = mountOptions(['opt-0'])

		owner.setAttribute('aria-activedescendant', 'opt-0')

		expect(
			isVirtualTopMatchSeated(
				container,
				'[role="option"]',
				null,
				{ current: -1 },
				{ current: owner },
			),
		).toBe(false)
	})

	it('holds for a clear highlight on a device with no hover', () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const { container, owner } = mountOptions(['opt-0'])

		expect(
			isVirtualTopMatchSeated(
				container,
				'[role="option"]',
				null,
				{ current: -1 },
				{ current: owner },
			),
		).toBe(true)
	})
})

describe('setVirtualActiveIndexed: mount-catch-up watcher', () => {
	// The watcher is scoped to the `container` and `index` a single call
	// resolves, not a persistent ref-driven effect, so it keeps working
	// however the container's DOM identity behaves across renders (a
	// `useEffect`-based observer keyed on the container ref can miss a target
	// that mounts without the owning component re-rendering, e.g. under a real
	// animation library rather than a mocked one).
	it('applies the highlight once the target row mounts after the initial call found nothing', async () => {
		const container = document.createElement('div')

		attach(container)

		const owner = document.createElement('input')

		attach(owner)

		const source = makeSource(5, {}, 'watch-opt')

		const activeIndexRef = { current: -1 }

		setVirtualActiveIndexed(container, source, 3, activeIndexRef, { current: owner })

		// Not mounted yet: the highlight only points aria-activedescendant.
		expect(container.querySelector('[data-active]')).toBeNull()

		const row = mountOption(container, 'watch-opt-3')

		await waitFor(() => expect(row).toHaveAttribute('data-active'))
	})

	it('a stale watcher declines to apply once a newer move supersedes it', async () => {
		const container = document.createElement('div')

		attach(container)

		const source = makeSource(5, {}, 'stale-opt')

		const activeIndexRef = { current: -1 }

		// First move to index 3 (not mounted yet, arms a watcher for it), then
		// immediately move to index 1 before it mounts.
		setVirtualActiveIndexed(container, source, 3, activeIndexRef)

		setVirtualActiveIndexed(container, source, 1, activeIndexRef)

		// The stale index-3 row now appears (e.g. a wide overscan window); its
		// watcher must not mark it active: activeIndexRef has moved on.
		const staleRow = mountOption(container, 'stale-opt-3')

		const freshRow = mountOption(container, 'stale-opt-1')

		await waitFor(() => expect(freshRow).toHaveAttribute('data-active'))

		expect(staleRow).not.toHaveAttribute('data-active')
	})
})
