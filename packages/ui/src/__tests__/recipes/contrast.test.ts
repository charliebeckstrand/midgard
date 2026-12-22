// @vitest-environment node
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PaletteColor } from '../../core/recipe'
import { colors, extendedColors } from '../../core/recipe'
import { k as button } from '../../recipes/kata/button'
import { k as chatListItem } from '../../recipes/kata/chat-list-item'
import { k as commandPalette } from '../../recipes/kata/command-palette'
import { k as grid } from '../../recipes/kata/grid'
import { k as input } from '../../recipes/kata/input'
import type { JsonValueType } from '../../recipes/kata/json-tree'
import { k as jsonTree } from '../../recipes/kata/json-tree'
import { k as kanban } from '../../recipes/kata/kanban'
import { k as list } from '../../recipes/kata/list'
import { k as mark } from '../../recipes/kata/mark'
import { k as menu } from '../../recipes/kata/menu'
import { k as nav } from '../../recipes/kata/nav'
import { k as option } from '../../recipes/kata/option'
import { k as pdfViewer } from '../../recipes/kata/pdf-viewer'
import { k as radioCard } from '../../recipes/kata/radio-card'
import { k as tabs } from '../../recipes/kata/tabs'
import { k as wysiwyg } from '../../recipes/kata/wysiwyg'
import { hannou, iro, kasane, omote } from '../../recipes/kiso'
import { onSurface, strong } from '../../recipes/kiso/iro/ramp'
import { marker } from '../../recipes/kiso/zu/marker'
import { contrastRatio } from '../../utilities/contrast'
import { classNames } from '../helpers/class-stops'
import { SURFACE, getContrast, tinted } from '../helpers/contrast'
import { collectPatternViolations, srcDir } from '../helpers/walk-source'

/**
 * Drift guard for the iro color ramp. Asserts every foreground rung clears
 * its contrast floor against its declared surface, in both light and dark modes,
 * resolved straight from Tailwind's theme.
 *
 * Floors: 4.5:1 for text (WCAG 1.4.3), 3:1 for the graphical marker (1.4.11).
 */

const TEXT_AA = 4.5

const NON_TEXT_AA = 3

const { segment } = tabs

describe('iro ramp contrast', () => {
	it('reproduces the documented green-600-on-white ratio (helper sanity)', () => {
		// green-600 on white measures 3.21:1.
		expect(getContrast('text-green-600', SURFACE.light)).toBeCloseTo(3.21, 1)
	})

	describe('onSurface clears text AA on the page surface', () => {
		it.each(colors)('%s', (color) => {
			const [light, dark] = onSurface[color]

			expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(TEXT_AA)

			expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(TEXT_AA)
		})
	})

	it('strong (max-emphasis neutral) clears text AA', () => {
		const [light, dark] = strong

		expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(TEXT_AA)

		expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(TEXT_AA)
	})

	it('gives muted prose inside a glass parent the strong ink', () => {
		const [light, dark] = strong

		expect(iro.on.glass).toEqual([
			`group-data-glass/glass:${light}`,
			`dark:group-data-glass/glass:${dark.replace('dark:', '')}`,
		])
	})

	describe('marker clears non-text 3:1 on the page surface', () => {
		it.each(colors)('%s', (color) => {
			const [light = '', dark = ''] = marker[color]

			expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(NON_TEXT_AA)

			expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(NON_TEXT_AA)
		})
	})
})

/**
 * The same drift guard for the palette of iro (`iro/palette.ts`). Button reads
 * each variant and color of it, so the test measures each entry through
 * Button. The text of the soft,
 * outline, and plain variants sits on the 15% soft fill or on the page, and the
 * text of the bare variant sits on the page.
 */
