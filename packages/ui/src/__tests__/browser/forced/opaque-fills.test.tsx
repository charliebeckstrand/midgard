import { describe, expect, it } from 'vitest'
import { cn } from '../../../core/cn'
import { k as dashboard } from '../../../recipes/kata/dashboard'
import { k as lightbox } from '../../../recipes/kata/lightbox'
import { omote } from '../../../recipes/kiso/omote'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The translucent surfaces that hold text or a control over other content. Forced colors keep the
 * alpha of an authored fill, so the content behind showed through each one. Each fill is thus
 * opaque under forced colors.
 */
describe('translucent surfaces under forced colors (real browser)', () => {
	const surfaces = [
		['popover', omote.popover],
		['floating grip of a Dashboard tile', dashboard({ floating: true }).handle],
		['pill of a Lightbox', lightbox().pill],
	] as const

	eachAuthorScheme(() => {
		it.each(surfaces)('paints an opaque Canvas on the %s', (_name, classes) => {
			const { container } = renderUI(<div data-slot="surface" className={cn(classes)} />)

			expect(getComputedStyle(getSlot(container, 'surface')).backgroundColor).toBe(
				systemColor('Canvas'),
			)
		})
	})
})
