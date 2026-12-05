import { defineScale, type ScaleStep } from '../../core/density'
import { defineKata, mode, type VariantProps } from '../../core/recipe'
import { dan, hannou, iro, kasane, kokkaku, narabi, sen } from '../kiso'
import { hidden, validation } from '../kumi/check'

const { cursor, disabled, drag } = hannou
const { text } = iro
const { rounded } = kasane
const { flex } = narabi
const { focus, ring } = sen

// The checked zinc track in dark is a translucent white wash under 3:1, so it
// keeps the off ring as its edge (WCAG 1.4.11). Each other hue has a solid fill
// in the shade of its series slot (`zu.palette.series`) and a white thumb.
const color = {
	zinc: mode(
		[
			'[--switch-bg-ring:var(--color-zinc-950)]/90 [--switch-bg:var(--color-zinc-900)]',
			'[--switch-ring:var(--color-zinc-950)]/90 [--switch-shadow:var(--color-black)]/10 [--switch:white]',
		],
		[
			'dark:[--switch-bg-ring:var(--color-white)]/30 dark:[--switch-bg:var(--color-white)]/25',
			'dark:[--switch-ring:var(--color-zinc-700)]/90',
		],
	),
	red: mode(
		[
			'[--switch-bg-ring:var(--color-red-800)]/90 [--switch-bg:var(--color-red-600)]',
			'[--switch:white] [--switch-ring:var(--color-red-800)]/90 [--switch-shadow:var(--color-red-200)]/20',
		],
		['dark:[--switch-bg-ring:transparent]', 'dark:[--switch-bg:var(--color-red-500)]'],
	),
	amber: mode(
		[
			'[--switch-bg-ring:var(--color-amber-800)]/90 [--switch-bg:var(--color-amber-600)]',
			'[--switch:white] [--switch-ring:var(--color-amber-800)]/90 [--switch-shadow:var(--color-amber-200)]/20',
		],
		'dark:[--switch-bg-ring:transparent]',
	),
	green: mode(
		[
			'[--switch-bg-ring:var(--color-green-800)]/90 [--switch-bg:var(--color-green-600)]',
			'[--switch:white] [--switch-ring:var(--color-green-800)]/90 [--switch-shadow:var(--color-green-200)]/20',
		],
		'dark:[--switch-bg-ring:transparent]',
	),
	blue: mode(
		[
			'[--switch-bg-ring:var(--color-blue-800)]/90 [--switch-bg:var(--color-blue-600)]',
			'[--switch:white] [--switch-ring:var(--color-blue-800)]/90 [--switch-shadow:var(--color-blue-200)]/20',
		],
		['dark:[--switch-bg-ring:transparent]', 'dark:[--switch-bg:var(--color-blue-500)]'],
	),
}

// The ring is the only edge of an off switch, so it keeps a 3:1 contrast
// against the page in each mode (WCAG 1.4.11). A checked track replaces it.
const track = [
	...mode('bg-zinc-200', 'dark:bg-white/10'),
	...ring.line[1].inset,
	...mode('ring-zinc-950/40', 'dark:ring-white/30'),
]

// The pans of a finger on a switch (`hannou.drag.horizontal`). While `swipe` is
// on, a press anywhere on the host can drag the thumb: the host keeps the pans
// along the block axis, so a vertical swipe scrolls the page and a sideways
// swipe drags. In a box that scrolls sideways, `swipe` is off and the host
// keeps each pan, so a sideways swipe there scrolls the box. The grip, the part
// under the thumb, takes the rule while the switch is live (`grip`), so the
// thumb drags there too.
const swipe = { true: drag.horizontal, false: '' }

const grip = swipe

// The thumb: the `Mark` of the stop that is on. It fills its stop, and it
// takes the colors of the switch while the stop is on (`data-checked`). The
// Mark travels from one stop to the next, so the thumb has no transition.
const thumb = [
	...mode('bg-white', 'dark:bg-white'),
	'ring-zinc-950/5',
	...ring.line[1].outset,
	'shadow-sm',
	rounded.full,
	'data-checked:bg-(--switch) data-checked:shadow-(color:--switch-shadow) data-checked:ring-(--switch-ring)',
]

// The row of stops: the boxes that the thumb can rest in, each the size of
// the thumb at the step of the nearest density scope, inside the gap of the
// track. A track is a thumb wide for each stop, and a gap wider at each inline
// end, so the stops touch. The row takes no press, so a press reaches the
// input under it. The stop of the thumb is the grip of a Switch, so it takes
// the press over the input. Its click goes to the label, which toggles the
// input.
const stops = {
	base: 'pointer-events-none absolute inset-1 flex',
	slots: {
		stop: {
			base: ['relative shrink-0', dan.size.switch.thumb, 'data-grip:pointer-events-auto'],
			/** Whether the stop is the grip of a live switch: it drags in each box. */
			grip,
		},
	},
}

