/**
 * Dan space: the padding and margin ramps: a stepped spacing class for each role.
 *
 * Layer: kiso · Concern: density ramps
 */

import type { Ma } from './gap'

/**
 * The named padding scale of Box, for each axis. Each stop takes the list of
 * the same stop of the gap scale (`gap.scale`), so a padding and a gap of one
 * stop have one length at each step. The `0` stop is no padding, as a stepped
 * rule, for the reason that the gap scale gives.
 */
const scale = {
	p: {
		0: 'density-p-[0,0,0,0,0]',
		xs: 'density-p-[0.5,0.75,1,1.25,1.5]',
		sm: 'density-p-[1,1.5,2,2.5,3]',
		md: 'density-p-[1.5,2.25,3,3.75,4.5]',
		lg: 'density-p-[2,3,4,5,6]',
		xl: 'density-p-[3,4.5,6,7.5,9]',
	},
	px: {
		0: 'density-px-[0,0,0,0,0]',
		xs: 'density-px-[0.5,0.75,1,1.25,1.5]',
		sm: 'density-px-[1,1.5,2,2.5,3]',
		md: 'density-px-[1.5,2.25,3,3.75,4.5]',
		lg: 'density-px-[2,3,4,5,6]',
		xl: 'density-px-[3,4.5,6,7.5,9]',
	},
	py: {
		0: 'density-py-[0,0,0,0,0]',
		xs: 'density-py-[0.5,0.75,1,1.25,1.5]',
		sm: 'density-py-[1,1.5,2,2.5,3]',
		md: 'density-py-[1.5,2.25,3,3.75,4.5]',
		lg: 'density-py-[2,3,4,5,6]',
		xl: 'density-py-[3,4.5,6,7.5,9]',
	},
} as const satisfies Record<'p' | 'px' | 'py', Record<Ma, string>>

/** The padding of a nav item and a sidebar item: the `sm` stop of the padding scale. */
const navItem = scale.p.sm

/** The block padding of a list row, a segment item, an option row, and a menu item. */
const rowY = 'density-py-[0.5,1,1.5,2,2.5]'

/**
 * The inline padding of a menu item and a segment item: the `md` stop of the
 * padding scale, half of the inset of a panel at each step.
 */
const itemX = scale.px.md

/** The bottom padding of a tab and of an accordion body: the `lg` stop of the padding scale. */
const bottom = 'density-pb-[2,3,4,5,6]'

/** The top padding at the `lg` stop of the padding scale: the top inset of the copy button of a code block. */
const top = 'density-pt-[2,3,4,5,6]'