describe('chromatic palette contrast', () => {
	const hues = [...colors, ...extendedColors]

	/** The classes of a Button in a variant and a color. */
	function resolve(
		variant: 'solid' | 'soft' | 'outline' | 'plain' | 'bare',
		color: string,
	): string[] {
		return button({ variant, color: color as PaletteColor }).base.split(' ')
	}

	/** The text classes of a resolved Button with no state prefix: its light and its dark class. */
	function ink(list: string[]): { light: string; dark: string } {
		const light = list.find((name) => name.startsWith('text-'))

		const dark = list.find((name) => name.startsWith('dark:text-'))

		if (light === undefined || dark === undefined)
			throw new Error(`no [light, dark] text pair in: ${list.join(' ')}`)

		return { light, dark }
	}

	describe.each(['soft', 'outline', 'plain'] as const)(
		'%s text clears text AA on the soft fill and the page',
		(variant) => {
			it.each(hues)('%s', (color) => {
				const { light, dark } = ink(resolve(variant, color))

				const wash = resolve('soft', color)
					.filter((name) => name.startsWith('bg-'))
					.join(' ')

				expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(TEXT_AA)

				expect(getContrast(light, tinted(wash, SURFACE.light))).toBeGreaterThanOrEqual(TEXT_AA)

				expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(TEXT_AA)

				expect(getContrast(dark, tinted(wash, SURFACE.dark))).toBeGreaterThanOrEqual(TEXT_AA)
			})
		},
	)

	/**
	 * The ink of a hovered Button, as the cascade gives it. A hover text class
	 * with no `dark:` prefix applies in both modes, and it wins over the dark
	 * ink at rest, because the hover selector is more specific. Thus in dark the
	 * dark hover class wins, then the light hover class, then the dark ink at rest.
	 */
	function hoveredInk(list: string[]): { light: string; dark: string } {
		const rest = ink(list)

		const light = list.find((name) => !name.startsWith('dark:') && name.includes('hover:text-'))

		const dark = list.find((name) => name.startsWith('dark:') && name.includes('hover:text-'))

		return { light: light ?? rest.light, dark: dark ?? light ?? rest.dark }
	}

	describe.each(['soft', 'outline', 'plain'] as const)(
		'%s text clears text AA on its hover wash',
		(variant) => {
			it.each(hues)('%s', (color) => {
				const list = resolve(variant, color)

				const wash = list.find((name) => name.includes('hover:bg-'))

				if (wash === undefined) throw new Error(`no hover wash in: ${list.join(' ')}`)

				const { light, dark } = hoveredInk(list)

				expect(getContrast(light, tinted(wash, SURFACE.light))).toBeGreaterThanOrEqual(TEXT_AA)

				expect(getContrast(dark, tinted(wash, SURFACE.dark))).toBeGreaterThanOrEqual(TEXT_AA)
			})
		},
	)

	// One rule for each hue, not a shade for each hue that misses AA: soft,
	// outline, and plain text is 800 in light and 400 in dark.
	describe.each(['soft', 'outline', 'plain'] as const)(
		'%s text is 800 in light and 400 in dark',
		(variant) => {
			it.each(hues)('%s', (color) => {
				const { light, dark } = ink(resolve(variant, color))

				expect(light).toBe(`text-${color}-800`)

				expect(dark).toBe(`dark:text-${color}-400`)
			})
		},
	)

	// The text of a hovered soft Button stays 800 in light and steps to 300 in
	// dark. The soft hover has no light text class, because that class would
	// also win in dark.
	describe('soft text stays 800 in light and steps to 300 in dark on hover', () => {
		it.each(hues)('%s', (color) => {
			const { light, dark } = hoveredInk(resolve('soft', color))

			expect(light).toBe(`text-${color}-800`)

			expect(dark).toMatch(new RegExp(`^dark:.*hover:text-${color}-300$`))
		})
	})

	// A mark (`<Code>`, `<Kbd>`) on a solid fill keeps the text of the fill, and
	// has no fill of its own: an own fill moves toward the text or away from
	// it in each hue. Thus the text of the mark sits on the solid fill, and the
	// measure is that of the fill, at rest and on hover. Solid fills are opaque
	// and have no `dark:` class, so one measure covers both modes.
	describe('a mark on a solid fill has no fill and clears text AA on the solid fill', () => {
		it.each(hues)('%s', (color) => {
			const list = resolve('solid', color)

			for (const slot of ['code', 'kbd']) {
				expect(list).toContain(`**:data-[slot=${slot}]:text-current`)

				expect(list).toContain(`**:data-[slot=${slot}]:bg-transparent`)
			}

			const text = list.find((name) => name.startsWith('text-'))

			const fills = [
				list.find((name) => name.startsWith('bg-')),
				list.find((name) => name.includes('hover:bg-')),
			]

			if (text === undefined || fills.includes(undefined))
				throw new Error(`no fill and text in: ${list.join(' ')}`)

			for (const fill of fills as string[])
				expect(getContrast(text, tinted(fill, SURFACE.light))).toBeGreaterThanOrEqual(TEXT_AA)
		})
	})

	describe('bare text clears text AA on the page', () => {
		it.each(hues)('%s', (color) => {
			const { light, dark } = ink(resolve('bare', color))

			expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(TEXT_AA)

			expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(TEXT_AA)
		})
	})

	// One rule for each chromatic hue, not the lightest shade that clears AA in
	// each hue: bare text is 700 in light and 400 in dark, and 800 and 300 on
	// hover. Zinc is the `muted` rung, which has its own shades.
	describe('bare text is 700 and 400, and 800 and 300 on hover', () => {
		it.each(hues.filter((color) => color !== 'zinc'))('%s', (color) => {
			const list = resolve('bare', color)

			expect(ink(list)).toEqual({ light: `text-${color}-700`, dark: `dark:text-${color}-400` })

			const { light, dark } = hoveredInk(list)

			expect(light).toMatch(new RegExp(`^[^:].*hover:text-${color}-800$`))

			expect(dark).toMatch(new RegExp(`^dark:.*hover:text-${color}-300$`))
		})
	})
})

