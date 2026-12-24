/**
 * Sen forced: Windows High Contrast Mode safety nets. Restore visible
 * edges and semantic color when the browser strips author colors.
 *
 * Layer: kiso · Concern: forced-colors fallbacks
 */

/**
 * The style, width, and color of the ring fallback. `outline-solid` sets the
 * style that an ungated `outline-none` removes.
 */
const ringOutline = [
	'forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2',
	'forced-colors:focus-visible:outline-[Highlight]',
]

export const forced = {
	/**
	 * Panel outline: restores a visible edge when backgrounds are stripped.
	 * `outline-solid` sets the style, because a bare `outline` reads the style
	 * that an ungated `outline-none` sets to none.
	 */
	outline: 'forced-colors:outline-solid forced-colors:outline-1',
	/** Item text: preserves semantic foreground color. */
	text: 'forced-color-adjust-none forced-colors:text-[CanvasText]',
	/**
	 * Focus state: maps to system highlight colors. The pair wins with `!` over
	 * each wash and hover step, because the focused row of a menu is often the
	 * row under the pointer, as `hannou.active` does for a roved row.
	 */
	focus: 'forced-colors:focus:bg-[Highlight]! forced-colors:focus:text-[HighlightText]!',
	/** Form control: restores native appearance and checked-state visibility. */
	control:
		'forced-colors:opacity-100 forced-colors:appearance-auto forced-colors:checked:appearance-auto',
	/**
	 * State mark: a fill or a bar that shows a value or a selection with only
	 * its background. Forced colors remove that background, so the mark paints
	 * in `Highlight`.
	 */
	mark: 'forced-colors:bg-[Highlight]',
	/**
	 * Text highlight: a wash behind text that marks a match, such as a search
	 * match. The `Highlight` of a {@link forced.mark} does not keep the contrast of
	 * the text on it, so the highlight paints in the `Mark` and `MarkText` pair.
	 */
	highlight: 'forced-colors:bg-[Mark] forced-colors:text-[MarkText]',
	/**
	 * Shape: a control that the reader sees only as its background, such as the
	 * grip bar of a panel. Forced colors remove that background, so the shape
	 * paints in `CanvasText`. A shape is not a state, so it does not take the
	 * `Highlight` of a {@link forced.mark}.
	 */
	shape: 'forced-colors:bg-[CanvasText]',
	/**
	 * Mark over an image: a highlight or a match on the page image of a
	 * PdfViewer. Forced colors do not change an image, so the page stays white
	 * paper in each palette, and a `CanvasText` edge alone is white on it in a
	 * dark palette. A `Canvas` border inside the outline gives the edge a second
	 * tone, and the two tones differ, so one of them shows on each image. The
	 * fill goes, because a `Canvas` wash over the image fades the ink under it.
	 * The border is opaque, so it goes outside the box of the mark: the box
	 * sizes its content, and a negative margin of the border width moves the
	 * border out of the marked ink. The outline must not cover the border. A
	 * heavier state makes the border and its margin heavier together.
	 */
	image:
		'forced-colors:bg-transparent forced-colors:box-content forced-colors:border forced-colors:border-[Canvas] forced-colors:-m-px',
	/**
	 * Ring fallback: the 2 px `Highlight` outline that replaces a focus ring
	 * behind the `focus-visible` gate. See CONVENTIONS §5.10 for a ring behind
	 * another gate.
	 */
	ring: {
		/** Inside the box, as for an inset ring, or where a scroll container clips an outset stroke. */
		inset: [...ringOutline, 'forced-colors:focus-visible:-outline-offset-2'],
		/** Outside the box, as for an outset ring. */
		outset: [...ringOutline, 'forced-colors:focus-visible:outline-offset-2'],
	},
	/**
	 * Invalid fallback: the 2 px outline that replaces the red of a validation state.
	 * Forced colors make red, amber, and green one color, so only the invalid
	 * state keeps a mark. The outline takes the text color, and a focus
	 * fallback paints it in `Highlight`.
	 */
	invalid: {
		/** Outside the invalid control itself, as for the thumb of a slider. */
		outset: [
			'forced-colors:data-invalid:outline-solid forced-colors:data-invalid:outline-2',
			'forced-colors:data-invalid:outline-offset-2',
		],
		/** On a surface that holds the invalid control, as for the box of a checkbox. */
		within:
			'forced-colors:has-[[data-invalid]]:outline-solid forced-colors:has-[[data-invalid]]:outline-2',
		/** Inside the `::after` overlay of a control frame that holds the invalid control. */
		overlay: [
			'forced-colors:has-[[data-invalid]]:after:outline-solid forced-colors:has-[[data-invalid]]:after:outline-2',
			'forced-colors:has-[[data-invalid]]:after:-outline-offset-2',
		],
	},
	/**
	 * Drop target: the 2 px `Highlight` outline of the target that a drag is
	 * over. The target shows itself with a fill and an edge color, and forced
	 * colors remove the fill and give each edge one color. The outline stays
	 * inside the box, so a list that clips its content does not cut it.
	 */
	drop: {
		/** A list that takes a dragged item (`data-over`). */
		over: [
			'forced-colors:data-over:outline-solid forced-colors:data-over:outline-2',
			'forced-colors:data-over:-outline-offset-2 forced-colors:data-over:outline-[Highlight]',
		],
		/** A zone that takes dragged files (`data-drag-over`). */
		files: [
			'forced-colors:data-drag-over:outline-solid forced-colors:data-drag-over:outline-2',
			'forced-colors:data-drag-over:-outline-offset-2 forced-colors:data-drag-over:outline-[Highlight]',
		],
		/** The control frame that holds the field of a composer, inside a zone that takes dragged files. */
		composer: [
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-solid',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:-outline-offset-2',
			'forced-colors:data-drag-over:**:data-[slot=control-frame]:has-[>[data-slot=chat-prompt],>[data-slot=wysiwyg]]:outline-[Highlight]',
		],
	},
	/**
	 * Lift: the 4 px `Highlight` outline of a picked-up element. Forced colors
	 * remove the shadow of the lift, repaint its surface, and force its violet
	 * accent to the focus color. Without the outline, a lifted element looks the
	 * same as a focused element, so the outline is twice the width of a focus
	 * outline. A `held` entry has no gate, for an element that takes the class
	 * only while it is lifted.
	 */
	lift: {
		/** Inside the box, so a list that clips its rows does not cut the outline. */
		inset: {
			held: [
				'forced-colors:outline-solid forced-colors:outline-4',
				'forced-colors:-outline-offset-4 forced-colors:outline-[Highlight]',
			],
			dragging: [
				'forced-colors:data-dragging:outline-solid forced-colors:data-dragging:outline-4',
				'forced-colors:data-dragging:-outline-offset-4 forced-colors:data-dragging:outline-[Highlight]',
			],
		},
		/** Outside the box, for an element with no padding, whose content an inset outline covers. */
		outset: {
			held: [
				'forced-colors:outline-solid forced-colors:outline-4',
				'forced-colors:outline-offset-2 forced-colors:outline-[Highlight]',
			],
			lifted: [
				'forced-colors:data-lifted:outline-solid forced-colors:data-lifted:outline-4',
				'forced-colors:data-lifted:outline-offset-2 forced-colors:data-lifted:outline-[Highlight]',
			],
		},
	},
	/**
	 * Icon slot: each data-slot=icon child takes the text color of its row. At
	 * rest the row is `CanvasText`. A roved or focused row is `HighlightText` on
	 * `Highlight` ({@link forced.focus}), and the icon follows it there.
	 */
	icon: 'forced-colors:*:data-[slot=icon]:text-inherit',
} as const
