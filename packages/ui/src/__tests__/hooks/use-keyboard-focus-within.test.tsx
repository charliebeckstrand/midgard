import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { useKeyboardFocusWithin } from '../../hooks/use-keyboard-focus-within'
import { act, renderUI, screen, setupUser, waitFor } from '../helpers'

/**
 * The focus state of `useKeyboardFocusWithin` in jsdom. Like Firefox and
 * WebKit, jsdom sends no blur when it removes the focused element. Thus these
 * cases hold the paths that Chromium covers with its blur on a removal.
 */
describe('useKeyboardFocusWithin', () => {
	type Place = 'first' | 'second' | null

	/** A scope that shows its focus state in `data-held`, with the card when `place` is its name. */
	function Scope({ name, place }: { name: Exclude<Place, null>; place: Place }) {
		const ref = useRef<HTMLElement | null>(null)

		const held = useKeyboardFocusWithin(ref, true)

		return (
			<section ref={ref} aria-label={name} data-held={held}>
				{place === name && <button type="button">Card</button>}
				<button type="button">{`${name} control`}</button>
			</section>
		)
	}

	function Board({ place }: { place: Place }) {
		return (
			<>
				<Scope name="first" place={place} />
				<Scope name="second" place={place} />
			</>
		)
	}

	const held = (name: string) => screen.getByRole('region', { name }).dataset.held

	it('holds while the keyboard focus is in the scope, and lets go when it leaves', async () => {
		const user = setupUser()

		renderUI(<Board place="first" />)

		await user.tab()

		expect(held('first')).toBe('true')

		await user.tab()

		await user.tab()

		expect(held('first')).toBe('false')

		expect(held('second')).toBe('true')
	})

	it('stays away after Escape while the focus passes a control that does not count', async () => {
		function Tile() {
			const ref = useRef<HTMLElement | null>(null)

			const held = useKeyboardFocusWithin(ref, true, '[data-own-tooltip]')

			return (
				<>
					<section ref={ref} aria-label="tile" data-held={held}>
						<button type="button">Move</button>
						<button type="button" data-own-tooltip="">
							Expand
						</button>
						<button type="button">Remove</button>
					</section>
					<button type="button">Outside</button>
				</>
			)
		}

		const user = setupUser()

		renderUI(<Tile />)

		await user.tab()

		expect(held('tile')).toBe('true')

		await user.keyboard('{Escape}')

		expect(held('tile')).toBe('false')

		await user.tab()

		await user.tab()

		expect(screen.getByRole('button', { name: 'Remove' })).toHaveFocus()

		expect(held('tile')).toBe('false')

		await user.tab()

		await user.tab({ shift: true })

		expect(held('tile')).toBe('true')
	})

	it('lets go when a removal moves the focus to another scope with no blur', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<Board place="first" />)

		await user.tab()

		expect(held('first')).toBe('true')

		rerender(<Board place="second" />)

		act(() => screen.getByRole('button', { name: 'Card' }).focus())

		expect(held('second')).toBe('true')

		expect(held('first')).toBe('false')
	})

	it('lets go when a removal leaves the focus on the body with no blur', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<Board place="first" />)

		await user.tab()

		expect(held('first')).toBe('true')

		rerender(<Board place={null} />)

		await waitFor(() => expect(held('first')).toBe('false'))
	})
})
