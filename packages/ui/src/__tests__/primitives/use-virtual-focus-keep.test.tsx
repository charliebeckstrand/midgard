import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { readRowIndex, useVirtualFocusKeep } from '../../primitives/virtual/use-virtual-focus-keep'
import { act, present, renderUI } from '../helpers'

/**
 * A list in a row of an outer list. Its rows sit in groups, and its second row
 * holds a nested list.
 */
function renderList() {
	const { container } = renderUI(
		<div data-index={5}>
			<div data-testid="list">
				<div>
					<span data-index={0}>Name</span>
					<ol>
						<li data-index={1}>
							<a href="#one">One</a>
							<ol>
								<li data-index={0}>
									<a href="#nested">Nested</a>
								</li>
							</ol>
						</li>
					</ol>
				</div>
			</div>
		</div>,
	)

	const list = present(container.querySelector('[data-testid="list"]'), 'the list')

	const link = (href: string) => present(container.querySelector(`a[href="${href}"]`), href)

	return { list, link }
}

describe('readRowIndex', () => {
	it('reads the row of a list whose rows sit in groups', () => {
		const { list, link } = renderList()

		expect(readRowIndex(link('#one'), list)).toBe(1)
	})

	it('reads the row of this list, not the row of a nested list', () => {
		const { list, link } = renderList()

		expect(readRowIndex(link('#nested'), list)).toBe(1)
	})

	it('reads no row for an element of the list outside each row, nor the row of an outer list', () => {
		const { list } = renderList()

		expect(readRowIndex(present(list.firstElementChild, 'the group'), list)).toBeNull()
	})
})

/**
 * A list of three rows that reports the indices that it keeps. While it
 * windows, it renders the first row and each kept row, as a window at the top
 * does.
 */
function KeepList({ enabled, onKeep }: { enabled: boolean; onKeep: (keep: number[]) => void }) {
	const ref = useRef<HTMLUListElement>(null)

	const { keep } = useVirtualFocusKeep(ref, {
		getItemKey: (index) => `row-${index}`,
		findIndex: (key) => Number(String(key).slice(4)),
		enabled,
	})

	onKeep(keep)

	const rows = [0, 1, 2].filter((index) => !enabled || index === 0 || keep.includes(index))

	return (
		<ul ref={ref}>
			{rows.map((index) => (
				<li key={index} data-index={index}>
					<a href={`#row-${index}`}>Row {index}</a>
				</li>
			))}
		</ul>
	)
}

describe('useVirtualFocusKeep', () => {
	it('keeps no row while the list does not window', () => {
		let kept: number[] = []

		const { container } = renderUI(<KeepList enabled={false} onKeep={(keep) => (kept = keep)} />)

		act(() => present(container.querySelector<HTMLElement>('a[href="#row-1"]'), 'a row').focus())

		expect(kept).toEqual([])
	})

	it('keeps the row that holds the focus in the render that starts to window', () => {
		const { container, rerender } = renderUI(<KeepList enabled={false} onKeep={() => {}} />)

		const link = present(container.querySelector<HTMLElement>('a[href="#row-2"]'), 'a row')

		act(() => link.focus())

		rerender(<KeepList enabled onKeep={() => {}} />)

		expect(link.isConnected).toBe(true)

		expect(link).toHaveFocus()
	})
})