/**
 * A recipe's `[light, dark]` classes as a mode record; `mode()` returns
 * `string[]`, which loses the tuple. Exactly two entries, and it throws
 * otherwise: `mode()` flattens, so a pair carrying several classes per side
 * (`hannou.fg.disabled` is four) would otherwise read two light classes as
 * the pair and measure the wrong ground without failing.
 */
function byMode(classes: readonly string[]): { light: string; dark: string } {
	const [light, dark] = classes

	if (classes.length !== 2 || light === undefined || dark === undefined)
		throw new Error(`not a [light, dark] pair: ${classes.join(' ')}`)

	return { light, dark }
}

const MODES = ['light', 'dark'] as const

type Mode = (typeof MODES)[number]

const TINT = byMode(omote.bg.tint)

/** The composited ground `omote.bg.tint` paints over the page surface, per mode. */
const WASH = { light: tinted(TINT.light, SURFACE.light), dark: tinted(TINT.dark, SURFACE.dark) }

const HOVER = byMode(hannou.tint.base)

/**
 * The composited ground the interaction washes paint: `hannou.tint` (hover /
 * focus), `hannou.active` (the roved row), and the item group (`kumi/item`),
 * which bundles both.
 *
 * Kept apart from {@link WASH} rather than folded into it. The two agree in
 * light (both `zinc-950/5`) and part in dark, where `omote.bg.tint` is
 * `white/10` against these at `white/5`. A different ground is a different
 * measurement, and assuming they agree is the transcription this file refuses.
 */
const HOVER_WASH = {
	light: tinted(HOVER.light, SURFACE.light),
	dark: tinted(HOVER.dark, SURFACE.dark),
}

const SOFT_HOVER = byMode(kasane.softLayers.filter((className) => className.includes('hover:bg-')))

/**
 * The composited ground of a hovered soft control: the heavier of its two
 * washes, so the harder case in each mode.
 */
const SOFT_WASH = {
	light: tinted(SOFT_HOVER.light, SURFACE.light),
	dark: tinted(SOFT_HOVER.dark, SURFACE.dark),
}

/** The muted rung every consumer of that wash inks with. */
const MUTED = byMode(iro.on.wash.muted)

/**
 * A foreground class carrying a palette color, whatever utility and state
 * prefixes it wears (`dark:has-disabled:text-zinc-400`). Filters a recipe
 * fragment down to its inks, so a fragment mixing ink with layout
 * (a nav item carries `select-none`) is measured as declared rather
 * than transcribed. The hues come off `core/recipe`'s own lists: a fourth copy
 * of them here would silently stop matching a newly added color, and an ink
 * this filter drops is an ink the guard below never measures.
 */
const FOREGROUND = new RegExp(
	`(?:^|:)text-(?:(?:${[...colors, ...extendedColors].join('|')})-\\d{2,3}|white|black)\\b`,
)

/**
 * A recipe surface as the layer hands it over: the space-joined string a
 * resolved `defineRecipe` call returns, or the arbitrarily nested fragment
 * arrays a kata composes out of kiso tokens.
 */
