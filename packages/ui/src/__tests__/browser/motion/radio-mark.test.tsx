import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Label } from '../../../components/fieldset'
import { Radio, RadioCard, RadioField, RadioGroup } from '../../../components/radio'
import { getSlot, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The inline transform of the disc in each frame, from the event that `during` sends until it rests. */
async function sampleDisc(container: HTMLElement, during: () => void): Promise<string[]> {
	// A reader presses a radio that has painted.
	await nextPaint()

	const samples: string[] = []

	await sampleMotionFrames(
		() => {
			samples.push(getSlot(container, 'radio-disc').style.transform)

			return samples
		},
		(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
		{ during: async () => during() },
	)

	return samples.filter((transform) => transform !== '')
}

/** The radios of `container`, in the order of the DOM. */
const radiosIn = (container: HTMLElement) => [
	...container.querySelectorAll<HTMLInputElement>('[data-slot="radio"]'),
]

/**
 * Real-Motion check of the disc of a Radio. The disc is a `Mark` in the checked radio, and a
 * click on a different radio of the group travels it there.
 */
describe('Radio disc Mark (real Motion)', () => {
	it('travels the disc to the radio that a click checks', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		const [, pro] = radiosIn(container)

		const travel = await sampleDisc(container, () => pro?.click())

		expect(travel.length).toBeGreaterThan(1)

		expect(pro?.parentElement).toContainElement(getSlot(container, 'radio-disc'))
	})

	it('travels the disc between cards', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<RadioCard name="plan" value="free" title="Free" defaultChecked />
				<RadioCard name="plan" value="pro" title="Pro" />
			</RadioGroup>,
		)

		const [, pro] = radiosIn(container)

		const travel = await sampleDisc(container, () => pro?.click())

		expect(travel.length).toBeGreaterThan(1)

		expect(pro?.parentElement).toContainElement(getSlot(container, 'radio-disc'))
	})

	it('paints the disc with no travel in a group with animate off', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan" animate={false}>
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		await nextPaint()

		const [, pro] = radiosIn(container)

		pro?.click()

		await nextPaint()

		await nextPaint()

		expect(getSlot(container, 'radio-disc').style.transform).toBe('')

		expect(pro?.parentElement).toContainElement(getSlot(container, 'radio-disc'))
	})

	it('covers the circle at rest, with a dot of the old size at each step', async () => {
		const { container } = renderUI(
			<>
				{(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((size) => (
					<Radio key={size} size={size} aria-label={size} defaultChecked name={size} />
				))}
			</>,
		)

		await nextPaint()

		const discs = [...container.querySelectorAll<HTMLElement>('[data-slot="radio-disc"]')]

		const sizes = discs.map((disc) => {
			const circle = disc.parentElement?.getBoundingClientRect()

			const box = disc.getBoundingClientRect()

			// The inset ring of the checked color is 6 px wide, inside a 1 px border.
			return {
				covers: box.width === circle?.width && box.height === circle?.height,
				dot: box.width - 2 - 2 * 6,
				ring: getComputedStyle(disc).boxShadow.includes('6px inset'),
				visible: getComputedStyle(disc).visibility === 'visible',
			}
		})

		expect(sizes).toEqual(
			[2, 4, 6, 8, 10].map((dot) => ({ covers: true, dot, ring: true, visible: true })),
		)
	})
})

describe('Radio disc outside a group (real Motion)', () => {
	it('paints the disc of a bare radio with no travel', async () => {
		const { container } = renderUI(
			<div>
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</div>,
		)

		await nextPaint()

		const [, pro] = radiosIn(container)

		const transforms: string[] = []

		pro?.click()

		for (let frame = 0; frame < 6; frame++) {
			await nextPaint()

			transforms.push(getSlot(container, 'radio-disc').style.transform)
		}

		expect(transforms.every((transform) => transform === '')).toBe(true)

		expect(pro?.parentElement).toContainElement(getSlot(container, 'radio-disc'))
	})
})

