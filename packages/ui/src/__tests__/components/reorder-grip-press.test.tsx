import { renderHook } from '@testing-library/react'
import { useDragControls } from 'motion/react'
import type { MockInstance } from 'vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { List, ListItem } from '../../components/list'
import { allBySlot, fireEvent, renderUI } from '../helpers'

// The reorder grip of a List starts a Motion drag from its press. Motion refuses a press that is not the
// primary button, but a macOS Ctrl-click sends `button === 0` with `ctrlKey`. The context menu
// that it opens can take the release, so the drag stays live with no pointer down. The grip
// must start a drag only from a primary press (`isPrimaryPress`).

// The jsdom mock gives each caller the same controls. The run restores each spy before a test.
let start: MockInstance

beforeEach(() => {
	start = vi.spyOn(renderHook(useDragControls).result.current, 'start')
})

const items = [
	{ id: 'a', label: 'Alpha' },
	{ id: 'b', label: 'Bravo' },
]

/** The grip of each surface, rendered with two items so that it shows. */
const grips = {
	List: () =>
		allBySlot(
			renderUI(
				<List items={items} getKey={(item) => item.id} onReorder={() => {}}>
					{(item) => <ListItem>{item.label}</ListItem>}
				</List>,
			).container,
			'list-handle',
		)[0],
}

describe.each(Object.entries(grips))('%s reorder grip', (_, grip) => {
	it('starts a drag from a primary press', () => {
		fireEvent.pointerDown(grip() as Element, { button: 0, isPrimary: true })

		expect(start).toHaveBeenCalledTimes(1)
	})

	it.for([
		['starts no drag from a Ctrl-click', { button: 0, ctrlKey: true, isPrimary: true }],
		['starts no drag from a secondary button', { button: 2, isPrimary: true }],
		['starts no drag from a pointer that is not primary', { button: 0, isPrimary: false }],
	] as const)('%s', ([, init]) => {
		fireEvent.pointerDown(grip() as Element, init)

		expect(start).not.toHaveBeenCalled()
	})
})
