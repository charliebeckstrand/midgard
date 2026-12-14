import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { EntryWindow } from '../../hooks/use-entry-window'
import { useEntryWindow } from '../../hooks/use-entry-window'
import { serverMarkup } from '../helpers/hydrate'
import { stubRunningTransitions } from '../helpers/running-transitions'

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
		const entry = stubRunningTransitions('scale')

		const { group } = renderGroup(true)

		expect(group).toHaveAttribute('data-entry')

		await entry.land()

		expect(group).not.toHaveAttribute('data-entry')
	})

	// A series that a toggle shows again enters in the open window, and holds it.
	it('keeps the window open for an entry that starts after the first one', async () => {
		const first = stubRunningTransitions('scale')

		const { group } = renderGroup(true)

		// The second stub replaces the first, so the element now runs only the second entry.
		const second = stubRunningTransitions('scale')

		await first.land()

		expect(group).toHaveAttribute('data-entry')

		await second.land()

		expect(group).not.toHaveAttribute('data-entry')
	})

	it('closes the window when opens turns false', () => {
		stubRunningTransitions('scale')

		const { group, seen, rerender } = renderGroup(true)

		rerender(false)

		expect(seen.current?.open).toBe(false)

		expect(group).not.toHaveAttribute('data-entry')
	})
})