describe('Radio disc after a canceled click', () => {
	it('keeps the disc at the radio that the browser keeps', async () => {
		function Plans() {
			const [tries, setTries] = useState(0)

			return (
				<RadioGroup aria-label="Plan" data-tries={tries}>
					<Radio name="plan" value="free" aria-label="Free" defaultChecked />
					<Radio
						name="plan"
						value="pro"
						aria-label="Pro"
						onClick={(event) => {
							event.preventDefault()

							setTries((count) => count + 1)
						}}
					/>
				</RadioGroup>
			)
		}

		const { container } = renderUI(<Plans />)

		await nextPaint()

		const [free, pro] = radiosIn(container)

		await userEvent.click(pro as HTMLInputElement)

		expect(free).toBeChecked()

		// The read comes in the task after the click.
		await expect
			.poll(() => free?.parentElement?.contains(getSlot(container, 'radio-disc')))
			.toBe(true)
	})
})

describe('Radio disc after a write of a script', () => {
	it('shows the radio that a script checks as checked, and the cleared radio as clear', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		await nextPaint()

		const [free, pro] = radiosIn(container)

		const disc = getSlot(container, 'radio-disc')

		const look = (input: HTMLInputElement | undefined) => {
			const circle = input?.parentElement as HTMLElement

			return getComputedStyle(circle).boxShadow.includes('inset')
		}

		expect(look(pro)).toBe(false)

		if (pro) pro.checked = true

		await nextPaint()

		expect(free).toBeUnchecked()

		// The disc stays in the cleared radio, as no event tells it, but it hides.
		expect(getComputedStyle(disc).visibility).toBe('hidden')

		// The circle of the checked radio paints the look of the disc.
		expect(look(pro)).toBe(true)

		expect(getComputedStyle(pro?.parentElement as HTMLElement).backgroundColor).toBe(
			getComputedStyle(disc).backgroundColor,
		)
	})
})

describe('Radio disc over the radios that it crosses', () => {
	it('paints the disc over a middle field while it travels', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				{['free', 'pro', 'team'].map((value, index) => (
					<RadioField key={value}>
						<Radio name="plan" value={value} defaultChecked={index === 2} />
						<Label>{value}</Label>
					</RadioField>
				))}
			</RadioGroup>,
		)

		await nextPaint()

		const [free, pro] = radiosIn(container)

		const middle = pro?.parentElement as HTMLElement

		// The center of the middle circle, which the disc crosses on its way up to the first
		// radio. The first row comes before the middle row in the DOM.
		const point = (() => {
			const box = middle.getBoundingClientRect()

			return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
		})()

		let crossed = false

		let moved = false

		await sampleMotionFrames(
			() => {
				const disc = container.querySelector<HTMLElement>('[data-slot="radio-disc"]')

				if (disc?.style.transform) {
					moved = true

					const box = disc.getBoundingClientRect()

					if (box.top <= point.y && box.bottom >= point.y) {
						// The disc takes no press, so the hit test sees the element under it. Turn the
						// press on for one read to find what paints on top at the point.
						disc.style.pointerEvents = 'auto'

						const top = document.elementFromPoint(point.x, point.y)

						disc.style.pointerEvents = ''

						if (top === disc) crossed = true
					}
				}

				// The read ends at the first frame over the point, or when the travel rests.
				return crossed || (moved && disc?.style.transform === '')
			},
			(done) => done,
			{ during: async () => free?.click() },
		)

		expect(crossed).toBe(true)
	})

	it('keeps a raised row under the content around the group', async () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<RadioField>
					<Radio name="plan" value="free" defaultChecked />
					<Label>Free</Label>
				</RadioField>
			</RadioGroup>,
		)

		await nextPaint()

		const group = container.querySelector<HTMLElement>('[role="radiogroup"]') as HTMLElement

		// The group is a stacking context, so the `z-1` of a row inside it does not reach the box.
		expect(getComputedStyle(group).isolation).toBe('isolate')
	})
})
