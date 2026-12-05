import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { Switch, SwitchChoice } from '../../components/switch'
import { fireEvent, frames, getSlot, renderUI } from '../helpers'
import { press } from './helpers/drag'

/**
 * A drag of the thumb of a Switch and of a SwitchChoice with a mouse. The thumb follows the
 * pointer across the track, and the release sets the stop nearest to the thumb. A press that
 * moves less than the slop, or more along the block axis than across, is a click, as before. The finger half is in
 * `browser/coarse/switch-drag.test.tsx`.
 *
 * Rides the real browser because the claim needs a layout, a pointer capture, and the click
 * that a real release gives.
 */
describe('Switch thumb drag (real browser)', () => {
	/** The mouse of the page: its id is 1, and it is always live, so it can take a capture. */
	const MOUSE: PointerEventInit = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }

	/** The center of the box of `el` on the inline axis, and its middle on the block axis. */
	function center(el: Element) {
		const box = el.getBoundingClientRect()

		return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
	}

	/** The stops of a track, from the inline start. */
	function stops(container: HTMLElement, slot: string) {
		return [...getSlot(container, slot).children]
	}

	/** The index of the stop that holds the thumb. */
	function thumbStop(container: HTMLElement, stopsSlot: string, thumbSlot: string) {
		return stops(container, stopsSlot).findIndex((stop) =>
			stop.contains(getSlot(container, thumbSlot)),
		)
	}

	/** The element that a pointer at `point` presses: the grip over the thumb, or the input. */
	function hit(point: { x: number; y: number }): Element {
		const el = document.elementFromPoint(point.x, point.y)

		if (el === null) throw new Error(`nothing at ${point.x}, ${point.y}`)

		return el
	}

	/**
	 * Presses at `from`, moves through `path` on the inline axis, and releases at the end. The
	 * pointer is the mouse, unless `init` gives another type.
	 */
	async function dragAcross(from: { x: number; y: number }, path: number[], init = MOUSE) {
		const target = hit(from)

		fireEvent.pointerDown(target, { ...init, clientX: from.x, clientY: from.y })

		for (const x of path) {
			fireEvent.pointerMove(target, { ...init, clientX: x, clientY: from.y })

			await frames()
		}

		fireEvent.pointerUp(target, { ...init, clientX: path.at(-1) ?? from.x, clientY: from.y })

		await frames()
	}

	it('turns a switch on when the thumb is dragged to the end, and the thumb follows the pointer', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" onChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		const from = center(off)

		const to = center(on)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: to.x, clientY: from.y })

		await frames()

		const thumb = getSlot(container, 'switch-thumb')

		// The thumb is under the pointer, at the end stop, before the release.
		expect(center(thumb).x).toBeCloseTo(to.x, 0)

		expect(input.checked).toBe(false)

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: to.x, clientY: from.y })

		await frames()

		expect(input.checked).toBe(true)

		expect(input).toBeChecked()

		expect(onChange).toHaveBeenCalledOnce()

		expect(thumbStop(container, 'switch-stops', 'switch-thumb')).toBe(1)
	})

	it('keeps the state when the thumb is dropped nearer to its own end', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" onChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off] = stops(container, 'switch-stops')

		if (!off) throw new Error('the switch has no stops')

		const from = center(off)

		// Past the distance of a tap, but short of the middle of the travel.
		const width = off.getBoundingClientRect().width

		await dragAcross(from, [from.x + width * 0.4, from.x - width])

		expect(input.checked).toBe(false)

		expect(onChange).not.toHaveBeenCalled()

		expect(thumbStop(container, 'switch-stops', 'switch-thumb')).toBe(0)

		expect(getSlot(container, 'switch-thumb').style.translate).toBe('')
	})

	it('drags toward the inline end of a right-to-left track', async () => {
		const { container } = renderUI(
			<div dir="rtl">
				<Switch aria-label="Notify" />
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		// The end stop is at the left.
		expect(center(on).x).toBeLessThan(center(off).x)

		await dragAcross(center(off), [center(on).x])

		expect(input.checked).toBe(true)
	})

	it('sets no state on a drag of a read-only or a disabled switch', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<>
				<Switch aria-label="Read-only" readOnly onChange={onChange} />
				<Switch aria-label="Disabled" disabled onChange={onChange} />
			</>,
		)

		for (const control of container.querySelectorAll('[data-slot="control"]')) {
			const input = getSlot<HTMLInputElement>(control as HTMLElement, 'switch')

			const [off, on] = stops(control as HTMLElement, 'switch-stops')

			if (!off || !on) throw new Error('the switch has no stops')

			await dragAcross(center(off), [center(on).x])

			expect(input.checked).toBe(false)
		}

		expect(onChange).not.toHaveBeenCalled()
	})

	it('swallows the click of a real release after a drag, and a key press after it still toggles', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<div className="flex items-center">
				<Switch aria-label="Notify" onChange={onChange} />
				<span data-testid="past-end" className="size-10" />
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		// The press lands on the off stop, and the release past the end of the track. The click of
		// the release must not toggle the switch back.
		await press('[data-slot="control"]', { x: 0.3, y: 0.5 })

		await commands.releasePointer('[data-testid="past-end"]')

		await frames()

		expect(input.checked).toBe(true)

		expect(onChange).toHaveBeenCalledOnce()

		input.focus()

		await userEvent.keyboard(' ')

		expect(input.checked).toBe(false)

		expect(onChange).toHaveBeenCalledTimes(2)
	})

	it('leaves the click of a press that moves only along the block axis to toggle', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const from = center(input)

		fireEvent.pointerDown(input, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(input, { ...MOUSE, clientX: from.x, clientY: from.y + 11 })

		fireEvent.pointerUp(input, { ...MOUSE, clientX: from.x, clientY: from.y + 11 })

		fireEvent.click(input, { detail: 1 })

		expect(input.checked).toBe(true)
	})

	it('leaves the click of a press that moves more along the block axis than across to toggle', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off] = stops(container, 'switch-stops')

		if (!off) throw new Error('the switch has no stops')

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: from.x - 15, clientY: from.y + 30 })

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: from.x - 15, clientY: from.y + 30 })

		fireEvent.click(grip, { detail: 1 })

		expect(input.checked).toBe(true)
	})

	it('swallows the click that a phone can give after a finger drag', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		const finger: PointerEventInit = { ...MOUSE, pointerType: 'touch' }

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...finger, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...finger, clientX: center(on).x, clientY: from.y })

		fireEvent.pointerUp(grip, { ...finger, clientX: center(on).x, clientY: from.y })

		expect(input.checked).toBe(true)

		// The click goes to the element that the finger pressed, as on a phone.
		fireEvent.click(grip, { detail: 1 })

		expect(input.checked).toBe(true)
	})

	it('swallows no click from another element after a finger drag', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		// The id of the mouse, which can take a capture, with the type of a finger.
		const finger: PointerEventInit = { ...MOUSE, pointerType: 'touch' }

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...finger, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...finger, clientX: center(on).x, clientY: from.y })

		fireEvent.pointerUp(grip, { ...finger, clientX: center(on).x, clientY: from.y })

		expect(input.checked).toBe(true)

		// A click that is not the click of the press, such as the click that a label sends.
		fireEvent.click(input, { detail: 1 })

		expect(input.checked).toBe(false)
	})

	it('keeps the thumb under the pointer when the value changes during a drag', async () => {
		const { container, rerender } = renderUI(
			<Switch aria-label="Notify" checked={false} onChange={() => {}} />,
		)

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		const from = center(off)

		const to = from.x + off.getBoundingClientRect().width * 0.7

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: to, clientY: from.y })

		rerender(<Switch aria-label="Notify" checked onChange={() => {}} />)

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: to, clientY: from.y })

		// The thumb is in the end stop now, and the translate puts it back under the pointer.
		const thumb = getSlot(container, 'switch-thumb')

		expect(on).toContainElement(thumb)

		expect(Number.parseFloat(thumb.style.translate)).toBeCloseTo(to - center(on).x, 0)

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: to, clientY: from.y })
	})

	it('drags from a press anywhere on the switch, off the thumb too', async () => {
		const onChange = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" onChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [, on] = stops(container, 'switch-stops')

		if (!on) throw new Error('the switch has no stops')

		expect(getComputedStyle(getSlot(container, 'control')).touchAction).toBe('pan-y pinch-zoom')

		// The press lands on the empty end stop, and the thumb follows the move from there.
		await dragAcross(center(on), [center(on).x + on.getBoundingClientRect().width])

		expect(input.checked).toBe(true)

		expect(onChange).toHaveBeenCalledOnce()
	})

	it('drags a finger only from the thumb in a box that scrolls sideways, and a mouse from each part', async () => {
		const { container } = renderUI(
			<div className="w-16 overflow-x-auto">
				<div className="flex w-96 p-1">
					<Switch aria-label="Notify" />
				</div>
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		expect(getComputedStyle(getSlot(container, 'control')).touchAction).toBe('auto')

		// The id of the mouse, which can take a capture, with the type of a finger.
		const finger: PointerEventInit = { ...MOUSE, pointerType: 'touch' }

		const width = on.getBoundingClientRect().width

		await dragAcross(center(on), [center(on).x + width], finger)

		expect(input.checked).toBe(false)

		await dragAcross(center(off), [center(off).x + width], finger)

		expect(input.checked).toBe(true)

		// A mouse does not scroll the box by a drag, so it drags from the empty stop too.
		await dragAcross(center(off), [center(off).x - width])

		expect(input.checked).toBe(false)
	})

	it('focuses the input on a mouse press, as the press of the platform does', async () => {
		const { container } = renderUI(
			<>
				<button type="button">Before</button>
				<Switch aria-label="Notify" />
			</>,
		)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const before = container.querySelector('button')

		before?.focus()

		await press('[data-slot="control"]', { x: 0.3, y: 0.5 })

		expect(input).toHaveFocus()

		await commands.releasePointer()
	})

	it('moves the thumb with the first few pixels of a mouse drag', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const [off] = stops(container, 'switch-stops')

		if (!off) throw new Error('the switch has no stops')

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: from.x + 5, clientY: from.y })

		expect(Number.parseFloat(getSlot(container, 'switch-thumb').style.translate)).toBe(5)

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: from.x + 5, clientY: from.y })
	})

	it('leaves a mouse click that wobbles less than a tap to toggle, and puts the thumb back', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off] = stops(container, 'switch-stops')

		if (!off) throw new Error('the switch has no stops')

		const from = center(off)

		const target = hit({ x: from.x + off.getBoundingClientRect().width, y: from.y })

		const thumb = getSlot(container, 'switch-thumb')

		fireEvent.pointerDown(target, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(target, { ...MOUSE, clientX: from.x + 6, clientY: from.y })

		fireEvent.pointerUp(target, { ...MOUSE, clientX: from.x + 6, clientY: from.y })

		expect(thumb.style.translate).toBe('')

		fireEvent.click(target, { detail: 1 })

		expect(input.checked).toBe(true)
	})

	it('cancels the default of the mousedown of a mouse press, and not of a finger tap', () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const [off] = stops(container, 'switch-stops')

		if (!off) throw new Error('the switch has no stops')

		const from = center(off)

		const grip = hit(from)

		const finger: PointerEventInit = { ...MOUSE, pointerType: 'touch' }

		// A tap gives its `mousedown` after the release.
		fireEvent.pointerDown(grip, { ...finger, clientX: from.x, clientY: from.y })

		fireEvent.pointerUp(grip, { ...finger, clientX: from.x, clientY: from.y })

		expect(fireEvent.mouseDown(grip, { clientX: from.x, clientY: from.y })).toBe(true)

		// `fireEvent` gives `false` for an event that a handler canceled.
		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		expect(fireEvent.mouseDown(grip, { clientX: from.x, clientY: from.y })).toBe(false)

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: from.x, clientY: from.y })
	})

	it('gives the mousedown of a real press to each ancestor, such as a grid cell', async () => {
		const onMouseDown = vi.fn()

		const { container } = renderUI(<Switch aria-label="Notify" />)

		container.addEventListener('mousedown', onMouseDown)

		await press('[data-slot="control"]', { x: 0.3, y: 0.5 })

		expect(onMouseDown).toHaveBeenCalledOnce()

		expect(getSlot(container, 'switch')).toHaveFocus()

		await commands.releasePointer()
	})

	it('keeps the press of a mouse that first moves along the block axis', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...MOUSE, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: from.x + 2, clientY: from.y + 4 })

		fireEvent.pointerMove(grip, { ...MOUSE, clientX: center(on).x, clientY: from.y + 4 })

		fireEvent.pointerUp(grip, { ...MOUSE, clientX: center(on).x, clientY: from.y + 4 })

		expect(input.checked).toBe(true)
	})

	it('keeps the press of a pen that first moves along the block axis', async () => {
		// A pen does not pan the page in each browser, so its press waits on. A
		// browser that pans the page cancels the pointer.
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		const pen: PointerEventInit = { ...MOUSE, pointerType: 'pen' }

		const from = center(off)

		const grip = hit(from)

		fireEvent.pointerDown(grip, { ...pen, clientX: from.x, clientY: from.y })

		fireEvent.pointerMove(grip, { ...pen, clientX: from.x + 2, clientY: from.y + 12 })

		fireEvent.pointerMove(grip, { ...pen, clientX: center(on).x + 20, clientY: from.y + 12 })

		fireEvent.pointerUp(grip, { ...pen, clientX: center(on).x + 20, clientY: from.y + 12 })

		expect(input.checked).toBe(true)
	})

	it('drags a press of no pointer type as a mouse, from each part of a switch in a box that scrolls sideways', async () => {
		const { container } = renderUI(
			<div className="w-16 overflow-x-auto">
				<div className="flex w-96 p-1">
					<Switch aria-label="Notify" />
				</div>
			</div>,
		)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = stops(container, 'switch-stops')

		if (!off || !on) throw new Error('the switch has no stops')

		// Off the thumb, which a finger does not drag in such a box.
		await dragAcross(
			center(on),
			[center(on).x - 2, center(on).x - on.getBoundingClientRect().width],
			{
				...MOUSE,
				pointerType: '',
			},
		)

		expect(input.checked).toBe(false)

		await dragAcross(center(off), [center(off).x + 4, center(on).x + 4], {
			...MOUSE,
			pointerType: '',
		})

		expect(input.checked).toBe(true)
	})

	it('starts no native drag of a selection that holds the switch', async () => {
		const onDragStart = vi.fn()

		const { container } = renderUI(
			<div className="flex items-center gap-2">
				<span>Alerts</span>
				<Switch aria-label="Notify" />
				<span data-testid="past-end" className="size-10" />
			</div>,
		)

		document.addEventListener('dragstart', onDragStart)

		onTestFinished(() => document.removeEventListener('dragstart', onDragStart))

		document.getSelection()?.selectAllChildren(container)

		await press('[data-slot="control"]', { x: 0.3, y: 0.5 })

		await commands.releasePointer('[data-testid="past-end"]')

		await frames()

		expect(onDragStart).not.toHaveBeenCalled()

		expect(getSlot<HTMLInputElement>(container, 'switch').checked).toBe(true)
	})

	it('still toggles on a click', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		await userEvent.click(input)

		expect(input.checked).toBe(true)

		expect(thumbStop(container, 'switch-stops', 'switch-thumb')).toBe(1)
	})

	describe('SwitchChoice', () => {
		const MODES = [
			{ value: 'ltl', label: 'LTL' },
			{ value: 'tl', label: 'TL' },
		] as const

		function renderChoice(defaultValue?: 'ltl' | 'tl') {
			const onValueChange = vi.fn()

			const { container } = renderUI(
				<SwitchChoice
					aria-label="Freight"
					options={MODES}
					defaultValue={defaultValue}
					onValueChange={onValueChange}
				/>,
			)

			const [start, middle, end] = stops(container, 'switch-choice-stops')

			if (!start || !middle || !end) throw new Error('the switch has no stops')

			return { container, start, middle, end, onValueChange }
		}

		it('drags from off to either option', async () => {
			const first = renderChoice()

			await dragAcross(center(first.middle), [center(first.end).x])

			expect(first.onValueChange).toHaveBeenLastCalledWith('tl')

			expect(thumbStop(first.container, 'switch-choice-stops', 'switch-choice-thumb')).toBe(2)

			const second = renderChoice()

			await dragAcross(center(second.middle), [center(second.start).x])

			expect(second.onValueChange).toHaveBeenLastCalledWith('ltl')
		})

		it('drags from one option across the track to the other, or back to off', async () => {
			const { container, start, middle, end, onValueChange } = renderChoice('ltl')

			await dragAcross(center(start), [center(middle).x, center(end).x])

			expect(onValueChange).toHaveBeenLastCalledWith('tl')

			await dragAcross(center(end), [center(middle).x])

			expect(onValueChange).toHaveBeenLastCalledWith(null)

			expect(thumbStop(container, 'switch-choice-stops', 'switch-choice-thumb')).toBe(1)
		})

		it('keeps the position on a drop at its own stop', async () => {
			const { start, middle, onValueChange } = renderChoice('ltl')

			const width = middle.getBoundingClientRect().width

			await dragAcross(center(start), [center(start).x + width * 0.4])

			expect(onValueChange).not.toHaveBeenCalled()
		})
	})
})