type ClassTree = string | readonly ClassTree[]

/** The foreground classes of a set of recipe surfaces, split by the mode each paints in. */
function inksByMode(surfaces: readonly ClassTree[]): Record<Mode, string[]> {
	const inks = classNames(surfaces).filter((className) => FOREGROUND.test(className))

	return {
		light: inks.filter((className) => !className.startsWith('dark:')),
		dark: inks.filter((className) => className.startsWith('dark:')),
	}
}

/**
 * Every recipe that paints `omote.bg.tint`, against the surfaces whose ink
 * lands on that wash: read off the recipes themselves, not transcribed, so
 * what is measured is what a consumer actually paints.
 *
 * `surfaces: []` marks a recipe that hands the wash to content it doesn't ink,
 * so no ink of its own can be measured: `toolbar` hosts Buttons carrying their
 * own variant colors, and `box` surfaces the wash for arbitrary children
 * (`<Box bg="tint">`), the case the shared rung exists for, and the one no
 * static guard can reach.
 *
 * A file, not a token, keys this: the pairing is what needs registering, and
 * the completeness case below reconciles the list against the recipe tree, so
 * a new tint consumer can't ship without landing here first.
 *
 * The reconciliation is keyed on every spelling that reaches a wash, not on one
 * token: `bg.tint` for the opaque fill, and `hannou.tint` / `hannou.active` /
 * the item group for the interaction washes. Each entry names the ground its
 * inks land on, so the two grounds are measured apart where they differ.
 */
const TINT_CONSUMERS: readonly {
	file: string
	surfaces: readonly ClassTree[]
	/** The composited ground this file's inks sit on. @defaultValue WASH */
	ground?: typeof WASH
}[] = [
	// The `solid` row variant, inked by the row itself, `description`, and the
	// interactive `content` column.
	{
		file: 'recipes/kata/list.ts',
		surfaces: [
			list({ variant: 'solid' }).item,
			list({ interactive: true }).content,
			list().description,
		],
	},
	// The segment box, inked by its items.
	{ file: 'recipes/kata/tabs.ts', surfaces: [segment.item] },
	// The `solid` bar; items ink at `iro.text.default`, not at a muted rung.
	{ file: 'recipes/kata/nav.ts', surfaces: [nav.item({ affix: false }).button] },
	{ file: 'recipes/kata/toolbar.ts', surfaces: [] },
	{ file: 'recipes/kata/box.ts', surfaces: [] },
	// The skeleton bubble, which holds placeholders and no ink.
	{ file: 'recipes/kata/chat-transcript.ts', surfaces: [] },
	// The interaction washes. The item group grounds a hovered or focused row and
	// `hannou.active` a roved one; both sit a step darker than `bg.tint` in dark.
	{
		file: 'recipes/kata/menu.ts',
		surfaces: [menu.item().base, menu.item().description],
		ground: HOVER_WASH,
	},
	{
		file: 'recipes/kata/option.ts',
		surfaces: [option().base, option().description],
		ground: HOVER_WASH,
	},
	{
		file: 'recipes/kata/command-palette.ts',
		surfaces: [commandPalette.item().base, commandPalette.item().description],
		ground: HOVER_WASH,
	},
]

/**
 * The tint-wash foreground rule. `omote.bg.tint` is not the page surface: it
 * composites to `#f3f3f3` in light, where the ramp's `onSurface` rungs (tuned
 * for the page) lose AA (zinc 4.34:1, red 4.28:1, green 4.44:1 against a
 * 4.5:1 floor). `iro.on.wash.muted` is the rung that clears it, and this
 * block holds every recipe painting that wash to it, so the next kata that
 * grounds a page-surface ink on the tint fails here rather than in Chromium.
 *
 * Every ground and ink is read off the recipes, never transcribed: what is
 * asserted is what the recipes paint.
 */
