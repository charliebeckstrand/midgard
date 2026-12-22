import { defineKata } from '../../core/recipe'
import { kasane, sen } from '../kiso'

const { rounded, travel } = kasane
const { forced } = sen

// The shape of the mark and of its hover cue. The outline takes the padding of
// the word on the sides.
const shape = {
	outline: ['inset-y-1', rounded.lg, 'outline-1 -outline-offset-1'],
	underline: ['inset-x-1 top-auto bottom-0.5 h-[0.12em]', rounded.full],
}

// A triple click selects the paragraph. The browser ends that selection at a
// visible block in the text, and each absolute box is a block. Thus the mark, its
// cue, and the box of a line are invisible, and the `::before` of the mark and of
// the cue paints. The `::before` takes the colors and the corners from its
// element, so a travel and a dissolve still paint.
const paint = [
	'invisible',
	'before:visible before:absolute before:inset-0',
	'before:rounded-[inherit] before:bg-inherit before:[outline:inherit] before:[outline-offset:inherit]',
]

// The ink of a word on the fill of the outline, or of its hover cue.
const ink = 'text-zinc-950 dark:text-white'

// The aurora turns its hue through the spectrum, as the ring of the `aurora`
// Focus setting does. Under reduced motion the hue holds still.
const turn = { blue: '', violet: '', emerald: '', aurora: 'motion-safe:animate-focus-hue' }

// The lit word holds a `Mark`, which travels from word to word as the audio
// plays. The mark is under the text of its word and of each word that it
// crosses. The punctuation is not in a word, so the light fill of the outline can
// paint over a period next to the lit word. It has no box metrics, so no glyph moves
// when a word lights. Each color keeps text AA for the ink of the word on the
// mark, and the bar of the underline clears 3:1 against the page
// (`highlight-contrast.test.ts`). The fill is the 500 step with alpha in each
// mode, so light and dark show one hue: a lighter step mixed into the dark page
// turns gray. Forced colors remove the mark, so the word paints the `Mark` pair.
export const k = defineKata({
	/**
	 * A word inside a `Highlight`, which a press moves the media to. Its padding
	 * makes the hit area larger: on each side into the space between two words,
	 * and above and below into the gap between two lines. A negative margin
	 * takes the padding back, so no glyph moves. Each word is the item of a
	 * mark, also when it is not lit, because the mark that leaves fades out there.
	 */
	base: 'relative isolate cursor-pointer -mx-1 px-1 py-1',
	/**
	 * Each other word goes over the lit word, so the mark crosses under its text.
	 * The lit word does not go under with `kasane.travel.under`: the text around
	 * the words is inline, so it would then take the press of the lit word. The
	 * fill of forced colors stays on the glyphs, not on the padding of the hit
	 * area.
	 */
	lit: { true: ['bg-clip-content', forced.highlight], false: 'z-1' },
	/** Whether a mouse or a pen is over the word, so that a word that is not lit shows the cue. */
	hovered: { true: '', false: '' },
	variant: { outline: '', underline: '' },
	// The underline keeps the ink of the text.
	compound: [
		{ lit: true, variant: 'outline', class: ink },
		{ hovered: true, variant: 'outline', class: ink },
	],
	slots: {
		/** The part of the text that holds the words. */
		text: travel.group,
		/** The box of one line of a word that breaks across lines. The mark or the cue of the line fills it. */
		line: 'pointer-events-none invisible absolute',
		mark: {
			base: ['-z-1 forced-colors:hidden', ...paint],
			variant: shape,
			color: turn,
			compound: [
				{
					variant: 'outline',
					color: 'blue',
					class: 'bg-blue-500/16 outline-blue-500/50 dark:bg-blue-500/30 dark:outline-blue-500/60',
				},
				{
					variant: 'outline',
					color: 'violet',
					class:
						'bg-violet-500/16 outline-violet-500/50 dark:bg-violet-500/30 dark:outline-violet-500/60',
				},
				{
					variant: 'outline',
					color: 'emerald',
					class:
						'bg-emerald-500/16 outline-emerald-500/50 dark:bg-emerald-500/30 dark:outline-emerald-500/60',
				},
				{
					variant: 'outline',
					color: 'aurora',
					class: [
						'bg-[oklch(0.62_0.2_var(--focus-hue)/0.16)] outline-[oklch(0.62_0.2_var(--focus-hue)/0.5)]',
						'dark:bg-[oklch(0.62_0.2_var(--focus-hue)/0.3)] dark:outline-[oklch(0.62_0.2_var(--focus-hue)/0.6)]',
					],
				},
				{ variant: 'underline', color: 'blue', class: 'bg-blue-600 dark:bg-blue-400' },
				{ variant: 'underline', color: 'violet', class: 'bg-violet-600 dark:bg-violet-400' },
				{ variant: 'underline', color: 'emerald', class: 'bg-emerald-700 dark:bg-emerald-400' },
				{
					variant: 'underline',
					color: 'aurora',
					class:
						'bg-[oklch(0.48_0.18_var(--focus-hue))] dark:bg-[oklch(0.7_0.16_var(--focus-hue))]',
				},
			],
		},
		/**
		 * The hover cue: the mark at half its alpha, in the box of the mark, so the
		 * mark covers it exactly. `highlight-contrast.test.ts` holds each color to the
		 * half. The alpha is in each color, not in an `opacity`: Chromium paints a
		 * part of the light outline fill yellow under an `opacity`.
		 */
		cue: {
			base: ['pointer-events-none absolute inset-0 -z-1 forced-colors:hidden', ...paint],
			variant: shape,
			color: turn,
			compound: [
				{
					variant: 'outline',
					color: 'blue',
					class: 'bg-blue-500/8 outline-blue-500/25 dark:bg-blue-500/15 dark:outline-blue-500/30',
				},
				{
					variant: 'outline',
					color: 'violet',
					class:
						'bg-violet-500/8 outline-violet-500/25 dark:bg-violet-500/15 dark:outline-violet-500/30',
				},
				{
					variant: 'outline',
					color: 'emerald',
					class:
						'bg-emerald-500/8 outline-emerald-500/25 dark:bg-emerald-500/15 dark:outline-emerald-500/30',
				},
				{
					variant: 'outline',
					color: 'aurora',
					class: [
						'bg-[oklch(0.62_0.2_var(--focus-hue)/0.08)] outline-[oklch(0.62_0.2_var(--focus-hue)/0.25)]',
						'dark:bg-[oklch(0.62_0.2_var(--focus-hue)/0.15)] dark:outline-[oklch(0.62_0.2_var(--focus-hue)/0.3)]',
					],
				},
				{ variant: 'underline', color: 'blue', class: 'bg-blue-600/50 dark:bg-blue-400/50' },
				{ variant: 'underline', color: 'violet', class: 'bg-violet-600/50 dark:bg-violet-400/50' },
				{
					variant: 'underline',
					color: 'emerald',
					class: 'bg-emerald-700/50 dark:bg-emerald-400/50',
				},
				{
					variant: 'underline',
					color: 'aurora',
					class:
						'bg-[oklch(0.48_0.18_var(--focus-hue)/0.5)] dark:bg-[oklch(0.7_0.16_var(--focus-hue)/0.5)]',
				},
			],
		},
	},
	defaults: { lit: false, variant: 'outline', color: 'blue' },
})
