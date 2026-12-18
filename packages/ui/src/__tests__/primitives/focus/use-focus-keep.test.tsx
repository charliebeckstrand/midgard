import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useFocusKeep } from '../../../primitives/focus/use-focus-keep'
import { fireEvent, renderUI, screen } from '../../helpers'

/** A keep around a list of buttons, with an optional keep inside it that holds `b` and `c`. */
function Keeps({
	shown,
	inner,
	restoreInner,
}: {
	shown: readonly string[]
	inner: boolean
	restoreInner?: boolean
}) {
	const [outer, setOuter] = useState<HTMLElement | null>(null)

	const [innerRoot, setInnerRoot] = useState<HTMLElement | null>(null)

	useFocusKeep(outer)

	useFocusKeep(inner ? innerRoot : null, {
		restore: () => (restoreInner ? (innerRoot?.querySelector('button') ?? null) : null),
	})

	const buttons = (names: readonly string[]) =>
		names
			.filter((name) => shown.includes(name))
			.map((name) => (
				<button key={name} type="button">
					{name}
				</button>
			))

	return (
		<div ref={setOuter} tabIndex={-1} data-testid="outer">
			{buttons(['a'])}
			{inner ? (
				<div ref={setInnerRoot} tabIndex={-1} data-testid="inner">
					{buttons(['b', 'c'])}
				</div>
			) : (
				buttons(['b', 'c'])
			)}
		</div>
	)
}

/** A keep around a portal that holds a button. `keep` false turns the keep off. */
function Portaled({ open, keep = true }: { open: boolean; keep?: boolean }) {
	const [root, setRoot] = useState<HTMLElement | null>(null)

	useFocusKeep(keep ? root : null)

	return (
		<div ref={setRoot} tabIndex={-1} data-testid="root">
			{open && (
				<div data-slot="portal">
					<button type="button">Item</button>
				</div>
			)}
		</div>
	)
}

/** Lets the mutation observers run. */
const settle = () => act(async () => {})

describe('useFocusKeep', () => {
	// The root can be out of view, so the focus moves with no scroll.
	it('gives the focus to the root when the focused element leaves the DOM', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b']} inner={false} />)

		const outer = screen.getByTestId('outer')

		const focus = vi.spyOn(outer, 'focus')

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		rerender(<Keeps shown={['a']} inner={false} />)

		await settle()

		expect(document.activeElement).toBe(outer)

		expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
	})

	it('leaves a focus that went to the body there', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b']} inner={false} />)

		const b = screen.getByRole('button', { name: 'b' })

		act(() => b.focus())

		act(() => b.blur())

		await settle()

		rerender(<Keeps shown={['a']} inner={false} />)

		await settle()

		expect(document.activeElement).toBe(document.body)
	})

	// The keep holds only a focus in its root. A loss outside the root is not
	// its loss, also when the root changes after it.
	it('leaves a focus that left the root and then fell to the body', async () => {
		const tree = (shown: string[], outside: boolean) => (
			<>
				<Keeps shown={shown} inner={false} />
				{outside && <button type="button">Outside</button>}
			</>
		)

		const { rerender } = renderUI(tree(['a', 'b'], true))

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		act(() => screen.getByRole('button', { name: 'Outside' }).focus())

		rerender(tree(['a', 'b'], false))

		rerender(tree(['a'], false))

		await settle()

		expect(document.activeElement).toBe(document.body)
	})

	// The blur of a press outside the root can remove the element in the same
	// task, as when a Grid editor commits on a click outside the grid.
	it('leaves the focus where a press outside the root puts it', async () => {
		const tree = (shown: string[]) => (
			<>
				<Keeps shown={shown} inner={false} />
				<p>Outside</p>
			</>
		)

		const { rerender } = renderUI(tree(['a', 'b']))

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		fireEvent.pointerDown(screen.getByText('Outside'))

		rerender(tree(['a']))

		await settle()

		expect(document.activeElement).toBe(document.body)
	})

	// A surface in a portal, such as a menu, gives the focus back by itself. A
	// portal with a `container` in the root does not make its loss a loss of
	// the keep.
	it('leaves a focus in a portal in the root to the portal', async () => {
		const { rerender } = renderUI(<Portaled open />)

		act(() => screen.getByRole('button', { name: 'Item' }).focus())

		rerender(<Portaled open={false} />)

		await settle()

		expect(document.activeElement).toBe(document.body)
	})

	// The keep starts while the portal holds the focus.
	it('leaves a focus that a portal in the root held at the start of the keep', async () => {
		const { rerender } = renderUI(<Portaled open keep={false} />)

		act(() => screen.getByRole('button', { name: 'Item' }).focus())

		rerender(<Portaled open />)

		rerender(<Portaled open={false} />)

		await settle()

		expect(document.activeElement).toBe(document.body)
	})

	it('gives a loss in an inner keep to the target of the inner keep', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b', 'c']} inner restoreInner />)

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		rerender(<Keeps shown={['a', 'c']} inner restoreInner />)

		await settle()

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'c' }))
	})

	it('gives the loss to the outer keep when the inner keep has no target', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b', 'c']} inner />)

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		rerender(<Keeps shown={['a', 'c']} inner />)

		await settle()

		expect(document.activeElement).toBe(screen.getByTestId('outer'))
	})

	it('gives the loss to the outer keep when the root of the inner keep goes', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b', 'c']} inner restoreInner />)

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		rerender(<Keeps shown={['a', 'b', 'c']} inner={false} />)

		await settle()

		expect(document.activeElement).toBe(screen.getByTestId('outer'))
	})
})
