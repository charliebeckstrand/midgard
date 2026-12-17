/**
 * Color-panel kata: the saturation/value picking surface. The pieces are child
 * slots of the root, and `skeleton` is the one extra. Stepped classes give the
 * width and the gap of the root the step of the nearest density scope. The
 * `track` and `preview` pieces take that step too. The `area` takes the width
 * of the root, and its height follows its width. The `handle` and the
 * `swatches` have a fixed size at each step.
 *
 * The wash gradients are raw CSS `background-image` literals here, not kiso
 * tokens, because only the panel uses them. The checkerboard behind the alpha
 * track and the preview is `omote.checkerboard`, which the color picker shares.
 *
 * Each part that shows a color keeps its real color under forced colors
 * (`forced-color-adjust-none`): the area, the tracks, the preview, and the
 * preset chips. A system color in their place would make every chip alike and
 * remove the hue and the alpha. The rings and the focus outlines of these parts
 * keep their forced-colors outlines, and the check mark of the checked chip
 * keeps its ink.
 */

import { defineScale } from '../../core/density'
import { defineKata } from '../../core/recipe'
import { dan, hannou, iro, ji, kasane, kokkaku, narabi, omote, sen } from '../kiso'

const { disabled } = hannou
const { text } = iro
const { size } = ji
const { rounded } = kasane
const { flex } = narabi
const { focus, ring } = sen

// Draggable circular handle, centered on its inline-positioned coordinate. The
// white border shows it on a dark color, and the outer ring keeps a 3:1
// contrast on the white corner of the area (WCAG 1.4.11).
const handle = [
	'absolute pointer-events-none',
	'size-4 -translate-x-1/2 -translate-y-1/2',
	rounded.full,
	'border-2 border-white shadow-sm ring-black/50',
	...ring.line[1].outset,
] as const

// The area is an `AspectRatio` box. The box shows its overflow, so the handle
// at an edge of the area is not clipped. The area is a `<div>`, and a `<div>`
// does not match `:disabled`. The range
// input of each track is disabled by the same rule that locks the area: the
// `disabled` prop or a disabled ancestor `<fieldset>`. Thus the area dims when
// the panel holds a disabled range input.
const area = [
	'relative w-full overflow-visible cursor-crosshair touch-none',
	'forced-color-adjust-none',
	...focus.ring,
	'in-[[data-slot=color-panel]:has([data-slot=color-slider-input]:disabled)]:opacity-50',
	'in-[[data-slot=color-panel]:has([data-slot=color-slider-input]:disabled)]:cursor-not-allowed',
]

// The track dims through its native range input (`disabled.host`). It drags
// along the inline axis only, so a vertical swipe on it scrolls the page
// (`hannou.drag`). The area drags along both axes, so it takes `touch-none`.
const track = [
	'relative w-full cursor-pointer',
	...hannou.drag.horizontal,
	'forced-color-adjust-none',
	rounded.full,
	...focus.outline,
	disabled.host,
	dan.size.colorPanel.channel,
]

const preview = [
	'relative shrink-0 overflow-hidden',
	'forced-color-adjust-none',
	rounded.md,
	dan.size.colorPanel.preview,
]

// The box of the check mark of the checked preset chip, centered on the chip.
const checkMark = 'pointer-events-none absolute inset-0 m-auto size-3/5'

export const k = defineKata(
	{
		base: [
			'@container/color-panel',
			flex.col,
			'select-none',
			dan.size.colorPanel.width,
			'max-w-full',
			dan.gap.colorPanel,
		],
		slots: {
			area: {
				base: area,
				slots: {
					/** White-to-transparent wash painting the saturation axis over the hue base. */
					saturation: 'absolute inset-0 bg-[linear-gradient(to_right,#fff,transparent)]',
					/** Transparent-to-black wash painting the value axis. */
					value: 'absolute inset-0 bg-[linear-gradient(to_top,#000,transparent)]',
				},
			},
			track: {
				base: track,
				slots: {
					/**
					 * The native range input over the track. It is transparent and lets the
					 * pointer through, so the track keeps the drag. The input keeps the
					 * focus, the keys, and the semantics.
					 */
					input: 'absolute inset-0 m-0 size-full appearance-none opacity-0 pointer-events-none',
				},
			},
			preview: {
				base: preview,
				slots: {
					/**
					 * Preview swatch + hex field share a row beneath the sliders. The gap
					 * also caps the hit areas (`TouchTarget`), so the copy button of the hex
					 * field and the eyedropper after it do not overlap.
					 */
					row: [flex.row, dan.gap.scale.sm, dan.gap.touch.x.sm],
					/**
					 * The color in the preview. The inset ring gives a white or a black color
					 * an edge on the panel, as it does on a preset chip. The fill has the
					 * corners of the preview, so the ring follows them.
					 */
					fill: ['block size-full rounded-[inherit]', ...ring.inset],
				},
			},
			handle,
			/** Full hue wheel laid left to right for the hue track. */
			hue: 'bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)]',
			/** Alpha / preview chequerboard surfaced behind translucent color. */
			checkerboard: [omote.checkerboard, 'bg-size-[12px_12px]'],
			/** Full-width stack for the hue (and optional alpha) tracks. */
			sliders: [flex.col, dan.gap.scale.sm],
			/**
			 * The grid of the channel inputs. A panel narrower than the panel at
			 * the `xs` step (16rem) stacks the inputs in one column.
			 */
			channels: ['grid', dan.gap.scale.sm, '@max-3xs/color-panel:grid-cols-1'],
			/** Label-above-input column for one channel input. */
			field: [flex.col, 'min-w-0', dan.gap.scale.xs],
			label: [size['2xs'], 'font-medium uppercase tracking-wide', ...text.muted],
			swatches: 'grid grid-cols-10 gap-1.5',
			swatch: {
				/**
				 * One preset chip: a label around a visually hidden radio. The inset ring
				 * gives a white or a black chip an edge on the panel. The outline shows
				 * when the radio inside has keyboard focus. The chip dims through its
				 * radio (`disabled.host`), and a disabled chip does not grow on hover.
				 */
				base: [
					'relative cursor-pointer',
					'forced-color-adjust-none',
					kokkaku.colorPanel.swatch,
					rounded.md,
					...ring.inset,
					'hover:not-has-disabled:scale-110',
					disabled.host,
					...focus.outline,
				],
				slots: {
					/**
					 * The check mark of the checked chip. Without it, the checked chip paints
					 * the same pixels as an unchecked chip, so only its hue tells which preset
					 * is current (WCAG 1.4.1). The mark is white over a black outline
					 * (`halo`), so one of the two clears 3:1 on each chip color, also on a
					 * translucent chip that shows the surface under the panel. The chip keeps
					 * its color under forced colors, so the mark keeps its ink too.
					 */
					check: [checkMark, 'text-white'],
					/** The black outline under the check mark: a wider stroke of the same glyph. */
					halo: [checkMark, 'text-black'],
				},
			},
		},
	},
	{ skeleton: kokkaku.colorPanel },
)

/** The size scale of {@link ColorPanel}: the steps of its channels, preview, and gap. */
export const scale = defineScale(
	dan.size.colorPanel.channel,
	dan.size.colorPanel.preview,
	dan.gap.colorPanel,
)
