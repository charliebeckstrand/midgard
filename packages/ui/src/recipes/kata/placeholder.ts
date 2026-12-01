import { defineKata } from '../../core/recipe'
import { kasane, omote, ugoki } from '../kiso'

const { rounded } = kasane
const { bg } = omote
const { css } = ugoki

/**
 * The fills of a placeholder: `solid`, the gray fill, and `halo`, the rainbow
 * fill. `ui/tailwind.css` holds the rainbow fill.
 */
export type PlaceholderVariant = 'solid' | 'halo'

export const k = defineKata({
	// The default height ranks below each density step and each plain class,
	// so a skeleton replaces it with either. The rainbow fill comes from the
	// `data-skeleton` attribute of the placeholder or of its nearest marked
	// ancestor, so a static skeleton takes it with no prop of its own.
	base: [bg.skeleton.base, 'block density-any:h-4', rounded.lg, 'skeleton-halo:skeleton-halo'],
	// An axis apart from the fill and the shape, so a placeholder can stay still.
	// The rainbow fill turns its ring in place of the pulse.
	pulse: {
		true: [css.pulse, 'skeleton-halo:motion-safe:animate-skeleton-halo'],
		false: '',
	},
})