export const space = {
	scale,

	box: {
		/** The padding of a box: a card, a list, or a date picker body. */
		base: scale.p.md,
		/** The bottom padding of a box header. */
		bottom: 'density-pb-[1.5,2.25,3,3.75,4.5]',
	},
	card: {
		header: {
			/** The bottom padding of a card header, when a sibling follows the header. */
			bottom: 'not-last:density-pb-[1.5,2.25,3,3.75,4.5]',
		},
		footer: {
			/**
			 * The top padding of a card footer, when a sibling comes before the footer.
			 * When that sibling is a card header, the header pads the edge.
			 */
			top: '[:not([data-slot=card-header])+&]:density-pt-[1.5,2.25,3,3.75,4.5]',
		},
	},
	cell: {
		/** The inline padding of a table cell. */
		x: scale.px.sm,
		/** The block padding of a table cell. */
		y: scale.py.sm,
		/**
		 * The block padding of a table cell at both edges, as
		 * `--grid-row-padding`. A windowed grid adds the line height to it, to
		 * give the height of a row of one line.
		 */
		window: 'density-set-[2,3,4,5,6]/[--grid-row-padding]',
		phone: {
			/**
			 * The start padding of a subtitle above rows with pictures: none in the
			 * phone layout, and the padding of a cell from `sm`.
			 */
			start: 'density-ps-[0,0,0,0,0] sm:density-ps-[1,1.5,2,2.5,3]',
			/**
			 * The end padding of the actions cell of a grid: none in a phone row, and
			 * the padding of a cell from `sm`.
			 */
			end: 'density-pe-[0,0,0,0,0] sm:density-pe-[1,1.5,2,2.5,3]',
		},
	},
	nav: {
		/** The padding of a nav item. */
		item: navItem,
	},
	/** The padding of an alert and of the scroll box of a code block. */
	alert: scale.p.lg,
	code: {
		/**
		 * The inset of the copy button of a code block: the top and the end padding
		 * of the block, which the scroll box beside it does not cover.
		 */
		copy: [top, 'density-pe-[2,3,4,5,6]'],
		/**
		 * The inset of the line numbers of a code block: the top, the bottom, and
		 * the left padding of the block. The code is always left to right, so the
		 * numbers are on its left in each direction. The scroll box beside them
		 * gives the gap to the code.
		 */
		numbers: [scale.py.lg, 'ltr:density-ps-[2,3,4,5,6] rtl:density-pe-[2,3,4,5,6]'],
	},
	/** The padding of a popover panel. */
	popover: scale.p.lg,
	/**
	 * The inset of a dialog, a drawer, and a sheet: the space between an edge and
	 * the slot next to it. It is the same on the four sides, so the panel has one
	 * even frame. It is larger than the slot gap of a panel (`gap.scale.lg`) at
	 * each step, so the slots read as one group in the frame. It takes the step of
	 * the nearest density scope, as the content of the panel does.
	 *
	 * The inset stops at the box of the content at the edge. A button at the edge
	 * of a footer must show its box, or its padding adds to the inset. Thus the
	 * standard close button of a panel is `soft`, not `plain`.
	 */
	panel: {
		/** The inset at the left edge and at the right edge, on the panel or on each slot. */
		x: scale.px.xl,
		/**
		 * The inset at the left edge and at the right edge of a body that is as wide
		 * as its panel: a drawer body and a sheet body. It is a margin, so the
		 * scrollbar stays inside the inset. It is the inset less the `room` of the
		 * body, so the content stands at the inset. `panel-body-room.test.ts` holds it.
		 */
		mx: 'density-mx-[1,2.5,4,5.5,7]',
		/**
		 * The room of a body for what its content paints past its edge. The body
		 * scrolls, so it clips that paint. An outset ring (`sen.focus.ring`) reaches
		 * 4px past its control, and the padding of a `flush` icon button reaches 7px
		 * past the content at `xl` (`button.flush.icon`). The body pads its content by
		 * 4px on the block axis and by 8px on the inline axis. It takes the padding
		 * back as a negative margin, so the content does not move. The
		 * scroll padding keeps the same room when a focus scrolls a control into
		 * view. The block margin is a stepped class, so the block margins of `first`
		 * and `last` outrank it.
		 */
		room: 'px-2 py-1 scroll-px-2 scroll-py-1 -mx-2 density-my-[-1,-1,-1,-1,-1]',
		/**
		 * A region in the panel that is as wide as the panel. `mx` is the negative
		 * margin that takes back the inset at the left edge and at the right edge
		 * (`x`). The ramp is the negative of `x` at each step, and
		 * `panel-body-room.test.ts` holds it. `p` and `py` are the padding of a body
		 * with that margin: the inset at the sides, and the `room` at the top and at
		 * the bottom. `p` writes the four sides, because the plain padding of the
		 * `room` outranks a stepped class for the sides alone.
		 */
		bleed: {
			mx: 'density-mx-[-3,-4.5,-6,-7.5,-9]',
			p: scale.p.xl,
			py: 'density-py-[1,1,1,1,1]',
		},
		/**
		 * The negative bottom margin that cancels the slot gap of a panel
		 * (`gap.scale.lg`) under a child that is the edge of the panel, not one of
		 * its slots: a drag handle above the header. The ramp is the negative of
		 * the gap at each step. If one ramp changes and the other does not, the
		 * difference is dead space that no test finds.
		 */
		flush: 'density-mb-[-2,-3,-4,-5,-6]',
		/**
		 * The top margin that takes the change of the slot gap (`gap.scale.lg`) by
		 * density away from the first child of a slot. A list whose rows have one
		 * size at each density takes it, such as the groups of a command palette.
		 * Its first child then stays at the `md` gap below the slot before it. Each
		 * step is the `md` gap less the gap of the step.
		 */
		level: 'first:density-mt-[2,1,0,-1,-2]',
		/**
		 * The inset above the first slot, on the panel or on the slot. It is the one
		 * space above the heading of each panel: a dialog, a drawer, a sheet, and the
		 * sheet of a menu on a phone. Thus a heading has the same position in each panel.
		 * A header with a breadcrumb takes `trail` too.
		 */
		top: 'density-pt-[3,4.5,6,7.5,9]',
		/**
		 * The top margin of a header with a breadcrumb, in a dialog and in a drawer. It
		 * takes the difference between the inset (`top`) and the slot gap
		 * (`gap.scale.lg`) away from the space above the header. The space above the
		 * trail is then equal to the space under it. Each step is the gap less the
		 * inset, and `panel-body-room.test.ts` holds it.
		 */
		trail: 'has-data-[slot=breadcrumb]:density-mt-[-1,-1.5,-2,-2.5,-3]',
		/** The inset under the last slot, on the panel or on the slot. */
		bottom: 'density-pb-[3,4.5,6,7.5,9]',
		/**
		 * The end margin of the X close of a panel. It cancels the padding of the X
		 * (`button.bare`), so the icon ends at the end edge of the content under it.
		 * The X keeps its block padding, which `button.flush` also cancels, so the
		 * height of the header does not change.
		 */
		close: 'density-me-[-0.75,-1,-1.25,-1.5,-1.75]',
		/**
		 * The grip of a panel at an edge. `x` is the padding around the 1.5 bar of a
		 * grip on a side, so the grip is as thick as the inset and covers no content.
		 * It covers only the `room` of a body.
		 */
		grip: {
			x: 'density-px-[0.75,1.5,2.25,3,3.75]',
			/**
			 * The negative margin of a grip in the flow toward the slot next to it: the
			 * slot gap (`gap.scale.lg`) plus the space at the edge of that slot. The grip
			 * lies over that space, so the content of the slot starts where the grip ends.
			 * If the gap or a space at the edge changes, this ramp changes with it.
			 *
			 * - `top`: a grip at the bottom edge, over the inset under the last slot.
			 * - `bottom`: a grip at the top edge, over the inset above the first slot.
			 */
			over: {
				top: 'density-mt-[-5,-7.5,-10,-12.5,-15]',
				bottom: 'density-mb-[-5,-7.5,-10,-12.5,-15]',
			},
		},
		/**
		 * The inset of a body that is the first slot, for each panel that scrolls its
		 * body. It is a margin, because a padding in a scrolling body moves out of view
		 * with the content. It is the inset less the `room` of the body.
		 *
		 * A form around the body is `display: contents`, so the body can be the first
		 * child of the form while a title comes before the form. Thus the body must
		 * also have no ancestor in the panel that is not a first child. Without this
		 * condition, the inset adds to the slot gap under the title.
		 *
		 * The body (`&`) is the subject of the selector in `:not()`. Thus, when the
		 * `:first-child` state of an element changes, Chromium restyles only each body
		 * in that element. The `not-in-*` variant puts `*` there, and then Chromium
		 * restyles all of the descendants of that element, on each page that ships
		 * this rule.
		 */
		first: {
			drawer:
				'[&:first-child:not(:where([data-slot=drawer]_:not(:first-child)_&))]:density-mt-[2,3.5,5,6.5,8]',
			sheet:
				'[&:first-child:not(:where([data-slot=sheet]_:not(:first-child)_&))]:density-mt-[2,3.5,5,6.5,8]',
		},
		/**
		 * The inset of a body that is the last slot, a margin for the reason that `first`
		 * gives. The body must have no ancestor in the panel that is not a last child,
		 * for the reason that `first` gives. The body is the subject of the selector
		 * in `:not()`, for the reason that `first` gives.
		 */
		last: {
			drawer:
				'[&:last-child:not(:where([data-slot=drawer]_:not(:last-child)_&))]:density-mb-[2,3.5,5,6.5,8]',
			sheet:
				'[&:last-child:not(:where([data-slot=sheet]_:not(:last-child)_&))]:density-mb-[2,3.5,5,6.5,8]',
		},
	},
	shell: {
		/** The padding of the sidebar layout regions. */
		base: 'density-p-[2,4,6,8,10]',
		/** The inline padding of the sidebar layout regions. */
		x: 'density-px-[2,4,6,8,10]',
		/** The bottom padding of the sidebar layout regions. */
		bottom: 'density-pb-[2,4,6,8,10]',
		/**
		 * The gap below the sidebar layout header. It is equal to `bottom`, but its
		 * last 4 px are a margin, which no fill of the header paints. An outset
		 * focus ring (`sen.focus.ring`) goes 4 px out of its element.
		 */
		header: 'density-pb-[1,3,5,7,9] mb-1',
		top: {
			/** The top padding of the sidebar layout header while the layout is inline. */
			inline: 'density-pt-[2,4,6,8,10]',
			/**
			 * No top padding, for the sidebar layout header while the layout is a
			 * drawer, as the navbar is above it. It is in the layer of `inline`, so
			 * a breakpoint can switch the two.
			 */
			none: 'density-pt-[0,0,0,0,0]',
		},
		/**
		 * The top padding of the sidebar layout content while it holds no header,
		 * as `top` gives it to the header. The full class is written here, as
		 * Tailwind finds a class only in a literal string.
		 */
		headless: {
			/** The top padding while the layout is inline. */
			inline: 'not-has-[[data-slot=header]]:density-pt-[2,4,6,8,10]',
			/** No top padding while the layout is a drawer, in the layer of `inline`. */
			none: 'not-has-[[data-slot=header]]:density-pt-[0,0,0,0,0]',
		},
	},
	/** The padding of a tooltip, inside its ring. */
	tooltip: 'density-p-ring-[1,1.5,2,2.5,3]',
	combinator: {
		/** The padding of the combinator button between query chips, inside its ring. */
		base: 'density-p-ring-[1.5,1.5,2,2.5,3]',
		/** The block padding of the combinator button with a label. */
		label: 'data-has-label:density-py-ring-[1,1,1.5,2,2.5]',
	},
	avatar: {
		/**
		 * The overlap of each avatar of a group onto the one before it.
		 * `--ui-avatar-overlap` holds the negative length of the step of the group,
		 * and each avatar takes it as its margin (`space-x`). Thus an avatar with
		 * its own density scope takes the overlap of the group.
		 */
		overlap: 'density-set-[-0.5,-0.5,-1,-1,-1]/[--ui-avatar-overlap] space-x-(--ui-avatar-overlap)',
	},
	progress: {
		/**
		 * The top margin of a progress bar with mark labels: the room above the
		 * track that a label takes. A label is 8 px above the track and has the
		 * line height of the small text (`text.small`), so the room is 8 px more
		 * than that line height at each step.
		 */
		label: 'density-mt-[6.5,7,7.5,8,8.5]',
	},
	query: {
		/**
		 * The top margin of the grip of a query node that reorders: the 1 px border
		 * and the 10 px padding of a rule, then half a control, less half the 24 px
		 * grip. Thus the grip centers on the first control line of the rule.
		 */
		grip: 'density-mt-[3,3.75,4.5,5.25,6]',
	},
	dashboard: {
		/**
		 * The negative inline margin of a bare icon button in a dashboard tile
		 * header. It cancels the padding of the button (`button.bare`).
		 */
		bare: '**:data-[variant=bare]:not-data-has-label:density-mx-[-0.75,-1,-1.25,-1.5,-1.75]',
	},
	button: {
		/** The padding of a button, inside its ring. */
		base: 'density-p-ring-[1.5,2,2.5,3,3.5]',
		/** The block padding of a button with a label. */
		label: 'data-has-label:density-py-ring-[1,1.5,2,2.5,3]',
		/** The padding of a bare icon button. */
		bare: 'not-data-has-label:density-p-[0.75,1,1.25,1.5,1.75]',
		/**
		 * The negative margin of a flush button. It cancels the padding at each
		 * step, so the button takes only the room of its content, and its wash and
		 * ring paint over the space around it. `icon` cancels the padding of a bare
		 * icon button (`bare`). `label` cancels the padding of a button with a label
		 * (`base` and `label`). That padding is inside the ring, so each stop is
		 * 0.25 less than the stop of the padding.
		 */
		flush: {
			icon: 'not-data-has-label:density-mx-[-0.75,-1,-1.25,-1.5,-1.75] not-data-has-label:density-my-[-0.75,-1,-1.25,-1.5,-1.75]',
			label:
				'data-has-label:density-mx-[-1.25,-1.75,-2.25,-2.75,-3.25] data-has-label:density-my-[-0.75,-1.25,-1.75,-2.25,-2.75]',
		},
		/**
		 * The block padding of a button with a label in a row that has the height of
		 * a bare icon button. The button then has that height too, so the row does
		 * not grow when the button shows.
		 */
		row: 'data-has-label:density-py-ring-[0.5,0.75,1,1.25,1.5]',
	},
	sidebar: {
		item: {
			/** The padding of a sidebar item. It equals `nav.item`, because the item draws no ring. */
			base: navItem,
			/** The block padding of the button of a sidebar item, equal to the row padding. */
			label: 'data-has-label:density-py-[1,1.5,2,2.5,3]',
		},
	},
	badge: {
		/** The inline padding of a badge, inside its ring. */
		base: 'density-px-ring-[1,1.5,2,2.5,3]',
		/** The inline padding of a pill badge, inside its ring. */
		pill: 'density-px-ring-[1.5,2,2.5,3,3.5]',
		/** The start padding of a removable badge. */
		removable: 'data-has-suffix:density-ps-ring-[2.25,3,3.75,4.5,5.25]',
	},
	control: {
		/** The inline padding of a control, inside its ring. */
		x: 'density-px-ring-[2,2.5,3,3.5,4]',
		/** The block padding of a control, inside its ring. */
		y: 'density-py-ring-[1,1.5,2,2.5,3]',
		/**
		 * A toolbar of bare buttons in the top row of a control frame, as on a
		 * Wysiwyg. The padding of the toolbar and the padding of a bare button
		 * add up to the inline padding of the control, so each glyph has the inset
		 * of the text.
		 */
		toolbar: {
			/** The inline padding of the toolbar, inside the ring of the frame. */
			x: 'density-px-ring-[1.75,2,2.25,2.5,2.75]',
			/** The top padding of the toolbar. */
			top: 'density-pt-[1.5,1.75,2,2.25,2.5]',
			/**
			 * The top margin of the field below the toolbar, in place of its top
			 * padding (`y`). The space is thus out of the scroll of the field, and
			 * text that scrolls up stops below the space, not at the buttons.
			 */
			gap: 'density-mt-[0.75,1.25,1.75,2.25,2.75]',
			/**
			 * The bottom padding of the field below the toolbar, when the field is
			 * the last row. It equals the inline padding of the control.
			 */
			bottom: 'density-pb-[1.75,2.25,2.75,3.25,3.75]',
			/**
			 * The negative inline margin of the toolbar of a bare field. It cancels the
			 * padding of a bare icon button (`button.bare`), so the first glyph and the
			 * text of the field start at the same edge.
			 */
			bare: 'density-mx-[-0.75,-1,-1.25,-1.5,-1.75]',
		},
	},
	affix: {
		/** The start padding of a control prefix slot. */
		prefix: 'density-ps-ring-[2.5,3,3.5,4,4.5]',
		/** The end padding of a control suffix slot. */
		suffix: 'density-pe-ring-[2.5,3,3.5,4,4.5]',
		/**
		 * The width of a hit area at the start of a toggle icon in a suffix slot.
		 * It is the end padding of the slot (`suffix`), so the icon takes a press
		 * across the same width on each side.
		 */
		toggle: 'before:density-pe-ring-[2.5,3,3.5,4,4.5]',
		bare: {
			/** The start padding of a prefix slot that holds a bare icon button. */
			prefix:
				'has-[[data-variant=bare]:not([data-has-label])]:density-ps-ring-[1.75,2,2.25,2.5,2.75]',
			/** The end padding of a suffix slot that holds a bare icon button. */
			suffix:
				'has-[[data-variant=bare]:not([data-has-label])]:density-pe-ring-[1.75,2,2.25,2.5,2.75]',
		},
		/**
		 * The end margin of a loading indicator before another element of a suffix
		 * slot. It equals the padding of a bare icon button (`button.bare`).
		 */
		loading: '*:not-last:data-[slot^=loading-]:density-me-[0.75,1,1.25,1.5,1.75]',
	},
	autofill: {
		/** The start inset of the autofill fill beside a prefix. It equals `control.x`. */
		prefix: 'group-has-[[data-slot=prefix]]/control:autofill:density-ms-ring-[2,2.5,3,3.5,4]',
		/** The end inset of the autofill fill beside a suffix. It equals `control.x`. */
		suffix: 'group-has-[[data-slot=suffix]]/control:autofill:density-me-ring-[2,2.5,3,3.5,4]',
	},
	tags: {
		/**
		 * The top padding of a framed control whose tags wrap. A row of chips on
		 * one line is centered in the frame: the frame has the height of an Input
		 * at its step, and a chip is two steps smaller. This padding puts the
		 * first wrapped row at that same place, half of the difference below the
		 * top edge.
		 */
		wrap: 'has-[[data-slot=tags][data-wrap]]:density-pt-[0.75,1,1.25,1.5,1.75]',
	},
	slot: {
		/** The start margin of a nav row prefix slot, one step below the item. */
		prefix: 'density-ms-[1.5,2,2.5,3,3.5]',
		/** The end margin of a nav row suffix slot, one step below the item. */
		suffix: 'density-me-[1.5,2,2.5,3,3.5]',
	},
	list: {
		plain: {
			/** The inline padding of a plain list row: the `sm` stop of the padding scale. */
			x: scale.px.sm,
		},
		/**
		 * The block padding of a row of a windowed list, at both edges, as
		 * `--list-row-padding`. The height of the row in CSS adds it.
		 */
		window: {
			/** A row with the padding of a box (`box.base`). */
			box: 'density-set-[3,4.5,6,7.5,9]/[--list-row-padding]',
			/** A row with the block padding of a list row (`row.y`). */
			plain: 'density-set-[1,2,3,4,5]/[--list-row-padding]',
		},
	},
	row: {
		/** The block padding of a list row and a segment item. */
		y: rowY,
	},
	option: {
		/** The inline padding of an option row. */
		x: 'density-px-[1.5,2,2.5,3,3.5]',
		/** The block padding of an option row and a menu item. */
		y: rowY,
	},
	menu: {
		item: {
			/** The inline padding of a menu item. */
			x: itemX,
			/**
			 * The inline margin of the body of a menu sheet: the inline padding of a menu
			 * item, less the `room` of a panel body.
			 */
			mx: 'density-mx-[-0.5,0.25,1,1.75,2.5]',
		},
		separator: {
			/**
			 * The inline margin of a menu separator: the inline padding of a menu item.
			 * The rule starts and ends where the content of a row starts and ends.
			 */
			x: 'density-mx-[1.5,2.25,3,3.75,4.5]',
			/**
			 * The block margin of a menu separator, as `--ui-menu-separator`. The space
			 * between the rule and the content of the row on each side is the same as
			 * the space between the content of two rows. At each step, the margin is the
			 * space from the edge of a row to its icon and its text, plus the gap between
			 * two rows. The margin of the gap collapses into the margin of the rule.
			 */
			y: 'density-set-[1.5,2,2.5,3,3.5]/[--ui-menu-separator]',
		},
	},
	segment: {
		item: {
			/** The inline padding of a segment item. */
			x: itemX,
		},
	},
	accordion: {
		/** The padding of an accordion header: the `lg` stop of the padding scale. */
		header: scale.p.lg,
		body: {
			/** The inline padding of an accordion body. */
			x: scale.px.lg,
			/** The bottom padding of an accordion body. */
			bottom,
		},
	},
	tab: {
		/** The inline padding of a tab and of the calendar month picker. */
		x: scale.px.md,
		/** The bottom padding of an underline tab. */
		bottom,
		vertical: {
			/** The inline padding of a vertical tab. */
			x: scale.px.lg,
			/** The block padding of a vertical tab: the `sm` stop of the padding scale. */
			y: scale.py.sm,
		},
		skeleton: {
			/** The bottom margin of a tab list skeleton. */
			bottom: 'density-mb-[2,3,4,5,6]',
			/** The start margin of a tab skeleton. */
			start: 'density-ms-[2,3,4,5,6]',
			/** The end margin of a tab skeleton. */
			end: 'density-me-[2,3,4,5,6]',
			/** The block margin of a vertical tab skeleton. */
			y: 'density-my-[1,1.5,2,2.5,3]',
		},
	},
	slider: {
		/** The block padding of a slider, which holds the thumb. */
		y: scale.py.lg,
		track: {
			/** The block margin of a slider skeleton track. */
			y: 'density-my-[2,3,4,5,6]',
		},
	},
	tree: {
		/** The block padding of a tree row: the `xs` stop of the padding scale. */
		y: scale.py.xs,
		/**
		 * The space at the top of the group of a last item, in a chain of last
		 * items: the bottom padding that the row of the item does not have. Its
		 * stops are the stops of `y`. On a coarse pointer, the row keeps its
		 * padding, so the group has no such space.
		 */
		lead: 'not-pointer-coarse:[[data-slot=tree-item]:last-child:not([data-slot=tree-item]:not(:last-child)_*)>&]:before:density-h-[0.5,0.75,1,1.25,1.5]',
		/** The inline padding of a tree row: the `sm` stop of the padding scale. */
		x: scale.px.sm,
	},
	timeline: {
		/** The bottom padding of a vertical timeline item, which the list projects onto its items. */
		bottom: '[&>li]:density-pb-[4,6,8,10,12]',
		/** The top padding of a horizontal timeline item, which the list projects onto its items. */
		top: '[&>li]:density-pt-[4,6,8,10,12]',
		/**
		 * The top padding when a row holds a disc: the `top` ramp plus the 14 px
		 * that a disc is taller than a dot.
		 */
		disc: '[&:has(>li>[data-disc])>li]:density-pt-[7.5,9.5,11.5,13.5,15.5]',
	},
	calendar: {
		header: {
			/** The bottom margin of the calendar header. The scale of a calendar is `sm` to `lg`. */
			bottom: 'density-mb-[1.5,1.5,2,2.5,2.5]',
		},
	},
	resize: {
		/**
		 * The end padding of a resizable grid header, which holds the resize
		 * handle: twice the inline cell padding (`cell.x`), the width of the handle.
		 */
		end: '[&>*>tr>th[data-resizable]]:density-pe-[2,3,4,5,6]',
	},
	pair: {
		/**
		 * The block padding of each term and details pair of a `separated`
		 * description list, in `--ui-pair-y`. It is the space on each side of the
		 * divider between two pairs.
		 */
		y: 'density-set-[2,2.5,3,3.5,4]/[--ui-pair-y]',
	},
	term: {
		/**
		 * The top padding of each term of a `plain` description list after the
		 * first. It is the space between two pairs, in each orientation.
		 */
		top: '[&>dd+dt]:density-pt-[2,3,4,5,6]',
	},
	detail: {
		/**
		 * The top padding of the details under their term in a vertical
		 * description list, in `--ui-details-top`. A plain utility reads it, so a
		 * breakpoint can replace it with the padding of a horizontal list.
		 */
		top: 'density-set-[0.5,0.75,1,1.25,1.5]/[--ui-details-top]',
	},
	field: {
		label: {
			/** The gap from a label to the control under it. */
			base: '[&>[data-slot=label]:has(+*:not([data-slot=description]))]:density-mb-[0.5,0.75,1,1.25,1.5]',
			/** The gap from a label row (a child that holds the label) to the control under it. */
			row: '[&>:has(>[data-slot=label]):has(+*:not([data-slot=description]))]:density-mb-[0.5,0.75,1,1.25,1.5]',
		},
		/** The gap from a description to the slot under it. */
		description: '[&>[data-slot=description]+[data-slot]]:density-mt-[0.5,0.75,1,1.25,1.5]',
		/** The gap from a control to the slot under it. */
		control:
			'[&>:is([data-slot=control],[data-slot=control-frame],[data-slot=field])+[data-slot]]:density-mt-[1,1.5,2,2.5,3]',
		/**
		 * The gap from a list of controls to the slots under it. An empty list
		 * takes no box, so right under a label or a label row it gives none: the
		 * label gives the gap.
		 */
		list: '[&>[data-slot=list]:not(:is([data-slot=label],:has(>[data-slot=label]))+:empty)~[data-slot]]:density-mt-[1,1.5,2,2.5,3]',
		/** The gap above a message or an alert that is not under a label or a description. */
		message:
			'[&>:not([data-slot=label]):not([data-slot=description])+:is([data-slot=message],[role=alert])]:density-mt-[1,1.5,2,2.5,3]',
	},
	fieldset: {
		/** The gap from a legend to the slot under it. */
		legend: '[&>legend+*]:density-pt-[2,3,4,5,6]',
		/**
		 * The gap between two fields of a group. A group with `data-columns` is a
		 * grid, and the grid gives the gap, so a field in it has no top margin.
		 */
		field: 'not-data-columns:[&>[data-slot=field]+[data-slot=field]]:density-mt-[1,1.5,2,2.5,3]',
		/**
		 * The gap between two toggle fields of a group on a coarse pointer, the `xl`
		 * stop of `dan.gap.scale`. A finger press needs a pitch near 44 px at `md`
		 * between two rows, and the gap of `field` gives only about 32 px.
		 */
		toggle:
			'pointer-coarse:not-data-columns:[&>[data-slot=field]+[data-slot=field]]:density-mt-[3,4.5,6,7.5,9]',
		/**
		 * The row gap of a grid of toggle fields (`data-columns`) on a coarse
		 * pointer, as `toggle` gives a stack. A grid of cards keeps its own gap.
		 */
		toggleRows:
			'pointer-coarse:data-columns:has-[>[data-slot=field]]:density-gap-y-[3,4.5,6,7.5,9]',
		/** The gap from the label of a group to its first field. */
		label: '[&>[data-slot=label]+[data-slot=field]]:density-mt-[2,3,4,5,6]',
		/**
		 * The gap between two cards of a separated RadioGroup, as `field` gives two
		 * fields. A group with `data-columns` is a grid, and the grid gives the gap,
		 * so a card in it has no top margin.
		 */
		card: 'data-[variant=separated]:not-data-columns:[&>[data-slot=radio-card]+[data-slot=radio-card]]:density-mt-[1,1.5,2,2.5,3]',
	},
	mark: {
		/** The inline padding of an inline code mark and a key. */
		x: 'density-px-[0.5,1,1.5,2,2.5]',
		/** The block padding of an inline code mark. A key has the same steps in `kbd.y`. */
		y: scale.py.xs,
	},
	kbd: {
		/**
		 * The block padding of a key as a custom property (`--kbd-py`), which the
		 * padding (`py`) and the least width of the key read. It has the steps of
		 * `mark.y`.
		 */
		y: 'density-set-[0.5,0.75,1,1.25,1.5]/[--kbd-py]',
		/**
		 * The block padding of a key: `--kbd-py`, and the space that the trim of
		 * the text box removes (`--kbd-trim`) where the browser trims it.
		 */
		py: 'py-[calc(var(--kbd-py)+var(--kbd-trim,0px))]',
		/**
		 * The space that the trim of the text box removes from each side of a key
		 * (`--kbd-trim`), in a browser that trims it (`text-trim`): half of the line
		 * less the cap height. The padding (`py`) adds it back, so the key keeps
		 * its height, and the space above the text and the space below it are
		 * equal.
		 */
		trim: 'text-trim:[--kbd-trim:calc((1lh-1cap)/2)]',
		icon: {
			/**
			 * The inline padding of a key with only icons (`icons-only`): the steps
			 * of the block padding of a key (`y`), so a key with one icon is a square. CSS
			 * finds such a key with no help from the component.
			 */
			x: 'icons-only:density-px-[0.5,0.75,1,1.25,1.5]',
			button: {
				/** The inline padding of such a key in a button: the 1 px of its block padding (`button.py`). */
				x: 'icons-only:[&:is([data-variant]>*)]:px-px',
			},
		},
		button: {
			/**
			 * The block padding of a key in a button as `--kbd-py`: 1 px at each step.
			 * The key text is one step below the label, so its line is 2 px shorter
			 * than the line of the label, and the key keeps the height of the label
			 * line.
			 */
			py: '[&:is([data-variant]>*)]:[--kbd-py:1px]',
			/** The inline padding of a key in a button. */
			x: '[&:is([data-variant]>*)]:density-px-[0.5,1,1.5,2,2.5]',
		},
	},
	lightbox: {
		/**
		 * The block space around a photo with controls. It holds the edge, the
		 * pill of the step controls, and the gap between the pill and the photo.
		 * The edge and the gap are 16 px each. The pill is the height of a button
		 * and 4 px of padding above and below it. A tall photo thus shrinks, and the
		 * space below the pill stays the same as the gap above it.
		 */
		frame: 'density-py-[16.5,18,19.5,21,22.5]',
		/**
		 * The space from the end of the screen to the actions beside the close
		 * button, as `--actions-end`. It is the 16 px edge, the end padding of the
		 * close button (`button.bare`), its icon (`size.icon.base`), and the gap of
		 * the actions (`gap.scale.lg`). So all the icons have one gap at each step.
		 */
		actions: 'density-set-[10.75,12.5,14.25,16,17.75]/[--actions-end]',
	},
	toolbar: {
		separator: {
			/** The inline margin of a toolbar separator: the toolbar gap (`gap.scale.xs`). */
			x: 'density-mx-[0.5,0.75,1,1.25,1.5]',
			/** The block margin of a toolbar separator: the toolbar gap (`gap.scale.xs`). */
			y: 'density-my-[0.5,0.75,1,1.25,1.5]',
		},
		/**
		 * The inline-start margin of the item after a separator that starts a
		 * wrapped row (`data-row-start`). It is minus the box of the separator
		 * (the 1 px rule and the two margins of `separator.x`) and the toolbar gap,
		 * so the item starts the row at the edge of the toolbar. A stepped margin
		 * cannot subtract the rule, so the steps go through `--ui-toolbar-row-start`.
		 * The toolbar marks the item itself and the selector has no sibling
		 * combinator: with `*` after a sibling combinator, Chromium restyles each
		 * descendant of an element when the children of its parent change.
		 */
		rowStart:
			'[&>[data-row-start]]:density-set-[-1.5,-2.25,-3,-3.75,-4.5]/[--ui-toolbar-row-start] [&>[data-row-start]]:ms-[calc(var(--ui-toolbar-row-start)-1px)]',
		/**
		 * The room for the More button at the end of a toolbar that fits its row
		 * with More (`overflow="more"`), as `--ui-toolbar-more`. It is the side of a
		 * bare icon button (`size.icon.base` and two times `button.bare`) and the
		 * toolbar gap (`gap.x.xs`). `--ui-toolbar-gap` holds the toolbar gap, so the
		 * anchor of the More button can give it back.
		 */
		more: 'density-set-[6,7.25,8.5,9.75,11]/[--ui-toolbar-more] density-set-[0.5,0.75,1,1.25,1.5]/[--ui-toolbar-gap]',
	},
} as const
