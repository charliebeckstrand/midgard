import { describe, expect, it } from 'vitest'
import { Switch } from '../../../components/switch'
import { fireEvent, getSlot, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The mouse of the page: its id is 1, and it is always live, so it can take a capture. */
const MOUSE: PointerEventInit = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }

/** The inline transform of the thumb in each frame, from the event that `during` sends until it rests. */
async function sampleThumb(container: HTMLElement, during: () => void): Promise<string[]> {
	// A reader presses a switch that has painted.
	await nextPaint()

	const samples: string[] = []

	await sampleMotionFrames(
		() => {
			samples.push(getSlot(container, 'switch-thumb').style.transform)

			return samples
		},
		(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
		{ during: async () => during() },
	)

	return samples.filter((transform) => transform !== '')
}

/** The x of the first `translate` of a transform that a Mark writes. */
function translateX(transform: string | undefined): number {
	const match = /translate\((-?[\d.]+)px/.exec(transform ?? '')

	if (match === null) throw new Error(`no translate in "${transform}"`)

	return Number(match[1])
}

/**
 * Real-Motion checks of the thumb of a Switch, which is a `Mark` at the stop of its state. A
 * click travels the thumb to its other stop. A drag drops the thumb under the pointer, and the
 * new thumb travels from there to its stop, also when the state does not change. The drag
 * itself is in `browser/switch-drag.test.tsx`.
 */
describe('Switch thumb Mark (real Motion)', () => {
	function setup() {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [off, on] = [...getSlot(container, 'switch-stops').children]

		if (!off || !on) throw new Error('the switch has no stops')

		const box = off.getBoundingClientRect()

		const y = box.top + box.height / 2

		/**
		 * Drags from the center of the off stop through each share of a stop in `path`, and
		 * releases at the last. A drag starts only past the distance of a tap.
		 */
		const drop = (...path: number[]) => {
			const from = box.left + box.width / 2

			const at = (share: number) => from + box.width * share

			// The press lands on the thumb: the grip of the switch.
			const grip = document.elementFromPoint(from, y)

			if (grip === null) throw new Error('nothing under the thumb')

			fireEvent.pointerDown(grip, { ...MOUSE, clientX: from, clientY: y })

			for (const share of path)
				fireEvent.pointerMove(grip, { ...MOUSE, clientX: at(share), clientY: y })

			fireEvent.pointerUp(grip, { ...MOUSE, clientX: at(path.at(-1) ?? 0), clientY: y })
		}

		return { container, input, off, on, width: box.width, drop }
	}

	it('travels the thumb to the other stop on a click', async () => {
		const { container, input, on } = setup()

		const travel = await sampleThumb(container, () => input.click())

		expect(travel.length).toBeGreaterThan(1)

		expect(on).toContainElement(getSlot(container, 'switch-thumb'))
	})

	it('travels the thumb from where a drag dropped it to the stop that it is nearer to', async () => {
		const { container, input, on, width, drop } = setup()

		const travel = await sampleThumb(container, () => drop(1, 0.7))

		expect(input.checked).toBe(true)

		// The first frame paints the thumb under the pointer: short of its stop by the rest of the drag.
		expect(translateX(travel[0])).toBeCloseTo(-0.3 * width, 0)

		expect(on).toContainElement(getSlot(container, 'switch-thumb'))
	})

	it('travels the thumb back to its stop when a drag drops it nearer to that stop', async () => {
		const { container, input, off, width, drop } = setup()

		const travel = await sampleThumb(container, () => drop(1, 0.4))

		expect(input.checked).toBe(false)

		expect(translateX(travel[0])).toBeCloseTo(0.4 * width, 0)

		expect(off).toContainElement(getSlot(container, 'switch-thumb'))
	})
})