describe('tint wash foreground contrast', () => {
	// One rung across every `kata/list` row variant rather than a `variant` ×
	// `interactive` compound, so it lands on the wash (`solid`) and on the page
	// surface (`separated` / `outline` / `plain`) and must clear AA on both.
	it.each(MODES)('the shared muted rung clears text AA in %s mode', (mode) => {
		expect(getContrast(MUTED[mode], WASH[mode])).toBeGreaterThanOrEqual(TEXT_AA)

		expect(getContrast(MUTED[mode], SURFACE[mode])).toBeGreaterThanOrEqual(TEXT_AA)
	})

	/**
	 * Reconciles the registry against the recipe tree, which is what makes this a
	 * rule and not a list. Comments are stripped so prose naming the token (this
	 * file's own subject) doesn't read as a consumer; `omote/bg.ts` declares the
	 * fill as `tint:` and so never matches. The `boundary` project owns source
	 * scans generally, but this one is only meaningful beside the registry it
	 * reconciles, so it stays here rather than splitting the pair across projects.
	 */
	it('registers every recipe that paints the wash', () => {
		const painted = collectPatternViolations({
			dir: join(srcDir, 'recipes'),
			patterns: [
				{ label: 'bg.tint', regex: /\bbg\.tint\b/g },
				{ label: 'hannou.tint', regex: /\bhannou\.tint\b/g },
				{ label: 'hannou.active', regex: /\bhannou\.active\b/g },
				{ label: 'item group', regex: /\bfrom '\.\.\/kumi\/item'/g },
			],
			stripComments: true,
		}).map((line) => line.split(' → ')[0])

		expect([...new Set(painted)].sort()).toEqual([...TINT_CONSUMERS.map(({ file }) => file)].sort())
	})

	// Only the consumers that declare an ink of their own; a `surfaces: []` entry
	// has nothing to measure and would assert `[] === []` in its name's stead.
	describe.each(TINT_CONSUMERS.filter(({ surfaces }) => surfaces.length > 0))(
		'$file',
		({ surfaces, ground = WASH }) => {
			const inks = inksByMode(surfaces)

			it.each(MODES)('grounds no ink below text AA on the wash in %s mode', (mode) => {
				const failing = inks[mode].flatMap((ink) => {
					const ratio = getContrast(ink, ground[mode])

					return ratio < TEXT_AA ? [`${ink} @ ${ratio.toFixed(2)}:1`] : []
				})

				expect(failing).toEqual([])
			})
		},
	)
})

/**
 * The `soft` control frame paints a wash of its own, not `bg.tint`. The text
 * and the placeholder of its field must clear text AA on its hovered wash.
 */
describe('soft control foreground contrast', () => {
	const inks = inksByMode([input({ variant: 'soft' }).field])

	it.each(MODES)('grounds no ink below text AA on the soft wash in %s mode', (mode) => {
		const failing = inks[mode].flatMap((ink) => {
			const ratio = getContrast(ink, SOFT_WASH[mode])

			return ratio < TEXT_AA ? [`${ink} @ ${ratio.toFixed(2)}:1`] : []
		})

		expect(inks[mode].length).toBeGreaterThan(0)

		expect(failing).toEqual([])
	})

	// A dark popover is lighter than the page, so it is the harder ground there.
	// The Wysiwyg draws its placeholder as the `::before` of its first block.
	it.each([
		['Input', input, /^dark:placeholder:text-/],
		['Wysiwyg', wysiwyg, /^dark:.*data-empty.*:before:text-/],
	] as const)(
		'clears text AA with the placeholder of a soft %s in a dark popover',
		(_name, k, ink) => {
			const placeholder = classNames([k({ variant: 'soft' }).field]).filter((name) =>
				ink.test(name),
			)

			expect(placeholder).toHaveLength(1)

			const popover = tinted(SOFT_HOVER.dark, tinted('bg-zinc-800', SURFACE.dark))

			expect(getContrast(placeholder[0] ?? '', popover)).toBeGreaterThanOrEqual(TEXT_AA)
		},
	)
})

/**
 * Segment archetype separation. The 1.4.3 floor for both of its inks is covered
 * by the tint-wash rule above; what is archetype-specific is the step between
 * them, which is what marks the current item: the selected ink sits on the
 * sliding pill, the resting ink on the track.
 */
