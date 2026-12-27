// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { VinylDisc } from '../../components/vinyl-disc'
import { vinylPaint } from '../../utilities/vinyl-look'

/** The background of the disc, and the colors of its drops. */
function draw(note?: string) {
	const { container } = render(<VinylDisc note={note} className="size-10" />)

	const body = container.querySelector<HTMLElement>('[style]')

	const drops = [...container.querySelectorAll('circle[fill]')].map((drop) =>
		drop.getAttribute('fill'),
	)

	return { body, drops: new Set(drops), disc: container.firstElementChild }
}

/** A background as jsdom writes it. */
function background(value: string) {
	const element = document.createElement('span')

	element.style.background = value

	return element.style.background
}

it('has no text, because the note is beside it', () => {
	expect(draw('red vinyl').disc).toHaveAttribute('aria-hidden', 'true')
})

it('gives each color a part of the disc', () => {
	const { body, drops } = draw('red/blue')

	expect(body?.style.background).toBe(
		background(`conic-gradient(${vinylPaint('red')} 0% 50%, ${vinylPaint('blue')} 50% 100%)`),
	)

	expect(drops.size).toBe(0)
})

it('lets the page show through a sheer color', () => {
	expect(draw('transparent red').body).toHaveClass('opacity-60')

	expect(draw('red').body).not.toHaveClass('opacity-60')
})

it('swirls one color with a light tint of it', () => {
	const red = vinylPaint('red')

	const tint = `color-mix(in oklab, ${red}, white)`

	expect(draw('red marble').body?.style.background).toBe(
		background(`conic-gradient(from 20deg, ${[red, tint, red, tint, red].join(', ')})`),
	)
})

it('splatters each color', () => {
	expect(draw('clear, red/blue splatter').drops).toEqual(
		new Set([vinylPaint('red'), vinylPaint('blue')]),
	)
})

it('claims no color when the note names none', () => {
	expect(draw('united pressing').body).toBeNull()

	expect(draw().body).toBeNull()
})
