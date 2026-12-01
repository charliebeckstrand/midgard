import { defineKata } from '../../core/recipe'
import { kasane, omote, ugoki } from '../kiso'

const { rounded } = kasane
const { bg } = omote
const { css } = ugoki

/**
 * The fills of a placeholder: `solid`, the gray fill, and the two rainbow
 * fills, `aurora` and `halo`. `ui/tailwind.css` holds the rainbow fills.
 */
export type PlaceholderVariant = 'solid' | 'aurora' | 'halo'

export const k = defineKata({
	// The default height ranks below each density step and each plain class,
	// so a skeleton replaces it with either. A rainbow fill comes from the
	// `data-skeleton` attribute of the placeholder or of its nearest marked
	// ancestor, so a static skeleton takes it with no prop of its own.
	base: [
		bg.skeleton.base,
		'block density-any:h-4',
		rounded.lg,
		'skeleton-aurora:skeleton-aurora',
		'skeleton-halo:skeleton-halo',
	],
	// An axis apart from the fill and the shape, so a placeholder can stay still.
	// A rainbow fill moves its colors in place of the pulse.
	pulse: {
		true: [
			css.pulse,
			'skeleton-aurora:motion-safe:animate-skeleton-aurora',
			'skeleton-halo:motion-safe:animate-skeleton-halo',
		],
		false: '',
	},
})
