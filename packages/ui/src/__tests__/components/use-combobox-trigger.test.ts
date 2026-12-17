import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useComboboxTrigger } from '../../components/combobox/use-combobox-trigger'
import type { KeyboardSettled } from '../../hooks/use-keyboard-settled'
import { makePointerEvent } from '../helpers'

/** A keyboard wait that runs each callback at once, as a mouse press does. */
const settledNow: KeyboardSettled = {
	schedule: (callback) => callback(),
	cancel: () => {},
	pending: () => false,
}

function setup(open: boolean, keyboardSettled: KeyboardSettled = settledNow, locked = false) {
	const close = vi.fn()

	const setOpen = vi.fn()

	const input = document.createElement('input')

	const focus = vi.spyOn(input, 'focus')

	const select = vi.spyOn(input, 'select')

	const { result } = renderHook(() =>
		useComboboxTrigger({
			open,
			close,
			setOpen,
			inputRef: { current: input },
			keyboardSettled,
			isLocked: () => locked,
		}),
	)

	return {
		handler: result.current.onMouseDown,
		frameHandler: result.current.onFrameMouseDown,
		close,
		setOpen,
		focus,
		select,
	}
}

describe('useComboboxTrigger', () => {
	it('closes the panel and prevents default when open', () => {
		const { handler, close, setOpen } = setup(true)

		const event = makePointerEvent<HTMLElement>()

		handler(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(close).toHaveBeenCalled()

		expect(setOpen).not.toHaveBeenCalled()
	})

	it('focuses and selects the input, then opens, when closed', () => {
		const { handler, close, setOpen, focus, select } = setup(false)

		const event = makePointerEvent<HTMLElement>()

		handler(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(focus).toHaveBeenCalled()

		expect(select).toHaveBeenCalled()

		expect(setOpen).toHaveBeenCalledWith(true)

		expect(close).not.toHaveBeenCalled()
	})

	it('opens only when the keyboard stops its motion', () => {
		let settle: (() => void) | undefined

		const { handler, setOpen, focus } = setup(false, {
			...settledNow,
			schedule: (callback) => {
				settle = callback
			},
		})

		handler(makePointerEvent<HTMLElement>())

		// The press focuses the input at once, which brings up the keyboard.
		expect(focus).toHaveBeenCalled()

		expect(setOpen).not.toHaveBeenCalled()

		settle?.()

		expect(setOpen).toHaveBeenCalledWith(true)
	})

	it('cancels an open that waits for the keyboard', () => {
		const cancel = vi.fn()

		const schedule = vi.fn()

		const { handler, setOpen, close, focus } = setup(false, {
			schedule,
			cancel,
			pending: () => true,
		})

		const event = makePointerEvent<HTMLElement>()

		handler(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(cancel).toHaveBeenCalled()

		expect(schedule).not.toHaveBeenCalled()

		expect(focus).not.toHaveBeenCalled()

		expect(setOpen).not.toHaveBeenCalled()

		expect(close).not.toHaveBeenCalled()
	})

	it('does nothing on a locked combobox, and keeps the default of the press', () => {
		const { handler, close, setOpen, focus } = setup(false, settledNow, true)

		const event = makePointerEvent<HTMLElement>()

		handler(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(focus).not.toHaveBeenCalled()

		expect(setOpen).not.toHaveBeenCalled()

		expect(close).not.toHaveBeenCalled()
	})

	it('opens from a press on the frame itself', () => {
		const { frameHandler, setOpen } = setup(false)

		const frame = document.createElement('span')

		const event = makePointerEvent<HTMLElement>({ target: frame, currentTarget: frame })

		frameHandler(event)

		expect(event.preventDefault).toHaveBeenCalled()

		expect(setOpen).toHaveBeenCalledWith(true)
	})

	it('ignores a press on a child of the frame', () => {
		const { frameHandler, close, setOpen } = setup(true)

		const frame = document.createElement('span')

		const input = frame.appendChild(document.createElement('input'))

		const event = makePointerEvent<HTMLElement>({ target: input, currentTarget: frame })

		frameHandler(event)

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(close).not.toHaveBeenCalled()

		expect(setOpen).not.toHaveBeenCalled()
	})
})
