import { act, render } from '@testing-library/react'
import { describe, expect, it, onTestFinished } from 'vitest'
import type { EntryWindow } from '../../hooks/use-entry-window'
import { useEntryWindow } from '../../hooks/use-entry-window'
import { deferred } from '../helpers/deferred'
import { serverMarkup } from '../helpers/hydrate'

/**
 * Gives each element a `getAnimations` that returns the list that the case
 * fills. jsdom has none, so with no stub each entry lands at once.
 */
function stubAnimations(): object[] {
	const running: object[] = []

	Object.defineProperty(Element.prototype, 'getAnimations', {
		configurable: true,
		value: () => running,
	})

	onTestFinished(() => {
		Reflect.deleteProperty(Element.prototype, 'getAnimations')
	})

	return running
}

/** An entry transition of `scale`, which lands when the case settles it. */
function entry() {
	const finished = deferred<Animation>()

	// The window reads only these two fields of an animation.
	const animation = {
		transitionProperty: 'scale',
		finished: finished.promise,
	} as unknown as Animation

	return { animation, finished }
}

/** A group element that takes the window. `current` holds the window of the last render. */
function renderGroup(opens: boolean) {
	const seen: { current: EntryWindow | null } = { current: null }

	function Group({ opens }: { opens: boolean }) {
		const entryWindow = useEntryWindow(opens)

		seen.current = entryWindow

		return <div data-testid="group" {...entryWindow.props} />
	}

	const rendered = render(<Group opens={opens} />)

	return {
		seen,
		group: rendered.getByTestId('group'),
		rerender: (next: boolean) => rendered.rerender(<Group opens={next} />),
	}
}

describe('useEntryWindow', () => {
	it('opens no window in the server markup', () => {
		function Group() {
			return <div {...useEntryWindow(true).props} />
		}

		expect(serverMarkup(<Group />).firstElementChild).not.toHaveAttribute('data-entry')
	})

	it('keeps the window open until the entry lands', async () => {
		const running = stubAnimations()

		const first = entry()

		running.push(first.animation)

		const { group } = renderGroup(true)

		expect(group).toHaveAttribute('data-entry')

		running.length = 0

		await act(async () => first.finished.resolve(first.animation))

		expect(group).not.toHaveAttribute('data-entry')
	})

	// A series that a toggle shows again enters in the open window, and holds it.
	it('keeps the window open for an entry that starts after the first one', async () => {
		const running = stubAnimations()

		const first = entry()

		const second = entry()

		running.push(first.animation)

		const { group } = renderGroup(true)

		running.splice(0, 1, second.animation)

		await act(async () => first.finished.resolve(first.animation))

		expect(group).toHaveAttribute('data-entry')

		running.length = 0

		await act(async () => second.finished.resolve(second.animation))

		expect(group).not.toHaveAttribute('data-entry')
	})

	it('closes the window when opens turns false', () => {
		stubAnimations().push(entry().animation)

		const { group, seen, rerender } = renderGroup(true)

		rerender(false)

		expect(seen.current?.open).toBe(false)

		expect(group).not.toHaveAttribute('data-entry')
	})
})
