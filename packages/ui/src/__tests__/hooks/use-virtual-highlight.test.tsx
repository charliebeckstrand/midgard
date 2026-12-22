import { renderHook } from '@testing-library/react'
import type { KeyboardEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { HighlightOrigin, VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { followVirtualHighlight } from '../../hooks/a11y/use-a11y-roving'
import type { VirtualHighlightOptions } from '../../hooks/a11y/use-virtual-highlight'
import { useVirtualHighlight } from '../../hooks/a11y/use-virtual-highlight'
import { NO_HOVER_QUERY } from '../../utilities/media-query'
import { attach, stubMatchMedia, waitFor } from '../helpers'

const OPTION = '[role="option"]'

describe('useVirtualHighlight', () => {
	/** A mounted list with a row for each id, and the input that owns it. */
	function setup(ids: string[], options: Partial<VirtualHighlightOptions> = {}) {
		const list = attach(document.createElement('div'))

		const input = attach(document.createElement('input'))

		const addRow = (id: string) => {
			const row = document.createElement('div')

			row.setAttribute('role', 'option')

			row.id = id

			list.append(row)

			return row
		}

		const rows = ids.map(addRow)

		const listRef = { current: list }

		const inputRef = { current: input }

		const { result, rerender } = renderHook(
			(props: Partial<VirtualHighlightOptions>) =>
				useVirtualHighlight({
					open: true,
					query: '',
					listRef,
					list,
					inputRef,
					itemSelector: OPTION,
					...options,
					...props,
				}),
			{ initialProps: {} },
		)

		const press = (key: string) =>
			result.current.onKeyDown({
				key,
				target: input,
				preventDefault: vi.fn(),
			} as unknown as KeyboardEvent)

		return { list, input, rows, addRow, result, rerender, press }
	}

	it('has no highlight on an open with an empty query, and seeds on an open with a query', () => {
		const { input, rows, rerender } = setup(['a', 'b'])

		expect(input).not.toHaveAttribute('aria-activedescendant')

		rerender({ open: false, query: 'x' })

		rerender({ open: true, query: 'x' })

		expect(input).toHaveActiveDescendant(rows[0])
	})

	it('seeds no highlight on an open with a query of only white space', () => {
		const { input, rerender } = setup(['a'], { query: '  ' })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		rerender({ query: ' ' })

		expect(input).toHaveAttribute('aria-activedescendant', 'a')
	})

	// A panel keeps its rows for the exit. An open in that exit has the same rows,
	// and a marker that stayed would make the first arrow key start from it.
	it('starts from the first row when the panel opens again in its exit', () => {
		const { input, rows, rerender, press } = setup(['a', 'b', 'c'])

		press('ArrowDown')

		press('ArrowDown')

		expect(input).toHaveActiveDescendant(rows[1])

		rerender({ open: false })

		expect(rows[1]).not.toHaveAttribute('data-active')

		rerender({ open: true })

		press('ArrowDown')

		expect(input).toHaveActiveDescendant(rows[0])
	})

	it('leaves aria-selected to the options at a close when they own it', () => {
		const { rows, rerender, press } = setup(['a'], { manageAriaSelected: false })

		rows[0]?.setAttribute('aria-selected', 'true')

		press('ArrowDown')

		rerender({ open: false })

		expect(rows[0]).toHaveAttribute('aria-selected', 'true')
	})

	it('gives the open that anchorOnOpen announces to onAnchor, and not the next one', () => {
		const onAnchor = vi.fn()

		const { list, result, rerender } = setup(['a'], { onAnchor })

		rerender({ open: false })

		result.current.anchorOnOpen()

		rerender({ open: true })

		expect(onAnchor).toHaveBeenCalledExactlyOnceWith(list, null)

		rerender({ open: false })

		rerender({ open: true })

		expect(onAnchor).toHaveBeenCalledOnce()
	})

	it('seeds the rows of a new list in one open', () => {
		const { input, rerender } = setup(['a'])

		rerender({ query: 'x' })

		const next = attach(document.createElement('div'))

		const row = document.createElement('div')

		row.setAttribute('role', 'option')

		row.id = 'next'

		next.append(row)

		rerender({ query: 'x', list: next, listRef: { current: next } })

		expect(input).toHaveActiveDescendant(row)
	})

	it('settles after a seed that a change of the rows causes', async () => {
		const { input, rows, addRow, rerender } = setup(['a'])

		const settled: (string | null)[] = []

		const onSettle = () => settled.push(input.getAttribute('aria-activedescendant'))

		rerender({ query: 'x', onSettle })

		addRow('b')

		rows[0]?.remove()

		await waitFor(() => expect(settled.at(-1)).toBe('b'))
	})
})

// The step that the observer and the registration of a source run. A plain-object source
// takes the place of the one that `VirtualOptions` registers, so no virtualizer
// runs (CONVENTIONS §10.3).
describe('followVirtualHighlight', () => {
	let lists = 0

	/** An attached list of option rows and its input, as the panel and the trigger hold them. */
	function makeList(labels: string[]) {
		const scope = `reanchor-${lists++}`

		const node = attach(document.createElement('div'))

		const rows = labels.map((label) => {
			const row = document.createElement('div')

			row.setAttribute('role', 'option')

			row.id = `${scope}-${label}`

			node.append(row)

			return row
		})

		const input = attach(document.createElement('input'))

		return { node, rows, input }
	}

	function makeSource(count: number): VirtualItemSource {
		return { count, getKey: (index) => `opt-${index}`, scrollToIndex: vi.fn() }
	}

	/** Puts the highlight on `row`, as a seed or an arrow key does. */
	function highlight(input: HTMLInputElement, row: HTMLElement) {
		row.setAttribute('data-active', '')

		input.setAttribute('aria-activedescendant', row.id)
	}

	function reanchor(
		node: HTMLElement,
		input: HTMLInputElement,
		options: { origin: HighlightOrigin; source?: VirtualItemSource },
	) {
		const originRef = { current: options.origin }

		followVirtualHighlight(originRef, node, OPTION, options.source ?? null, { current: input })

		return { originRef }
	}

	// A plain open leaves the highlight empty. A scroll changes the rows of the
	// window, and that must not seed row 0, scroll back to it, and arm Enter.
	it('keeps an empty highlight empty when the window of a source changes', () => {
		const { node, input } = makeList([])

		const source = makeSource(50)

		reanchor(node, input, { origin: 'empty', source })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})

	it('seeds the top match when rows mount after a filter change that seeded nothing', () => {
		const { node, rows, input } = makeList(['apple', 'apricot'])

		reanchor(node, input, { origin: 'seeded' })

		expect(input).toHaveActiveDescendant(rows[0])

		expect(rows[0]).toHaveAttribute('data-active')
	})

	it('seeds the top match of a source after a filter change that seeded nothing', () => {
		const { node, input } = makeList([])

		reanchor(node, input, { origin: 'seeded', source: makeSource(50) })

		expect(input).toHaveAttribute('aria-activedescendant', 'opt-0')
	})

	// The create row goes after the matches, so a match that mounts is the new top.
	it('moves a seeded highlight to a new top match that mounts above it', () => {
		const { node, rows, input } = makeList(['apple', 'create'])

		const [apple, create] = rows

		highlight(input, create as HTMLElement)

		reanchor(node, input, { origin: 'seeded' })

		expect(input).toHaveActiveDescendant(apple)

		expect(apple).toHaveAttribute('data-active')

		expect(create).not.toHaveAttribute('data-active')
	})

	// A result set with no match empties the list. The next result set must get
	// the top match again.
	it('seeds the next rows after the swap that dropped the row of the highlight', () => {
		const { node, rows, input } = makeList(['old'])

		highlight(input, rows[0] as HTMLElement)

		rows[0]?.remove()

		const { originRef } = reanchor(node, input, { origin: 'moved' })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(originRef.current).toBe('seeded')

		const next = document.createElement('div')

		next.setAttribute('role', 'option')

		next.id = `${rows[0]?.id}-next`

		node.append(next)

		followVirtualHighlight(originRef, node, OPTION, null, { current: input })

		expect(input).toHaveActiveDescendant(next)
	})

	it('keeps a highlight that the user moved while its row stays', () => {
		const { node, rows, input } = makeList(['apple', 'apricot'])

		highlight(input, rows[1] as HTMLElement)

		const { originRef } = reanchor(node, input, { origin: 'moved' })

		expect(input).toHaveActiveDescendant(rows[1])

		expect(rows[0]).not.toHaveAttribute('data-active')

		expect(originRef.current).toBe('moved')
	})

	it('keeps a highlight that the user moved to a row out of the window of a source', () => {
		const { node, input } = makeList([])

		const source = makeSource(50)

		input.setAttribute('aria-activedescendant', 'opt-3')

		reanchor(node, input, { origin: 'moved', source })

		expect(input).toHaveAttribute('aria-activedescendant', 'opt-3')

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})

	it('marks a row of a source again when it mounts again, and leaves a pressed button', () => {
		const { node, rows, input } = makeList(['apple', 'pear'])

		const apple = rows[0] as HTMLElement

		const pear = rows[1] as HTMLElement

		apple.id = 'opt-3'

		pear.id = 'opt-4'

		const pressed = document.createElement('span')

		pressed.dataset.active = ''

		apple.append(pressed)

		input.setAttribute('aria-activedescendant', 'opt-4')

		reanchor(node, input, {
			origin: 'moved',
			source: makeSource(50),
		})

		expect(input).toHaveAttribute('aria-activedescendant', 'opt-4')

		expect(pear).toHaveAttribute('data-active')

		expect(pressed).toHaveAttribute('data-active')
	})

	it('leaves a seeded highlight clear on a device with no hover', () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY)

		const { node, rows, input } = makeList(['apple'])

		reanchor(node, input, { origin: 'seeded' })

		expect(input).not.toHaveAttribute('aria-activedescendant')

		expect(rows[0]).not.toHaveAttribute('data-active')
	})

	// The seed passes over a disabled top row. When the window changes, the
	// highlight on the next row is still the top match, so the list does not
	// scroll back to it.
	it('keeps a seeded highlight on the first enabled index of a source', () => {
		const { node, input } = makeList([])

		const source: VirtualItemSource = { ...makeSource(50), isDisabled: (index) => index === 0 }

		input.setAttribute('aria-activedescendant', 'opt-1')

		reanchor(node, input, { origin: 'seeded', source })

		expect(source.scrollToIndex).not.toHaveBeenCalled()
	})
})
