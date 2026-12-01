import { act, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusKeep } from '../../../primitives/focus/use-focus-keep'
import { renderUI, screen } from '../../helpers'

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

/** Lets the mutation observers run. */
const settle = () => act(async () => {})

describe('useFocusKeep', () => {
	it('gives the focus to the root when the focused element leaves the DOM', async () => {
		const { rerender } = renderUI(<Keeps shown={['a', 'b']} inner={false} />)

		act(() => screen.getByRole('button', { name: 'b' }).focus())

		rerender(<Keeps shown={['a']} inner={false} />)

		await settle()

		expect(document.activeElement).toBe(screen.getByTestId('outer'))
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
