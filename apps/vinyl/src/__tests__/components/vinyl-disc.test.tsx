// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { VinylDiscProps } from '../../components/vinyl-disc'
import { VinylDisc } from '../../components/vinyl-disc'

/** The square of the record, and the disc in it. */
function draw(props: VinylDiscProps = {}) {
	const { container } = render(<VinylDisc {...props} />)

	const square = container.firstElementChild as HTMLElement

	return { square, disc: square.firstElementChild as HTMLElement }
}

it('has no text, because the text beside it names the record', () => {
	expect(draw().square).toHaveAttribute('aria-hidden', 'true')
})

it('has the light of the edge over the grooves, and the label over both', () => {
	const [grooves, rim, label] = draw().disc.children

	expect(grooves).toHaveClass('bg-disc-grooves')

	expect(rim).toHaveClass('bg-disc-rim')

	expect(label).toHaveClass('inset-[calc((100%-var(--disc-label))/2)]')
})

it('turns its label with the scroll of the tracks only in the sleeve', () => {
	const picture = (sleeved: boolean) =>
		draw({ label: '/kid-a.jpg', sleeved }).disc.querySelector('img')

	const turn = [
		'not-lightbox-beside:motion-safe:animate-label-turn',
		'not-lightbox-beside:motion-safe:[animation-timeline:auto,--tracklist]',
	]

	expect(picture(true)?.closest('.rounded-full')).toHaveClass(...turn)

	expect(picture(false)?.closest('.rounded-full')).not.toHaveClass(...turn)
})

it('is smaller for a smaller record, with a larger label', () => {
	const measure = (name: string, format?: VinylDiscProps['format']) =>
		Number.parseInt(draw({ format }).disc.style.getPropertyValue(name), 10)

	const sizes = (['12-inch', '10-inch', '7-inch'] as const).map((format) =>
		measure('--disc-size', format),
	)

	// The parts of 12 inches that 10 and 7 inches are.
	expect(sizes).toEqual([100, 83, 58])

	expect(measure('--disc-size')).toBe(100)

	expect(measure('--disc-label', '7-inch')).toBeGreaterThan(measure('--disc-label', '10-inch'))

	expect(measure('--disc-label', '10-inch')).toBeGreaterThan(measure('--disc-label', '12-inch'))
})

it('fills a sleeve of its own size, with the label of its size', () => {
	const { disc } = draw({ format: '7-inch', sleeved: true })

	expect(disc.style.getPropertyValue('--disc-size')).toBe('100%')

	expect(disc.style.getPropertyValue('--disc-label')).toBe(
		draw({ format: '7-inch' }).disc.style.getPropertyValue('--disc-label'),
	)
})

it('has the ring of a chosen record around the disc and not its square', () => {
	const { square, disc } = draw({ format: '7-inch', picked: true })

	expect(disc).toHaveClass('outline-2')

	expect(square).not.toHaveClass('outline-2')

	expect(draw().disc).not.toHaveClass('outline-2')
})
