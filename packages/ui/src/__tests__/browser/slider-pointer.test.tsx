import { describe, expect, it, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { Slider } from '../../components/slider'
import { frames, getSlot, renderUI } from '../helpers'
import { press } from './helpers/drag'

/**
 * A mouse on a Slider. The host takes the pointer, and the native input under it takes none, so
 * the press goes through the shared press of the sliders. The thumb stays inside the track, as a
 * native thumb does, so the host maps the pointer onto the run of the center of the thumb. A press
 * then puts the center of the thumb under the pointer at each part of the track.
 *
 * The drag of a finger is in `coarse/slider-touch.test.tsx`.
 */
describe('Slider with a mouse (real browser)', () => {
	const HOST = '[data-slot="control"]'

	function renderSlider(props: Parameters<typeof Slider>[0] = {}) {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<div style={{ width: 400 }}>
				<Slider
					aria-label="Volume"
					max={1000}
					defaultValue={500}
					onValueChange={onValueChange}
					{...props}
				/>
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'slider')

		const thumb = getSlot(container, 'slider-thumb')

		const host = getSlot(container, 'control')

		return { onValueChange, input, thumb, host }
	}

	const centerX = (element: Element) => {
		const box = element.getBoundingClientRect()

		return box.left + box.width / 2
	}

	it.each([0.03, 0.25, 0.5, 0.75, 0.97])(
		'puts the center of the thumb under a press at %s of the track',
		async (at) => {
			const { thumb, host } = renderSlider()

			await press(HOST, { x: at, y: 0.5 })

			await commands.releasePointer()

			await frames()

			const box = host.getBoundingClientRect()

			const x = box.left + box.width * at

			// The point of a press at the end of the track is past the run of the thumb, so the thumb
			// stops at the end.
			const half = thumb.offsetWidth / 2

			const expected = Math.min(Math.max(x, box.left + half), box.right - half)

			expect(Math.abs(centerX(thumb) - expected)).toBeLessThan(1)
		},
	)

	it('fires input on each move, and one change at the release', async () => {
		const { input, host, onValueChange } = renderSlider({ defaultValue: 100 })

		const inputs = vi.fn()

		const changes = vi.fn()

		input.addEventListener('input', inputs)

		input.addEventListener('change', changes)

		await press(HOST, { x: 0.2, y: 0.5 })

		const box = host.getBoundingClientRect()

		await userEvent.hover(host, { position: { x: box.width * 0.5, y: box.height / 2 } })

		await userEvent.hover(host, { position: { x: box.width * 0.8, y: box.height / 2 } })

		expect(changes).not.toHaveBeenCalled()

		await commands.releasePointer()

		expect(inputs.mock.calls.length).toBeGreaterThanOrEqual(3)

		expect(changes).toHaveBeenCalledOnce()

		expect(Number(input.value)).toBeGreaterThan(700)

		expect(onValueChange).toHaveBeenLastCalledWith(Number(input.value))
	})

	it('focuses the input on a press, with no ring on the thumb', async () => {
		const { input, thumb } = renderSlider()

		await press(HOST, { x: 0.3, y: 0.5 })

		await commands.releasePointer()

		expect(input).toHaveFocus()

		expect(input.matches(':focus-visible')).toBe(false)

		expect(getComputedStyle(thumb).boxShadow).not.toMatch(/0px 0px 0px 4px/)
	})

	it('rings the thumb when a key moves the focus to the input, and steps on an arrow key', async () => {
		const { input, thumb } = renderSlider()

		await userEvent.keyboard('{Tab}')

		expect(input).toHaveFocus()

		expect(getComputedStyle(thumb).boxShadow).toMatch(/0px 0px 0px 4px/)

		await userEvent.keyboard('{ArrowRight}')

		expect(input.value).toBe('501')
	})

	it('focuses a read-only slider on a press, and keeps its value', async () => {
		const { input, onValueChange } = renderSlider({ readOnly: true })

		await press(HOST, { x: 0.9, y: 0.5 })

		await commands.releasePointer()

		expect(input).toHaveFocus()

		expect(input.value).toBe('500')

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('takes no press while disabled', async () => {
		const { input, onValueChange } = renderSlider({ disabled: true })

		await press(HOST, { x: 0.9, y: 0.5 })

		await commands.releasePointer()

		expect(input).not.toHaveFocus()

		expect(onValueChange).not.toHaveBeenCalled()
	})
})
