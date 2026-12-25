/**
 * Dan size: the size ramps: the stepped size, width, and height classes for each role.
 *
 * Layer: kiso · Concern: density ramps
 */

/**
 * The glyph scale: the size of an icon and of each glyph beside a label at
 * each step. It is the text size plus 4 px, 16 px to 24 px
 * (`core/density/geometry.ts`).
 */
const glyph = 'density-size-[4,4.5,5,5.5,6]'

/**
 * The glyph scale less 4 px, 12 px to 20 px: the check mark of a checkbox,
 * and the thumb of a switch, which is the line height less 8 px.
 */
const inset = 'density-size-[3,3.5,4,4.5,5]'

/**
 * The height of a button and of a control: the line height and twice the
 * block padding, 26 px to 50 px.
 */
const box = 'density-h-[6.5,8,9.5,11,12.5]'

/** A square with the side of {@link box}: the square of a pagination skeleton, and a lightbox thumbnail. */
const square = 'density-size-[6.5,8,9.5,11,12.5]'

/**
 * The width of a fixed panel that holds text, 256 px to 384 px: a color panel.
 * The width of a toast card (`size.toast.width`) takes the same steps. The width is 320 px at `md`.
 */
const panel = 'density-w-[64,72,80,88,96]'

export const size = {
	icon: {
		/** An icon and a loading spinner, at the glyph scale. */
		base: glyph,
		/** An icon in the icon slot of a host. */
		slot: '*:data-[slot=icon]:density-size-[4,4.5,5,5.5,6]',
		/** An icon in the icon slot of a host with small text, such as a segment item: the small text size plus 4 px. */
		small: '*:data-[slot=icon]:density-size-[3.5,4,4.5,5,5.5]',
		/** A loading spinner in a sidebar row, the same size as the icon of the row. */
		spinner: '*:data-[slot=loading-spinner]:density-size-[4,4.5,5,5.5,6]',
	},
	/** A loading dot. */
	dot: 'density-size-[1,1.5,2,2.5,3]',
	avatar: {
		/** An avatar. */
		base: 'density-size-[5,7,9,11,13]',
		/**
		 * An avatar in a sidebar item: a child of the row button, or the circle in a
		 * status wrapper that is such a child.
		 */
		sidebar:
			'[&:is([data-slot=sidebar-item]>:not([data-density=slot])>*,[data-slot=sidebar-item]>:not([data-density=slot])>[data-slot=avatar-with-status]>*)]:density-size-[5,5.5,6,6.5,7]',
	},
	swatch: {
		/** A square or circle swatch, and a status dot. */
		base: 'density-size-[1.5,2,2.5,3,3.5]',
		/** The width of a line swatch. */
		line: 'density-w-[2,2.5,3,3.5,4]',
		/**
		 * The height of a vertical line swatch. It is the width of a line swatch, so
		 * the two shapes have one length.
		 */
		column: 'density-h-[2,2.5,3,3.5,4]',
		/**
		 * The inline margin of a vertical 2 px line swatch. With it, the swatch takes
		 * the width of a horizontal line swatch, so a label after either one starts
		 * at the same edge.
		 */
		columnInset: 'density-mx-[0.75,1,1.25,1.5,1.75]',
	},
	check: {
		/** The check mark of a checkbox and a tree item: the glyph size less 4 px. */
		mark: inset,
		/**
		 * The box of a checkbox and a radio, the color picker swatch, the check of an
		 * option, and a rating star.
		 */
		box: glyph,
	},
	colorPanel: {
		/** The color preview of a color panel. */
		preview: 'density-size-[7,8,9,10,11]',
		/** The height of a color channel slider. */
		channel: 'density-h-[2.5,3,3.5,4,4.5]',
		/** The width of a color panel. */
		width: panel,
	},
	/** The diameter of a progress gauge and of its skeleton. */
	gauge: 'density-size-[8,12,16,20,24]',
	button: {
		/** The height of a button. */
		base: box,
		/** The width of a button skeleton. */
		width: 'density-w-[16,20,24,28,32]',
		/** The box of a bare icon button. */
		icon: 'density-size-[5.5,6.5,7.5,8.5,9.5]',
		/** The height of a bare icon button, as the floor of a row that can hold one. */
		row: 'density-min-h-[5.5,6.5,7.5,8.5,9.5]',
		/**
		 * The height of a bare icon button as `--grid-row-control`. A windowed grid
		 * with a detail expander adds the cell padding to it, to give the height of
		 * a row that holds the expander.
		 */
		window: 'density-set-[5.5,6.5,7.5,8.5,9.5]/[--grid-row-control]',
	},
	pagination: {
		/** The square of each button in a pagination skeleton: the height of a button. */
		square,
		/**
		 * The minimum width of a page button and of a gap: the height of a button.
		 * Thus a page button with one digit is a square.
		 */
		page: 'density-min-w-[6.5,8,9.5,11,12.5]',
	},
	/**
	 * A thumbnail in the row of a lightbox: the height of a button, so the row
	 * has the height of the pill that it replaces.
	 */
	lightbox: square,
	badge: {
		/** The height of a badge skeleton. */
		base: 'density-h-[6.5,7,7.5,8,8.5]',
		/** The width of a badge skeleton. */
		width: 'density-w-[10,12,14,16,18]',
	},
	control: {
		/**
		 * The height of a control skeleton, and of the header row and each day row
		 * of a calendar skeleton. The values are the button heights.
		 */
		base: box,
		/**
		 * The minimum height of a textarea and of its skeleton: the control height,
		 * so a textarea of one row has the height of an Input at each step.
		 */
		floor: 'density-min-h-[6.5,8,9.5,11,12.5]',
		/** The minimum width of a control skeleton that is a direct child of a group. */
		min: '[[data-slot=group]>&]:density-min-w-[8,16,24,32,40]',
	},
	dateRange: {
		/**
		 * The width of the typed start field of a range as `--date-range-start`: a
		 * full date, the padding, and the clear button.
		 */
		start: 'density-set-[28,31.5,36,40.5,45.5]/[--date-range-start]',
		/**
		 * The width of the typed end field as `--date-range-end`: the start field
		 * and the calendar button.
		 */
		end: 'density-set-[33.5,37,42.5,48,54]/[--date-range-end]',
	},
	line: {
		/** The bar of heading level 4 in a heading skeleton, as tall as the rung of that level. */
		subtitle: 'density-h-[3,4,5,6,7]',
		/** The bar of heading level 5 in a heading skeleton, as tall as the rung of that level. */
		small: 'density-h-[2,3,4,5,6]',
		/** The bar of heading level 6 in a heading skeleton, and the track of a progress bar. */
		tiny: 'density-h-[1,2,3,4,5]',
		title: {
			/** A small title line in a heading skeleton. */
			small: 'density-h-[4,5,6,7,8]',
			/** A title line in a heading skeleton. */
			base: 'density-h-[5,6,7,8,9]',
			/** A large title line in a heading skeleton. */
			large: 'density-h-[6,7,8,9,10]',
		},
	},
	stat: {
		value: {
			/** The width of a stat value skeleton. */
			width: 'density-w-[12,16,20,24,28]',
		},
	},
	/**
	 * The line height of the body text, 20 px to 28 px: the track of a switch and
	 * the row of a tree. A skeleton line of text takes its text ramp and `h-lh`
	 * in place of a height ramp (`kiso/README.md` §4).
	 */
	row: 'density-h-[5,5.5,6,6.5,7]',
	segment: {
		/** The height of a segment skeleton. */
		base: 'density-h-[7.5,9,10.5,12,13.5]',
		/** The width of a segment skeleton. */
		width: 'density-w-[32,40,48,56,64]',
	},
	tab: {
		/** The width of a tab skeleton. */
		width: 'density-w-[12,14,16,18,20]',
	},
	switch: {
		/** The thumb of a switch: the line height less 8 px. */
		thumb: inset,
		/** The width of a switch track and its skeleton. */
		width: 'density-w-[8,9,10,11,12]',
		/** The width of a three-way switch: three thumbs and two gaps. */
		choice: 'density-w-[11,12.5,14,15.5,17]',
	},
	slider: {
		/** The height of a slider track and of a slider skeleton track. */
		track: 'density-h-[0.5,1,1.5,2,2.5]',
		/** The thumb of a slider and a range slider. */
		thumb: 'density-size-[2,3,4,5,6]',
	},
	sidebar: {
		/**
		 * The width of the sidebar panel, a container width at each step. It holds
		 * text, so it follows the nearest density scope, as the text does.
		 */
		width: 'density-w-[2xs,2xs,xs,sm,sm]',
		/** The start inset of an element at the far edge of the floating sidebar: the width of the sidebar. */
		edge: 'density-inset-s-[72,72,80,96,96]',
	},
	sparkline: {
		/** The height of a sparkline. */
		base: 'density-h-[4,6,8,10,12]',
		/** The width of a sparkline. */
		width: 'density-w-[12,18,24,30,36]',
	},
	calendar: {
		/**
		 * The width of a calendar. The scale of a calendar is `sm` to `lg`, so an
		 * outer step takes the value of its inner neighbor.
		 */
		width: 'density-w-[56,56,68,80,80]',
		/**
		 * The width of a calendar on a coarse pointer: seven cells of 40, 44, or
		 * 48 px. Each day fills its cell.
		 */
		touch: 'pointer-coarse:density-w-[70,70,77,84,84]',
		/**
		 * The height of the header row of a calendar skeleton: the height of a
		 * button at each step of the calendar.
		 */
		row: 'density-h-[8,8,9.5,11,11]',
		/**
		 * The height of a day row of a calendar, in `--ui-calendar-day`: the height
		 * of a button at each step. The day grid and the rows of the skeleton read
		 * it.
		 */
		day: 'density-set-[8,8,9.5,11,11]/[--ui-calendar-day]',
		/** The height of a day row of a calendar on a coarse pointer, in `--ui-calendar-day`: the side of a cell. */
		cell: 'pointer-coarse:density-set-[10,10,11,12,12]/[--ui-calendar-day]',
	},
	toast: {
		/**
		 * The width of a toast card in a corner stack, in `--ui-toast-width`. The
		 * card holds text, so it steps with the text, as `panel` does. A stack on a
		 * full edge does not read it, and its card fills the viewport.
		 */
		width: 'density-set-[64,72,80,88,96]/[--ui-toast-width]',
	},
	textarea: {
		/**
		 * The floor of a textarea, in `--ui-textarea-floor`: the control height
		 * (`control.floor`). The minimum height of a field that takes the height of
		 * its content reads it.
		 */
		floor: 'density-set-[6.5,8,9.5,11,12.5]/[--ui-textarea-floor]',
	},
	/** The height of a chart skeleton with no ratio. */
	chart: 'density-h-[20,40,60,80,100]',
	tree: {
		/** The width of the chevron column of a tree: the icon size, as the `--nest-mark` input of `narabi.nest`. */
		mark: 'density-set-[4,4.5,5,5.5,6]/[--nest-mark]',
	},
	separator: {
		/** The separator glyph of a breadcrumb skeleton: the size of small text. */
		base: 'density-size-[2.5,3,3.5,4,4.5]',
		/** The separator glyph of a breadcrumb: the size of small text. The separator can be any `svg`. */
		svg: '[&>svg]:density-size-[2.5,3,3.5,4,4.5]',
		/**
		 * The room of a separator in a collapsing breadcrumb: the size of `svg` as
		 * `--ui-breadcrumb-separator`. The fit of the trail reads it.
		 */
		room: 'in-data-collapse:density-set-[2.5,3,3.5,4,4.5]/[--ui-breadcrumb-separator]',
	},
	resize: {
		/** The width of a grid column resize handle: twice the inline cell padding (`space.cell.x`). */
		handle: 'density-w-[2,3,4,5,6]',
	},
	menu: {
		/** The maximum height of a capped menu. */
		max: 'density-max-h-[44,48,52,56,60]',
	},
} as const
