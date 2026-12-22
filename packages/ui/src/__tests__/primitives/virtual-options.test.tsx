import { renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { use } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import type { VirtualItemSourceRegistry } from '../../primitives/virtual/context'
import {
	OptionRowContext,
	VirtualItemSourceContext,
	useVirtualItemSourceRegistry,
} from '../../primitives/virtual/context'
import { VirtualOptions } from '../../primitives/virtual/virtual-options'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { bySlot, renderUI } from '../helpers'

/** A bare option that takes the id and the set position of its row, as the option parts do. */
function RowOption({ children }: { children: ReactNode }) {
	const row = use(OptionRowContext)

	return (
		<div
			role="option"
			tabIndex={-1}
			id={row?.id}
			aria-setsize={row?.setSize}
			aria-posinset={row?.posInSet}
		>
			{children}
		</div>
	)
}

/** Makes `count` items, keyed by id. */
const makeItems = (count: number) =>
	Array.from({ length: count }, (_, index) => ({
		id: index,
		label: `Item ${index}`,
		disabled: index === 3,
	}))

// jsdom has no layout; react-virtual sees a 0-height scroll container and
// renders zero items. These tests assert the outer container slot. The browser
// suite (`browser/virtualization.test.tsx`) tests the window of rendered items.

describe('VirtualOptions', () => {
	function TestPanel({ items: itemList }: { items: { id: number; label: string }[] }) {
		return (
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions items={itemList} getKey={(item) => String(item.id)}>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>
		)
	}

	// The wrapper mounts even at zero items (the scroll-ancestor walk needs its
	// ref) so the listbox is never CSS `:empty` under virtualization. Combobox
	// and CommandPalette hang their "No results" rules off this attribute
	// instead; without it a filtered-to-zero virtual list shows a blank panel.
	it('stamps data-empty on the wrapper when the item list is empty', () => {
		const { container } = renderUI(<TestPanel items={[]} />)

		expect(bySlot(container, 'virtual-options')).toHaveAttribute('data-empty')
	})

	it('leaves data-empty off the wrapper when items are present', () => {
		const { container } = renderUI(<TestPanel items={makeItems(1)} />)

		expect(bySlot(container, 'virtual-options')).not.toHaveAttribute('data-empty')
	})

	// Up to the threshold, the window keeps each row, also where the scroller
	// measures no height, as in jsdom.
	it('renders each item up to the threshold', () => {
		renderUI(<TestPanel items={makeItems(WINDOW_ABOVE)} />)

		expect(screen.getAllByRole('option')).toHaveLength(WINDOW_ABOVE)
	})

	it('windows the items past the threshold', () => {
		renderUI(<TestPanel items={makeItems(WINDOW_ABOVE + 1)} />)

		expect(screen.queryAllByRole('option')).toHaveLength(0)
	})

	// An owner reads the selected option in the mount commit, before the scroller
	// has measured. jsdom holds that state.
	it('renders the first selected option of a windowed list before it measures', () => {
		const { container } = renderUI(
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions
					items={makeItems(200)}
					getKey={(item) => String(item.id)}
					isSelected={(item) => item.id === 120 || item.id === 150}
				>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>,
		)

		const option = screen.getByRole('option', { name: 'Item 120' })

		expect(screen.getAllByRole('option')).toEqual([option])

		expect(option).toHaveAttribute('aria-posinset', '121')

		const heights = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="virtual-options-spacer"]'),
			(spacer) => Number.parseFloat(spacer.style.height),
		)

		// The spacers hold the 120 rows above and the 79 rows below at one height.
		expect(heights).toHaveLength(2)

		expect((heights[0] ?? 0) / 120).toBe((heights[1] ?? 0) / 79)
	})

	it.each([
		['passes over a disabled selected option', [3, 120], 'Item 120'],
		['renders a disabled selected option when no other is selected', [3], 'Item 3'],
		['renders the first item when it is the selected one', [0], 'Item 0'],
	])('%s before it measures', (_name, selected, expected) => {
		renderUI(
			<div role="listbox">
				<VirtualOptions
					items={makeItems(200)}
					getKey={(item) => String(item.id)}
					isDisabled={(item) => item.disabled}
					isSelected={(item) => selected.includes(item.id)}
				>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>,
		)

		expect(screen.getByRole('option')).toHaveTextContent(expected)
	})

	it('adds no spacer to a list up to the threshold with a selected option', () => {
		const { container } = renderUI(
			<div role="listbox">
				<VirtualOptions
					items={makeItems(WINDOW_ABOVE)}
					getKey={(item) => String(item.id)}
					isSelected={(item) => item.id === 50}
				>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>,
		)

		expect(screen.getAllByRole('option')).toHaveLength(WINDOW_ABOVE)

		expect(bySlot(container, 'virtual-options-spacer')).toBeNull()
	})

	it('gives each option its true set position', () => {
		renderUI(<TestPanel items={makeItems(3)} />)

		const option = screen.getByRole('option', { name: 'Item 1' })

		expect(option).toHaveAttribute('aria-setsize', '3')

		expect(option).toHaveAttribute('aria-posinset', '2')
	})

	// The list holds its ids while they are the same, and takes the new ids when
	// items come after them.
	it('gives an id to each option that comes after the others', () => {
		const { rerender } = renderUI(<TestPanel items={makeItems(2)} />)

		rerender(<TestPanel items={makeItems(3)} />)

		const ids = screen.getAllByRole('option').map((option) => option.id)

		expect(new Set(ids).size).toBe(3)

		expect(ids).not.toContain('')
	})

	// `aria-activedescendant` is a list of ids split at white space, so an id
	// with a space names two elements.
	it('makes an id with no white space from a key with a space', () => {
		renderUI(
			<div role="listbox">
				<VirtualOptions items={['New York']} getKey={(city) => city}>
					{(city) => <RowOption>{city}</RowOption>}
				</VirtualOptions>
			</div>,
		)

		expect(screen.getByRole('option').id).toMatch(/^\S+:New%20York$/)
	})
})

