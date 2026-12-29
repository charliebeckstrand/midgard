// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { VinylDiscProps } from '../../components/vinyl-disc'
import { VinylDisc } from '../../components/vinyl-disc'
import { vinylPaint } from '../../utilities/vinyl-look'

/** The disc, the background of its vinyl, and the colors of the shapes on it. */
function draw(props: VinylDiscProps) {
	const { container } = render(<VinylDisc {...props} />)

	const disc = container.firstElementChild as HTMLElement

	const shapes = [...disc.querySelectorAll('path')]

	return {
		disc,
		vinyl: disc.firstElementChild as HTMLElement,
		colors: shapes.map((shape) => shape.getAttribute('fill')),
		paths: shapes.map((shape) => shape.getAttribute('d')),
	}
}

/** The background of parts of one size, as jsdom writes it. */
function parts(...stops: string[]) {
	const element = document.createElement('span')

	element.style.background = `conic-gradient(${stops.join(', ')})`

	return element.style.background
}

it('has no text, because the text beside it names the record', () => {
	expect(draw({ note: 'red vinyl' }).disc).toHaveAttribute('aria-hidden', 'true')
})

it('gives each color a part of the disc', () => {
	const { vinyl, colors } = draw({ note: 'red/blue' })

	expect(vinyl.style.background).toBe(
		parts(`${vinylPaint('red')} 0% 50%`, `${vinylPaint('blue')} 50% 100%`),
	)

	expect(colors).toEqual([])
})

it.each([undefined, 'united pressing'])(
	'is black for the note %s, which names no color',
	(note) => {
		expect(draw({ note }).vinyl.style.background).toBe(parts(`${vinylPaint('black')} 0% 100%`))
	},
)

it('lets the page show through a sheer color', () => {
	expect(draw({ note: 'transparent red' }).vinyl).toHaveClass('opacity-60')

	expect(draw({ note: 'red' }).vinyl).not.toHaveClass('opacity-60')
})

it('swirls the other colors over the first one', () => {
	const { vinyl, colors, paths } = draw({ note: 'yellow, black/red swirl' })

	expect(vinyl.style.background).toBe(parts(`${vinylPaint('yellow')} 0% 100%`))

	expect(colors).toEqual([vinylPaint('black'), vinylPaint('red')])

	expect(new Set(paths).size).toBe(2)
})

it('swirls one color with a light tint of it', () => {
	expect(draw({ note: 'red marble' }).colors).toEqual([
		`color-mix(in oklab, ${vinylPaint('red')}, white)`,
	])
})

it('splatters each color in places of its own', () => {
	const { colors, paths } = draw({ note: 'clear, red/blue splatter' })

	expect(colors).toEqual([vinylPaint('red'), vinylPaint('blue')])

	expect(new Set(paths).size).toBe(2)
})

it('splatters on black when the note names no color for the disc', () => {
	const { vinyl, colors } = draw({ note: 'red splatter' })

	expect(vinyl.style.background).toBe(parts(`${vinylPaint('black')} 0% 100%`))

	expect(colors).toEqual([vinylPaint('red')])
})

it('has the grooves over the vinyl, and the label over the grooves', () => {
	const { disc, vinyl } = draw({ note: 'red' })

	const grooves = vinyl.nextElementSibling

	expect(grooves).toHaveClass('bg-disc-grooves')

	expect(grooves?.nextElementSibling).toHaveClass('inset-[calc((100%-var(--disc-label))/2)]')

	expect(disc.lastElementChild).toBe(grooves?.nextElementSibling)
})

it('has a larger label on a smaller record', () => {
	const label = (format?: VinylDiscProps['format']) =>
		Number.parseInt(draw({ format }).disc.style.getPropertyValue('--disc-label'), 10)

	expect(label('7-inch')).toBeGreaterThan(label('10-inch'))

	expect(label('10-inch')).toBeGreaterThan(label('12-inch'))

	expect(label()).toBe(label('12-inch'))
})
