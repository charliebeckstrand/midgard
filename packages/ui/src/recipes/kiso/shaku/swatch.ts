/**
 * Shaku swatch: the forms that give a swatch in a row the box of an icon. A
 * box or a dot is 10 px smaller than the icon of its step at each step, so an
 * inline margin of 5 px on each side gives it the width of that icon. The label
 * after a swatch thus starts where the label after an icon starts. A line
 * swatch is wider than a box, so it takes no form and keeps its own width.
 * `swatch.slot.md` also fixes the size at `md`, for CommandPalette, where the
 * chrome is fixed. Tailwind's JIT scans for whole class literals, so no form
 * can be interpolated from another. `row-swatch-edge.test.tsx` holds the
 * forms to the box of an icon.
 *
 * Layer: kiso · Concern: swatch dimension
 */

export const swatch = {
	/** The forms for the `data-slot="swatch"` children of a host. */
	slot: {
		/** The stepped form: the swatch takes the step of its nearest density scope. */
		base: '*:data-[slot=swatch]:not-data-[shape=line]:mx-1.25',
		/** The fixed form at the `md` step, for a host whose chrome is fixed. The host also takes `base`. */
		md: '*:data-[slot=swatch]:not-data-[shape=line]:size-2.5',
	},
} as const
