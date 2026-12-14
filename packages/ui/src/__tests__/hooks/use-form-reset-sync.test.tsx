import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useFormResetSync } from '../../hooks/use-form-reset-sync'

/** The frames that the hook asks for, run by hand. A cancel takes a frame out. */
function stubFrames() {
	const frames = new Map<number, FrameRequestCallback>()

	let next = 0

	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
		frames.set(++next, callback)

		return next
	})

	vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((handle) => {
		frames.delete(handle)
	})

	return {
		run() {
			for (const [handle, callback] of frames) {
				frames.delete(handle)

				callback(0)
			}
		},
	}
}

/** A form with one input that takes the ref of the hook. `rerender` takes the next `enabled`. */
function renderForm(enabled: boolean, onReset: (input: HTMLInputElement) => void) {
	function Field({ enabled }: { enabled: boolean }) {
		return (
			<form>
				<input aria-label="Name" ref={useFormResetSync(enabled, onReset)} />
			</form>
		)
	}

	const rendered = render(<Field enabled={enabled} />)

	const input = rendered.getByRole('textbox')

	return {
		unmount: rendered.unmount,
		rerender: (next: boolean) => rendered.rerender(<Field enabled={next} />),
		input,
		form: input.closest('form') as HTMLFormElement,
	}
}

describe('useFormResetSync', () => {
	let frames: ReturnType<typeof stubFrames>

	beforeEach(() => {
		frames = stubFrames()
	})

	it('gives the input to onReset on the frame after a reset of its form', () => {
		const onReset = vi.fn()

		const { form, input } = renderForm(true, onReset)

		form.reset()

		expect(onReset).not.toHaveBeenCalled()

		frames.run()

		expect(onReset).toHaveBeenCalledExactlyOnceWith(input)
	})

	it('does not listen when it is turned off', () => {
		const onReset = vi.fn()

		const { form } = renderForm(false, onReset)

		form.reset()

		frames.run()

		expect(onReset).not.toHaveBeenCalled()
	})

	it('does not call onReset for a canceled reset', () => {
		const onReset = vi.fn()

		const { form } = renderForm(true, onReset)

		form.addEventListener('reset', (event) => event.preventDefault())

		form.reset()

		frames.run()

		expect(onReset).not.toHaveBeenCalled()
	})

	it('cancels the frame of a reset when the input unmounts before it', () => {
		const onReset = vi.fn()

		const { form, unmount } = renderForm(true, onReset)

		form.reset()

		unmount()

		frames.run()

		expect(onReset).not.toHaveBeenCalled()
	})

	it('removes its listener when the input unmounts', () => {
		const onReset = vi.fn()

		const { form, unmount } = renderForm(true, onReset)

		unmount()

		form.reset()

		frames.run()

		expect(onReset).not.toHaveBeenCalled()
	})

	it('removes its listener when it turns off', () => {
		const onReset = vi.fn()

		const { form, rerender } = renderForm(true, onReset)

		rerender(false)

		form.reset()

		frames.run()

		expect(onReset).not.toHaveBeenCalled()
	})
})
