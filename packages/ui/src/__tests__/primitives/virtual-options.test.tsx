import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { VirtualOptions } from '../../primitives/virtual'
import type { VirtualItemSourceRegistry } from '../../primitives/virtual/context'
import {
	VirtualItemSourceContext,
	useVirtualItemSourceRegistry,
} from '../../primitives/virtual/context'
import { bySlot, renderUI } from '../helpers'

// jsdom has no layout; react-virtual sees a 0-height scroll container and
// renders zero items. These tests assert the outer container slot. The browser
// suite (`browser/virtualization.test.tsx`) tests the window of rendered items.

describe('VirtualOptions', () => {
	const items = Array.from({ length: 1_000 }, (_, index) => ({ id: index, label: `Item ${index}` }))

	function TestPanel({ items: itemList }: { items: { id: number; label: string }[] }) {
		return (
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions items={itemList} estimateSize={32} getOptionId={(item) => `opt-${item.id}`}>
					{(item, _index, meta) => (
						<div role="option" tabIndex={-1} {...meta}>
							{item.label}
						</div>
					)}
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
		const { container } = renderUI(<TestPanel items={items} />)

		expect(bySlot(container, 'virtual-options')).not.toHaveAttribute('data-empty')
	})
})

// Registration does not depend on a rendered row: `VirtualOptions` builds and
// registers the source from `items` and `getOptionId`, whatever the window
// (zero rows under jsdom). These tests thus run under jsdom. The browser suite
// (`test:browser`) and `__tests__/hooks/use-a11y-roving.test.tsx` cover the
// windowing and the keys across the edge of the window.
describe('VirtualOptions: item source registration', () => {
	const items = Array.from({ length: 50 }, (_, index) => ({
		id: index,
		label: `Item ${index}`,
		disabled: index === 3,
	}))

	/** A registry that records each registration and holds the current source. */
	function createRegistry() {
		const sources: VirtualItemSource[] = []

		let current: VirtualItemSource | null = null

		const registry: VirtualItemSourceRegistry = {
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

	const panel = (registry: VirtualItemSourceRegistry, prefix = 'opt', withIsDisabled = true) => (
		<VirtualItemSourceContext value={registry}>
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions
					items={items}
					estimateSize={32}
					getOptionId={(item) => `${prefix}-${item.id}`}
					isDisabled={withIsDisabled ? (item) => item.disabled : undefined}
					getTextValue={(item) => `${prefix} ${item.label}`}
				>
					{(item, _index, meta) => (
						<div role="option" tabIndex={-1} {...meta}>
							{item.label}
						</div>
					)}
				</VirtualOptions>
			</div>
		</VirtualItemSourceContext>
	)

	it('registers an index-based source', () => {
		const { registry, current } = createRegistry()

		renderUI(panel(registry))

		expect(current()?.count).toBe(50)

		expect(current()?.getKey(3)).toBe('opt-3')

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

		expect(current()?.getKey(4)).toBe('b-4')

		expect(current()?.getTextValue?.(4)).toBe('b Item 4')

		// A callback that leaves drops out of the source.
		const second = current()

		rerender(panel(registry, 'b', false))

		expect(current()).not.toBe(second)

		expect(current()?.isDisabled).toBeUndefined()
	})

	it('renders without a registering ancestor', () => {
		const { container } = renderUI(
			<div role="listbox" style={{ maxHeight: '200px', overflow: 'auto' }}>
				<VirtualOptions items={items} getOptionId={(item) => `opt-${item.id}`}>
					{(item, _index, meta) => (
						<div role="option" tabIndex={-1} {...meta}>
							{item.label}
						</div>
					)}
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
