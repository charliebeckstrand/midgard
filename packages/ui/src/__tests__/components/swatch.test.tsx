import { describe, expect, it } from 'vitest'
import { Swatch } from '../../components/swatch'
import { bySlot, renderUI, screen } from '../helpers'

describe('Swatch', () => {
	it('passes through HTML attributes and applies the currentColor class', () => {
		const { container } = renderUI(<Swatch className="text-blue-600" id="test" />)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveAttribute('id', 'test')

		expect(el).toHaveClass('text-blue-600')
	})

	it('is decorative (no role or name) by default', () => {
		const { container } = renderUI(<Swatch shape="circle" className="text-red-600" />)

		const el = bySlot(container, 'swatch')

		// Color alone conveys meaning: a bare swatch exposes no role or name.
		expect(el).not.toHaveAttribute('role')

		expect(el).not.toHaveAttribute('aria-label')
	})

	it('exposes a text alternative as role="img" when given a label', () => {
		const { container } = renderUI(<Swatch className="text-green-600" label="Revenue" />)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveRole('img')

		expect(el).toHaveAccessibleName('Revenue')
	})

	it('reflects shape and variant on data attributes', () => {
		const { container } = renderUI(
			<Swatch shape="line" variant="outline" className="text-blue-600" />,
		)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveAttribute('data-shape', 'line')

		expect(el).toHaveAttribute('data-variant', 'outline')
	})

	it('fills the solid variant from currentColor', () => {
		const { container } = renderUI(<Swatch variant="solid" className="text-blue-600" />)

		expect(bySlot(container, 'swatch')).toHaveClass('bg-current')
	})

	it('strokes the dashed line variant as a currentColor dash run', () => {
		const { container } = renderUI(
			<Swatch shape="line" variant="dashed" className="text-blue-600" />,
		)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveAttribute('data-variant', 'dashed')

		// A repeating currentColor gradient paints the dashes, so the swatch mirrors
		// a dashed reference rule without an SVG.
		expect(el?.getAttribute('class')).toContain('repeating-linear-gradient')
	})

	it('runs a vertical line down, as wide as a horizontal line', () => {
		const { container } = renderUI(
			<Swatch shape="line" variant="dashed" orientation="vertical" className="text-blue-600" />,
		)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveAttribute('data-orientation', 'vertical')

		// The dashes run down the line, and the line is 2 px thick.
		expect(el?.getAttribute('class')).toContain('repeating-linear-gradient(to_bottom')

		expect(el).toHaveClass('w-0.5')

		// The inline margin gives it the width of a horizontal line, so the
		// labels after the two start at one edge.
		expect(el?.getAttribute('class')).toContain('density-mx-')
	})

	it('runs a line across by default, and stamps no direction on a box', () => {
		const line = renderUI(<Swatch shape="line" className="text-blue-600" />)

		expect(bySlot(line.container, 'swatch')).toHaveAttribute('data-orientation', 'horizontal')

		const box = renderUI(<Swatch orientation="vertical" className="text-blue-600" />)

		expect(bySlot(box.container, 'swatch')).not.toHaveAttribute('data-orientation')
	})

	it.each(['square', 'circle'] as const)(
		'frames the dashed %s variant with a dashed border',
		(shape) => {
			const { container } = renderUI(
				<Swatch shape={shape} variant="dashed" className="text-blue-600" />,
			)

			const el = bySlot(container, 'swatch')

			expect(el).toHaveAttribute('data-variant', 'dashed')

			// A box or dot has no length to dash, so it frames with a dashed border,
			// not the line's gradient fill.
			expect(el).toHaveClass('border-dashed')

			expect(el?.getAttribute('class')).not.toContain('repeating-linear-gradient')
		},
	)

	it('resolves a palette slot name to its currentColor class', () => {
		const { container } = renderUI(<Swatch color="blue" />)

		const el = bySlot(container, 'swatch')

		// A named slot inks through the CVD-validated kata/chart class, not inline.
		expect(el).toHaveClass('text-blue-600')

		expect(el?.getAttribute('style')).toBeFalsy()
	})

	it('inks a raw hex color inline on currentColor', () => {
		const { container } = renderUI(<Swatch color="#2563eb" />)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveStyle({ color: '#2563eb' })

		// A raw color has no class form, so no text-* utility is applied.
		expect(el?.getAttribute('class')).not.toMatch(/\btext-/)
	})

	it('inks a raw oklch color inline on currentColor', () => {
		const { container } = renderUI(<Swatch color="oklch(0.62 0.19 259)" />)

		const el = bySlot(container, 'swatch')

		expect(el).toHaveStyle({ color: 'oklch(0.62 0.19 259)' })
	})

	it.each(['rebeccapurple', 'rgb(225, 29, 72)', 'var(--brand)'])(
		'inks the CSS color %s inline on currentColor, with no class',
		(color) => {
			const { container } = renderUI(<Swatch color={color} />)

			const el = bySlot(container, 'swatch')

			expect(el?.style.color).toBe(color)

			expect(el).not.toHaveClass(color)
		},
	)

	it('lets a raw color win over the color of a style prop, and keeps the other keys', () => {
		const { container } = renderUI(
			<Swatch color="#2563eb" style={{ color: 'rgb(1, 2, 3)', opacity: 0.5 }} />,
		)

		expect(bySlot(container, 'swatch')).toHaveStyle({ color: '#2563eb', opacity: '0.5' })
	})

	it('keeps the img role of a label when a consumer passes another role', () => {
		renderUI(<Swatch label="Revenue" role="presentation" />)

		expect(screen.getByRole('img', { name: 'Revenue' })).toBeInTheDocument()
	})
})