// Registration does not depend on a rendered row: a windowed `VirtualOptions`
// builds and registers the source from `items` and `getKey`, whatever the
// window (zero rows under jsdom). These tests thus run under jsdom. The browser suite
// (`test:browser`) and `__tests__/hooks/use-a11y-roving.test.tsx` cover the
// windowing and the keys across the edge of the window.
describe('VirtualOptions: item source registration', () => {
	const items = makeItems(WINDOW_ABOVE + 1)

	/** A registry that records each registration and holds the current source. */
	function createRegistry() {
		const sources: VirtualItemSource[] = []

		let current: VirtualItemSource | null = null

		const registry: VirtualItemSourceRegistry = {
			idPrefix: 'list',
			register: (source) => {
				current = source

				sources.push(source)

				return () => {
					if (current === source) current = null
				}
			},
		}

		return { registry, sources, current: () => current }
	}

	const panel = (
		registry: VirtualItemSourceRegistry,
		prefix = 'opt',
		withIsDisabled = true,
		list = items,
	) => (
		<VirtualItemSourceContext value={registry}>
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions
					items={list}
					getKey={(item) => `${prefix}-${item.id}`}
					isDisabled={withIsDisabled ? (item) => item.disabled : undefined}
					getTextValue={(item) => `${prefix} ${item.label}`}
				>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>
		</VirtualItemSourceContext>
	)

	it('registers an index-based source', () => {
		const { registry, current } = createRegistry()

		renderUI(panel(registry))

		expect(current()?.count).toBe(WINDOW_ABOVE + 1)

		expect(current()?.getKey(3)).toMatch(/^list\S+:opt-3$/)

		expect(current()?.isDisabled?.(3)).toBe(true)

		expect(current()?.isDisabled?.(4)).toBe(false)

		expect(current()?.getTextValue?.(4)).toBe('opt Item 4')
	})

	it('removes the registered source on unmount', () => {
		const { registry, current } = createRegistry()

		const { unmount } = renderUI(panel(registry))

		expect(current()).not.toBeNull()

		unmount()

		expect(current()).toBeNull()
	})

	// The docs callers pass inline callbacks. A render with new callbacks that
	// give the same ids keeps the source, and the source reads the newest
	// callbacks when it runs. New ids are a new source.
	it('keeps the source across a render with new inline callbacks', () => {
		const { registry, sources, current } = createRegistry()

		const { rerender } = renderUI(panel(registry))

		const first = current()

		rerender(panel(registry))

		expect(current()).toBe(first)

		expect(sources).toHaveLength(1)

		rerender(panel(registry, 'b'))

		expect(current()).not.toBe(first)

		expect(current()?.getKey(4)).toMatch(/^list\S+:b-4$/)

		expect(current()?.getTextValue?.(4)).toBe('b Item 4')

		// A callback that leaves drops out of the source.
		const second = current()

		rerender(panel(registry, 'b', false))

		expect(current()).not.toBe(second)

		expect(current()?.isDisabled).toBeUndefined()
	})

	// Up to the threshold, each option is in the document, and the owner moves
	// through the rows. A filter across the threshold removes the source.
	it('registers no source up to the threshold', () => {
		const { registry, current } = createRegistry()

		const { rerender } = renderUI(panel(registry))

		expect(current()).not.toBeNull()

		rerender(panel(registry, 'opt', true, items.slice(0, WINDOW_ABOVE)))

		expect(current()).toBeNull()
	})

	it('renders without a registering ancestor', () => {
		const { container } = renderUI(
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions items={items} getKey={(item) => String(item.id)}>
					{(item) => <RowOption>{item.label}</RowOption>}
				</VirtualOptions>
			</div>,
		)

		expect(bySlot(container, 'virtual-options')).toBeInTheDocument()
	})
})

describe('useVirtualItemSourceRegistry', () => {
	const source = (count: number): VirtualItemSource => ({
		count,
		getKey: (index) => `opt-${index}`,
		scrollToIndex: () => {},
	})

	it('sets the source ref and calls onRegister on each registration', () => {
		const onRegister = vi.fn()

		const { result } = renderHook(() => useVirtualItemSourceRegistry(onRegister))

		const first = source(2)

		result.current.registry.register(first)

		expect(result.current.sourceRef.current).toBe(first)

		expect(onRegister).toHaveBeenCalledWith(first)
	})

	// A removal that comes after the next registration leaves that source in place.
	it('clears the source ref only for the current source', () => {
		const onRegister = vi.fn()

		const { result } = renderHook(() => useVirtualItemSourceRegistry(onRegister))

		const { registry, sourceRef } = result.current

		const removeFirst = registry.register(source(2))

		const second = source(3)

		const removeSecond = registry.register(second)

		removeFirst()

		expect(sourceRef.current).toBe(second)

		removeSecond()

		expect(sourceRef.current).toBeNull()

		expect(onRegister).toHaveBeenCalledTimes(2)
	})
})