describe('segment archetype contrast', () => {
	const indicator = byMode(segment.indicator)

	/** The sliding pill the selected item sits on. */
	const PILL = {
		light: tinted(indicator.light, SURFACE.light),
		dark: tinted(indicator.dark, SURFACE.dark),
	}

	/** The ink the selected item steps to; it steps up from the shared `MUTED` rung. */
	const SELECTED = byMode(hannou.fg.marked)

	const SEPARATION = 2

	it.each(MODES)('selected item clears text AA on the %s pill', (mode) => {
		// The selected ink is the `marked` rung of `hannou.fg`.
		expect(segment.item).toContain(hannou.fg.marked)

		expect(getContrast(SELECTED[mode], PILL[mode])).toBeGreaterThanOrEqual(TEXT_AA)
	})

	// Both inks read off the same ground, so the comparison is like-for-like:
	// clearing AA by darkening the resting item the rest of the way to the
	// selected ink would satisfy 1.4.3 and erase the distinction.
	it.each(MODES)('resting stays subordinate to selected in %s mode', (mode) => {
		expect(segment.item).toContain(MUTED[mode])

		expect(getContrast(SELECTED[mode], WASH[mode])).toBeGreaterThanOrEqual(
			SEPARATION * getContrast(MUTED[mode], WASH[mode]),
		)
	})
})

/**
 * The default fill of a Mark is an opaque ground of its own, so a muted label
 * on it takes the `on.mark` rung. The ground and the ink come off the recipes,
 * so a change to either is measured here. The rung is also the least emphatic
 * one that clears: the `muted` rung of the page misses on the fill.
 */
describe('Mark fill foreground contrast', () => {
	const GROUND = byMode(
		classNames([mark().base]).filter((className) => /^(?:dark:)?bg-zinc-\d+$/.test(className)),
	)

	const FILL = {
		light: tinted(GROUND.light, SURFACE.light),
		dark: tinted(GROUND.dark.replace('dark:', ''), SURFACE.dark),
	}

	const INK = byMode(iro.on.mark.muted)

	const PAGE_MUTED = byMode(onSurface.zinc)

	it.each(MODES)('muted rung clears text AA on the %s fill', (mode) => {
		expect(getContrast(INK[mode], FILL[mode])).toBeGreaterThanOrEqual(TEXT_AA)
	})

	it.each(MODES)('page muted rung misses text AA on the %s fill', (mode) => {
		expect(getContrast(PAGE_MUTED[mode], FILL[mode])).toBeLessThan(TEXT_AA)
	})

	it('inks the ChatList preview with the rung on the mark', () => {
		expect(chatListItem().preview).toEqual(expect.stringContaining(INK.light))

		expect(chatListItem().preview).toEqual(expect.stringContaining(INK.dark))
	})
})

/**
 * The message of a PdfViewer that failed to load, or that has no pages, sits
 * on the opaque gray of the viewport, not on the page surface. The ground and
 * the ink come off the recipe, so a change to either is measured here.
 */
describe('PdfViewer viewport message', () => {
	const ground = classNames([pdfViewer().viewport.pane]).filter((className) =>
		/^(?:dark:)?bg-zinc-\d+$/.test(className),
	)

	const ink = classNames([pdfViewer().viewport.page.empty]).filter((className) =>
		FOREGROUND.test(className),
	)

	const GROUND = byMode(ground)

	const INK = byMode(ink)

	it.each(MODES)('clears text AA on the %s viewport', (mode) => {
		const surface = tinted(GROUND[mode].replace('dark:', ''), SURFACE[mode])

		expect(getContrast(INK[mode], surface)).toBeGreaterThanOrEqual(TEXT_AA)
	})
})

/**
 * A Kanban column is a `Card` with the tint fill (`omote.bg.tint`), and the
 * empty message of a column sits on that fill. The Card takes the fill through
 * its `bg` prop, so the tint-wash registry above cannot see the pairing, and
 * this block measures it. A column that shows its empty message holds no card,
 * so it never takes the `data-over` fill.
 */
describe('Kanban empty column message', () => {
	const inks = inksByMode([kanban().column.empty])

	it.each(MODES)('clears text AA on the %s column fill', (mode) => {
		expect(inks[mode]).not.toEqual([])

		for (const ink of inks[mode])
			expect(getContrast(ink, WASH[mode]), ink).toBeGreaterThanOrEqual(TEXT_AA)
	})
})

/**
 * A Kanban column takes a heavier fill while a dragged card is over it
 * (`data-over`). The header of the column holds the ink of the consumer, such
 * as a count, and the ramp calls `on.wash.muted` legal on the tint fill. Thus
 * that rung must also clear text AA on the fill of the drop target.
 */