/**
 * The three-way switch of {@link SwitchChoice}: an option label at each side of
 * a track that is three thumbs and two gaps wide, so it holds three stops.
 * The track carries `data-position`. It is off at `center`, and takes the
 * colors of a checked switch at `start` and at `end`.
 */
const choice = {
	base: [flex.inline, 'group/switch-choice w-fit', dan.gap.x.md, ...disabled.base],
	color,
}

export const k = defineKata(
	{
		base: [
			flex.inline,
			'relative shrink-0',
			focus.outline,
			...cursor,
			rounded.full,
			...track,
			'has-checked:bg-(--switch-bg) has-checked:ring-(--switch-bg-ring) has-checked:ring-inset',
			...mode(
				'not-has-[:disabled,[aria-disabled=true],:checked,[aria-readonly=true]]:hover:bg-zinc-300 not-has-[:disabled,[aria-disabled=true],:checked,[aria-readonly=true]]:group-has-[[data-slot=label]:hover]/field:bg-zinc-300',
				'dark:not-has-[:disabled,[aria-disabled=true],:checked,[aria-readonly=true]]:hover:bg-white/15 dark:not-has-[:disabled,[aria-disabled=true],:checked,[aria-readonly=true]]:group-has-[[data-slot=label]:hover]/field:bg-white/15',
			),
			'not-has-[:disabled,[aria-disabled=true],[aria-readonly=true]]:has-checked:hover:opacity-90 not-has-[:disabled,[aria-disabled=true],[aria-readonly=true]]:has-checked:group-has-[[data-slot=label]:hover]/field:opacity-90',
			// Validation ring overrides the resting / checked track ring when the
			// input carries a data-* severity attribute.
			...validation,
			disabled.host,
			// The track takes the step of the nearest density scope.
			dan.size.row,
			dan.size.switch.width,
		],
		color,
		/** Whether a sideways swipe anywhere on the switch drags the thumb. The switch sets it. */
		swipe,
		slots: {
			input: hidden,
			/** The thumb: the `Mark` of the stop that is on. It fills its stop. */
			thumb,
			/** The row of the stops of the thumb, over the track. The three-way switch reads it too. */
			stops,
			/**
			 * The three-way switch of {@link SwitchChoice}. Its child slots are the
			 * parts of that switch.
			 */
			choice: {
				...choice,
				slots: {
					track: {
						base: [
							'relative inline-flex shrink-0',
							focus.outline,
							rounded.full,
							...track,
							'not-data-[position=center]:bg-(--switch-bg) not-data-[position=center]:ring-(--switch-bg-ring)',
							...mode(
								'data-[position=center]:not-data-static:hover:bg-zinc-300',
								'dark:data-[position=center]:not-data-static:hover:bg-white/15',
							),
							'not-data-[position=center]:not-data-static:hover:opacity-90',
							...validation,
							dan.size.row,
							dan.size.switch.choice,
						],
						/** Whether a sideways swipe anywhere on the track drags the thumb. */
						swipe,
					},
					/** One third of the track: the `<label>` over the radio of one position. The zone of the thumb is the grip. */
					zone: {
						base: ['relative flex-1', ...cursor],
						/** Whether the zone is the grip of a live switch: it drags in each box. */
						grip,
					},
					/** The text of an option beside the track. The option that is on takes the default text color. */
					label: [
						'select-none',
						...text.muted,
						...mode('data-checked:text-zinc-950', 'dark:data-checked:text-white'),
						dan.text.body,
						...cursor,
					],
				},
			},
		},
		defaults: { color: 'zinc', swipe: false, grip: false },
	},
	{ skeleton: kokkaku.switch },
)

/**
 * The size scales. `switch` is the scale of {@link Switch}: the steps of its
 * track and thumb. `choice` is the scale of {@link SwitchChoice}: the steps of
 * its wider track and its thumb.
 */
export const scale = {
	switch: defineScale(dan.size.row, dan.size.switch.width, dan.size.switch.thumb),
	choice: defineScale(dan.size.row, dan.size.switch.choice, dan.size.switch.thumb),
} as const

/** Recipe variant props for {@link Switch}: the `color` axis of its kata, and the `size` step that the component writes as a density scope. */
export type SwitchVariants = Omit<VariantProps<typeof k>, 'color' | 'swipe' | 'grip'> & {
	/** The color of the track when the switch is on. @defaultValue 'zinc' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.switch>
}
