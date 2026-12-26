import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, sen } from '../kiso'
import { button, input } from '../kumi/control'

const { cursor, disabled, grab } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { border, focus, forced, ring } = sen

/**
 * A control on a photo. It does not follow the color scheme, because the photo
 * does not. It has the fill of the pill of a `Lightbox`, whose contrast holds on
 * each photo. Forced colors keep the alpha of a fill, so it is opaque there.
 */
const chip = [
	'absolute top-1 bg-zinc-800/80 text-zinc-100 ring-white/10',
	'forced-colors:bg-[Canvas]',
	...ring.line[1].outset,
	rounded.md,
]

export const k = {
	/** The row of `FileUploadButton`: the trigger and the `Reset` button beside it. */
	button: ['inline-flex', dan.gap.scale.sm],
	// The frame of the zone in each state: the dashed edge, the drag-over step,
	// and the disabled state. The zone is a drop target in each state.
	zone: [
		flex.col,
		'items-center justify-center',
		dan.gap.scale.xs,
		// Inner padding so a selection's filename doesn't hug the dashed edges.
		'px-4',
		size.md,
		text.muted,
		rounded.lg,
		'border border-dashed',
		...border.color.emphasis,
		// A drag over the zone takes the neutral step of a drop target, as the drop
		// targets of Kanban and QueryBuilder do: the edge of the hover and the tint
		// fill. Forced colors remove the fill, so there the zone draws an outline.
		...mode(
			[
				'data-drag-over:border-zinc-400 contrast-more:data-drag-over:border-zinc-950/70',
				'data-drag-over:bg-zinc-950/5',
			],
			[
				'dark:data-drag-over:border-zinc-500 dark:contrast-more:data-drag-over:border-white/70',
				'dark:data-drag-over:bg-white/10',
			],
		),
		...forced.drop.files,
		...disabled.base,
	],
	// The empty zone, which is one trigger: the frame, with the focus ring, the
	// cursor, and the hover edge of a control. The filled zone is not a control,
	// so it takes the frame only, and its pick trigger takes the cursor.
	dropzone: [
		focus.ring,
		...cursor,
		// The hover color outranks the `contrast-more:` step of the resting edge, so
		// the hover takes a step of its own, above the resting one.
		...mode(
			['hover:not-disabled:border-zinc-400', 'contrast-more:hover:not-disabled:border-zinc-950/70'],
			[
				'dark:hover:not-disabled:border-zinc-500',
				'dark:contrast-more:hover:not-disabled:border-white/70',
			],
		),
	],
	// The pick trigger of the filled dropzone. It holds the selection text and
	// takes the space over the clear button. It is a sibling of the clear button,
	// not its parent, because a parent would nest interactive controls.
	pick: [
		'flex min-h-0 w-full flex-1 items-center justify-center',
		rounded.lg,
		focus.ring,
		...cursor,
	],
	icon: 'shrink-0',
	label: ['font-medium', text.default],
	/** The tiles of `FileUploadGrid`: as many columns as fit, each at least 96 px wide. */
	grid: [
		'grid list-none grid-cols-[repeat(auto-fill,minmax(--spacing(24),1fr))]',
		dan.gap.scale.sm,
	],
	/** One photo of `FileUploadGrid`, with its controls. */
	tile: {
		base: [
			'relative aspect-square',
			rounded.lg,
			// A held photo passes over the photos that it moves.
			'data-lifted:z-10 data-lifted:shadow-lg',
			...forced.lift.outset.lifted,
		],
		photo: 'size-full',
		/** The dim over a photo that uploads, with the gauge in its center. A press goes to the photo. */
		progress: [
			flex.row,
			'pointer-events-none absolute inset-0 justify-center bg-zinc-950/40',
			rounded.lg,
		],
		grip: [
			...chip,
			'start-1',
			flex.row,
			'size-7 justify-center',
			focus.ring,
			...grab.overlay,
			...disabled.base,
		],
		// The hover wash of the button would be light under the light icon, so the
		// chip gives a dark one.
		remove: [...chip, 'end-1 size-7 [--ui-inherit-wash:var(--color-zinc-700)]'],
		/** The add tile. It can be alone in its row, so it sets its own height. */
		last: 'aspect-square',
		add: ['size-full px-2 text-center', size.sm],
	},
	/**
	 * The unit of `FileUploadInput`, which extends the input group. The field is
	 * the display button (the `button` field of a trigger), which lays out its
	 * text as the text of an input.
	 */
	input: defineKata({ extends: input, slots: { field: button } }),
	/** The selection summary or the placeholder inside the display button. Block, so that the ellipsis paints. */
	value: 'block min-w-0 truncate',
	/** The placeholder inside the display button, in the shade of an input placeholder. */
	placeholder: text.muted,
} as const
