import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useListKeepFocus } from '../../components/list/use-list-keep-focus'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { renderUI, screen } from '../helpers'

const IDS = ['a', 'b']

/**
 * A list whose root changes from `<ul>` to `<ol>` with `swap`, as a reorderable
 * List moves its `<ul>` into the dnd-kit parts. Each row then mounts again.
 */
function Rows({ swap }: { swap: boolean }) {
	const [root, setRoot] = useState<HTMLElement | null>(null)

	useListKeepFocus(root, { ids: IDS, onRemove: false })

	const rows = IDS.map((id) => (
		<li key={id} data-slot="list-item" data-item-id={id}>
			<span>{id}</span>
			<button type="button">Remove {id}</button>
		</li>
	))

	return (
		<>
			{swap ? <ol ref={setRoot}>{rows}</ol> : <ul ref={setRoot}>{rows}</ul>}
			<button type="button">Outside</button>
		</>
	)
}

describe('useListKeepFocus', () => {
	it('gives the focus to the same control of the new row when the rows mount again', () => {
		const { rerender } = renderUI(<Rows swap={false} />)

		screen.getByRole('button', { name: 'Remove b' }).focus()

		rerender(<Rows swap />)

		const next = screen.getByRole('button', { name: 'Remove b' })

		expect(next.closest('ol')).not.toBeNull()

		expect(document.activeElement).toBe(next)
	})

	it('leaves a focus outside the list where it is', () => {
		const { rerender } = renderUI(<Rows swap={false} />)

		screen.getByRole('button', { name: 'Remove b' }).focus()

		const outside = screen.getByRole('button', { name: 'Outside' })

		outside.focus()

		rerender(<Rows swap />)

		expect(document.activeElement).toBe(outside)
	})

	// A press on empty space moves the focus to `<body>` with no `focusin`.
	it('leaves a focus that went to the body there', async () => {
		const { rerender } = renderUI(<Rows swap={false} />)

		const button = screen.getByRole('button', { name: 'Remove b' })

		button.focus()

		button.blur()

		// The keep drops the element one microtask after the blur.
		await Promise.resolve()

		rerender(<Rows swap />)

		expect(document.activeElement).toBe(document.body)
	})
})

/** A list of `ids` with a Remove button in each row, in a section with its own focus keep. */
function Removable({
	ids,
	onRemove = true,
	locked,
}: {
	ids: string[]
	onRemove?: boolean
	/** The row whose Remove button is disabled. */
	locked?: string
}) {
	const [root, setRoot] = useState<HTMLElement | null>(null)

	const [section, setSection] = useState<HTMLElement | null>(null)

	useFocusKeep(section)

	useListKeepFocus(root, { ids, onRemove })

	return (
		<>
			<section ref={setSection} tabIndex={-1} aria-label="Section">
				<ul ref={setRoot}>
					{ids.map((id) => (
						<li key={id} data-slot="list-item" data-item-id={id}>
							<button type="button">Open {id}</button>
							<button type="button" disabled={id === locked}>
								Remove {id}
							</button>
						</li>
					))}
				</ul>
			</section>
			<button type="button">Outside</button>
		</>
	)
}

describe('useListKeepFocus with onRemove', () => {
	const button = (name: string) => screen.getByRole('button', { name })

	/** Removes rows until `after` stays, with the focus on the Remove button of `focused`. */
	async function remove(
		focused: string,
		after: string[],
		props?: { onRemove?: boolean; locked?: string },
	) {
		const { rerender } = renderUI(<Removable ids={['a', 'b', 'c', 'd']} {...props} />)

		screen.getByRole('button', { name: `Remove ${focused}` }).focus()

		rerender(<Removable ids={after} {...props} />)

		// The keep reads the removal in a mutation observer.
		await Promise.resolve()

		return document.activeElement
	}

	it('gives the focus to the same control of the row that takes the place', async () => {
		expect(await remove('b', ['a', 'c', 'd'])).toBe(button('Remove c'))
	})

	it('finds that row by its key when more than one row goes', async () => {
		expect(await remove('b', ['d'])).toBe(button('Remove d'))
	})

	it('gives the focus to the last row when no row follows', async () => {
		expect(await remove('d', ['a', 'b', 'c'])).toBe(button('Remove c'))
	})

	it('gives the focus to the first tab stop of the row when that control is disabled', async () => {
		expect(await remove('b', ['a', 'c', 'd'], { locked: 'c' })).toBe(button('Open c'))
	})

	it('keeps the focus in the keep around the list when the list is empty', async () => {
		expect(await remove('a', [])).toBe(screen.getByRole('region', { name: 'Section' }))
	})

	it('leaves the loss to the keep around the list without onRemove', async () => {
		expect(await remove('b', ['a', 'c', 'd'], { onRemove: false })).toBe(
			screen.getByRole('region', { name: 'Section' }),
		)
	})
})
