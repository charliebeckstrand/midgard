import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, narabi, sen } from '../kiso'
import { button, input } from '../kumi/control'

const { cursor, disabled, grab } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { border, focus, forced } = sen

/**
 * The drag of files over a drop target: the neutral step of a drop target, as the
 * drop targets of Kanban and QueryBuilder take it. It is the edge of the hover and
 * the tint fill. Forced colors remove the fill, so there it draws an outline.
 */
const dragOver = [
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
		...dragOver,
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
	/** `FileUploadGrid` with photos: the photos, and the add button below them. */
	photos: ['flex flex-col items-start', dan.gap.scale.md],
	/**
	 * The photos of `FileUploadGrid`: as many columns as fit, each at least 88 px
	 * wide. The padding holds the remove buttons, which pass the corner of a photo,
	 * so no parent clips them. The gap has no density step, because the buttons pass
	 * the corner by the same length at each step.
	 */
	grid: [
		'grid w-full list-none grid-cols-[repeat(auto-fill,minmax(--spacing(22),1fr))] gap-5 pe-3.5 pt-3.5',
	],
	/** The frame around the photos while files are over them. A press goes through it. */
	drop: [
		'pointer-events-none absolute -inset-1 z-20 border border-dashed border-transparent',
		rounded.lg,
		...dragOver,
	],
	/** One photo of `FileUploadGrid`, with its remove button. */
	tile: {
		base: [
			'relative aspect-square',
			rounded.lg,
			// A held photo passes over the photos that it moves.
			'data-lifted:z-10 data-lifted:shadow-lg',
			...forced.lift.outset.lifted,
		],
		/** The part of the tile that drags. It takes the focus when the image did not load. */
		surface: ['size-full', rounded.lg, focus.ring],
		photo: 'size-full',
		/** The rules of a photo that the reader can drag. The hands replace the zoom cursor. */
		movable: grab.hold,
		/** The dim over a photo that uploads, with the gauge in its center. A press goes to the photo. */
		progress: [
			flex.row,
			'pointer-events-none absolute inset-0 justify-center bg-zinc-950/40',
			rounded.lg,
		],
		/**
		 * The remove button, with its center on the curve of the top end corner. The wide hit area of a touch
		 * goes toward the photo and not past the button, so it adds no sideways scroll
		 * to a narrow panel.
		 */
		remove: [
			'absolute -top-3.5 -end-3.5 rounded-full',
			'pointer-coarse:ltr:*:data-[slot=touch-target]:-ml-1.5 pointer-coarse:rtl:*:data-[slot=touch-target]:ml-1.5',
		],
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
