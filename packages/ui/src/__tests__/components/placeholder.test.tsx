import { describe, expect, it } from 'vitest'
import { Placeholder } from '../../components/placeholder'
import { bySlot, renderUI } from '../helpers'

describe('Placeholder', () => {
	it('is hidden from assistive technology', () => {
		const { container } = renderUI(<Placeholder />)

		const el = bySlot(container, 'placeholder')

		expect(el).toHaveAttribute('aria-hidden', 'true')
	})

	it('pulses by default', () => {
		const { container } = renderUI(<Placeholder />)

		expect(bySlot(container, 'placeholder')?.className).toContain('animate-pulse')
	})

	it('stays still when pulse is false', () => {
		const { container } = renderUI(<Placeholder pulse={false} />)

		expect(bySlot(container, 'placeholder')?.className).not.toContain('animate-pulse')
	})

	it('writes no fill mark by default', () => {
		const { container } = renderUI(<Placeholder />)

		expect(bySlot(container, 'placeholder')).not.toHaveAttribute('data-skeleton')
	})

	it('writes its variant as the fill mark', () => {
		const { container } = renderUI(<Placeholder variant="aurora" />)

		expect(bySlot(container, 'placeholder')).toHaveAttribute('data-skeleton', 'aurora')
	})

	it('moves a rainbow fill in place of the pulse, and stays still when pulse is false', () => {
		const { container } = renderUI(
			<>
				<Placeholder variant="aurora" />
				<Placeholder variant="aurora" pulse={false} />
			</>,
		)

		const [moving, still] = container.querySelectorAll('[data-slot="placeholder"]')

		expect(moving?.className).toContain('skeleton-aurora:motion-safe:animate-skeleton-aurora')

		expect(still?.className).not.toContain('animate-skeleton-aurora')
	})
})