describe('Kanban drop target header ink', () => {
	const fills = byMode(
		classNames([kanban().column.base])
			.filter((className) => /^(?:dark:)?data-over:bg-/.test(className))
			.map((className) => className.replace('data-over:', '').replace('dark:', '')),
	)

	it.each(MODES)('clears text AA for the muted wash rung on the %s fill', (mode) => {
		const ground = tinted(fills[mode], SURFACE[mode])

		expect(getContrast(MUTED[mode], ground)).toBeGreaterThanOrEqual(TEXT_AA)
	})

	// The outline sits inside the edge of the column, over its fill, and the
	// page is the color next to it.
	const outlines = byMode(
		classNames([kanban().column.base])
			.filter((className) => /^(?:dark:)?data-over:outline-[a-z]+-?\d*\/\d+$/.test(className))
			.map((className) => className.replace('data-over:outline-', 'bg-').replace('dark:', '')),
	)

	it.each(MODES)('draws its outline at 3:1 against the %s page', (mode) => {
		const outline = tinted(outlines[mode], tinted(fills[mode], SURFACE[mode]))

		expect(contrastRatio(outline, SURFACE[mode])).toBeGreaterThanOrEqual(NON_TEXT_AA)
	})
})

/**
 * The validation message of a grid cell is white text on a solid red fill. The
 * fill is the surface of the text, so the test measures the text against each
 * fill of the recipe, in each mode.
 */
describe('Grid cell validation message', () => {
	const fills = classNames([grid.edit.error.base]).filter((className) =>
		/^(?:dark:)?bg-red-\d+$/.test(className),
	)

	it('clears text AA on each fill', () => {
		expect(fills).not.toEqual([])

		for (const fill of fills) {
			const surface = tinted(fill.replace('dark:', ''), SURFACE.light)

			expect(getContrast('text-white', surface), fill).toBeGreaterThanOrEqual(TEXT_AA)
		}
	})
})

/**
 * A checked RadioCard paints a wash of the accent color, and its title and its
 * description sit on that wash. So each ink of the card must clear text AA on
 * the wash of the checked card. The washes and the inks come off the recipe.
 */
describe('RadioCard checked card', () => {
	const washes = classNames([radioCard.root]).filter((className) => /checked:bg-/.test(className))

	const inks = inksByMode([radioCard.title, radioCard.description])

	it.each(MODES)('each ink clears text AA on the checked card in %s', (mode) => {
		const checked = washes
			.filter((className) => className.startsWith('dark:') === (mode === 'dark'))
			.reduce((ground, wash) => tinted(wash, ground), SURFACE[mode])

		expect(inks[mode]).not.toEqual([])

		for (const ink of inks[mode])
			expect(getContrast(ink, checked), ink).toBeGreaterThanOrEqual(TEXT_AA)
	})
})

/**
 * A keyboard reader reads the JsonTree row that has the focus, so each ink of
 * the row must clear text AA on every wash that the focused row paints, and on
 * the match wash of a focused search match over it. The washes and the inks
 * come off the recipe, so a focus wash that a change adds is measured here.
 */
describe('JsonTree focused row', () => {
	const TYPES: readonly JsonValueType[] = ['key', 'string', 'number', 'boolean', 'null']

	// A focus wash in any focus variant: `has-focus-visible:`, or the
	// `has-[>:focus-visible]:` of `sen.focus.within.row`.
	const washes = classNames([jsonTree().row]).filter((className) =>
		/focus-visible\]?:bg-/.test(className),
	)

	const MATCH = byMode(iro.match)

	const inks = inksByMode([
		jsonTree().toggle,
		jsonTree().index,
		jsonTree().punctuation,
		jsonTree().summary,
		...TYPES.map((type) => jsonTree({ type }).value),
	])

	describe.each(MODES)('in %s', (mode) => {
		const focused = washes
			.filter((className) => className.startsWith('dark:') === (mode === 'dark'))
			.reduce((ground, wash) => tinted(wash, ground), SURFACE[mode])

		it.each([
			['the focused row', focused],
			['a focused match', tinted(MATCH[mode], focused)],
		])('each ink clears text AA on %s', (_, surface) => {
			expect(inks[mode]).not.toEqual([])

			for (const ink of inks[mode])
				expect(getContrast(ink, surface), ink).toBeGreaterThanOrEqual(TEXT_AA)
		})
	})
})
