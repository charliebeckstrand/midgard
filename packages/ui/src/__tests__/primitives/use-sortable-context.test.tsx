import type { Announcements } from '@dnd-kit/core'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { ControlScope } from '../../primitives/control/context'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import type { SortableContextOptions } from '../../primitives/sortable/use-sortable-context'
import { useSortableContext } from '../../primitives/sortable/use-sortable-context'

const announcements: Announcements = {
	onDragStart: () => undefined,
	onDragOver: () => undefined,
	onDragEnd: () => undefined,
	onDragCancel: () => undefined,
}

/** Renders the setup with `options`, under a lock scope set to `locked`. */
function renderSetup(options: Partial<SortableContextOptions> = {}, locked = false) {
	const wrapper = ({ children }: { children: ReactNode }) => (
		<ControlScope locked={locked}>{children}</ControlScope>
	)

	return renderHook(
		(props: Partial<SortableContextOptions>) =>
			useSortableContext({
				keyboard: 'sensor',
				announcements,
				dragging: false,
				...options,
				...props,
			}),
		{ wrapper, initialProps: {} },
	)
}

/** The injected drag-cursor rule, or `null` when no drag holds the cursor. */
const cursorRule = () => document.head.querySelector('style[data-drag-cursor]')

describe('useSortableContext', () => {
	afterEach(() => cursorRule()?.remove())

	it('arms the keyboard sensor and describes its keys for the sensor mode', () => {
		const { contextProps } = renderSetup({ keyboard: 'sensor' }).result.current

		expect(contextProps.sensors).toHaveLength(2)

		expect(contextProps.accessibility.screenReaderInstructions?.draggable).toBe(
			intlEn.formatMessage(sortableMessages.sensorInstructions),
		)
	})

	it('arms only the pointer and describes the lift keys for the lift mode', () => {
		const { contextProps } = renderSetup({ keyboard: 'lift' }).result.current

		expect(contextProps.sensors).toHaveLength(1)

		expect(contextProps.accessibility.screenReaderInstructions?.draggable).toBe(
			intlEn.formatMessage(sortableMessages.liftInstructions),
		)
	})

	it('gives the announcements and an id', () => {
		const { contextProps } = renderSetup().result.current

		expect(contextProps.accessibility.announcements).toBe(announcements)

		expect(contextProps.id).not.toBe('')
	})

	it('keeps the identity of the props while their parts hold', () => {
		const { result, rerender } = renderSetup()

		const first = result.current.contextProps

		rerender({})

		expect(result.current.contextProps).toBe(first)
	})

	it('commits a drop while the owner is interactive and no lock applies', () => {
		const { commits, contextProps } = renderSetup().result.current

		expect(commits).toBe(true)

		expect(contextProps.cancelDrop).toBeUndefined()
	})

	it.each([
		['the owner is not interactive', false, false],
		['a lock applies', true, true],
	])('cancels each drop while %s', (_name, interactive, locked) => {
		const { commits, contextProps } = renderSetup({ interactive }, locked).result.current

		expect(commits).toBe(false)

		expect(contextProps.cancelDrop?.({} as never)).toBe(true)
	})

	it('holds the drag cursor while a drag runs', () => {
		const { rerender } = renderSetup()

		expect(cursorRule()).toBeNull()

		rerender({ dragging: true })

		expect(cursorRule()).not.toBeNull()

		rerender({ dragging: false })

		expect(cursorRule()).toBeNull()
	})
})
