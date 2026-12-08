import { describe, expect, it, vi } from 'vitest'
import { List, ListItem } from '../../components/list'
import { attach, getSlot } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

const items = [
	{ id: 'a', label: 'Alpha' },
	{ id: 'b', label: 'Bravo' },
]

function list() {
	return (
		<List items={items} getKey={(item) => item.id} onReorder={vi.fn()}>
			{(item) => <ListItem>{item.label}</ListItem>}
		</List>
	)
}

/**
 * A reorderable `List` that hydrates. The server has no dnd-kit parts, so it
 * renders a plain `<ul>`. The setup loads the parts on the client before the
 * case. The hydration render must still match the server markup, and the list
 * must then move into the parts.
 */
describe('reorderable List hydration (real browser)', () => {
	it('hydrates the server markup with no mismatch, then mounts the dnd-kit parts', async () => {
		const container = attach(serverMarkup(list()))

		const serverList = getSlot(container, 'list')

		const { onRecoverableError, consoleError } = hydrate(container, list())

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		// The parts render a new `<ul>`, so the server `<ul>` leaves the DOM.
		await expect.poll(() => getSlot(container, 'list') !== serverList).toBe(true)
	})
})
