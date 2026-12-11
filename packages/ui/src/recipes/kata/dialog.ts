import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, shaku, ugoki } from '../kiso'
import { panel } from '../kumi/panel'

const { space } = dan

/**
 * The unit of the {@link Dialog}: the panel (`base`) and its slots.
 */
export const k = defineKata(
	{
		extends: panel,
		base: [
			// The panel places itself in the box of the overlay, as a sheet and a
			// drawer do. It floats 1rem in from each edge, and from the bottom edge it
			// also clears the home indicator of a page with `viewport-fit=cover`. It
			// takes the width between its insets, up to the `width` step, and the
			// height of its content, up to the height between its insets. The margins
			// of the `align` put it in that height.
			'absolute',
			'inset-4',
			'bottom-[max(1rem,env(safe-area-inset-bottom))]',
			'mx-auto',
			'h-fit',
			'max-h-[calc(100%-1rem-max(1rem,env(safe-area-inset-bottom)))]',
			'rounded-2xl',
			space.panel.x,
			space.panel.top,
			space.panel.bottom,
		],
		/** The maximum width of the panel. */
		width: shaku.panel,
		/**
		 * The vertical margins of each `align` of the panel: they put the panel at
		 * the foot, in the middle, or at the top of the height between its insets.
		 * Each value writes the same properties, so a breakpoint replaces each one.
		 */
		responsive: {
			align: {
				bottom: 'mt-auto mb-0',
				center: 'mt-auto mb-auto',
				top: 'mt-0 mb-auto',
			},
		},
		defaults: { width: 'lg' },
	},
	{
		/** The fade of the panel. It moves no box, so reduced motion keeps it. */
		motion: ugoki.popover,
		/**
		 * The travel of a `fit` panel between two content heights, for
		 * {@link usePanelFit}. It is the tempo of the `fit` Drawer.
		 */
		fit: ugoki.spring.fit,
	},
)

/** Recipe variant props for the {@link Dialog} panel: its styling axes (`surface`, `width`), for consumers composing custom slots. */
export type DialogPanelVariants = Omit<VariantProps<typeof k>, 'surface' | 'width' | 'align'> & {
	/** The surface of the panel: `flat` is opaque, and `glass` is translucent and blurred. @defaultValue 'flat' */
	surface?: VariantProps<typeof k>['surface']
	/** The maximum width of the panel. @defaultValue 'lg' */
	width?: VariantProps<typeof k>['width']
}

/** The size scale of {@link Dialog}: the steps of the panel title, which the dialog writes as a density scope. */
export const scale = defineScale(dan.text.title)
