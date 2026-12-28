// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { DensityStep } from '../../core/density'
import { densitySteps } from '../../core/density'
import { geometry, lineHeight, spacingSteps } from '../../core/density/geometry'
import { slotStep, stepDown, valuesByStep } from '../../core/density/steps'
import { dan } from '../../recipes/kiso/dan'

/**
 * The ramps of `dan` are literal classes, because Tailwind reads each class
 * from its source. `core/density/geometry.ts` gives the formula of each
 * text-coupled ramp. These cases hold each literal to its formula, and they
 * check the identities of the model against the live ramps.
 */

/** The size of each name of the text scale, in px. */
const textScale: Record<string, number> = {
	'2xs': 10,
	xs: 12,
	sm: 14,
	base: 16,
	lg: 18,
	xl: 20,
	'2xl': 24,
	'3xl': 30,
	'4xl': 36,
	'5xl': 48,
}

/** The ramp at `path` in `dan`, such as `size.icon.base`. */
function rampAt(path: string): string {
	const value = path
		.split('.')
		.reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], dan)

	if (typeof value !== 'string') throw new Error(`No ramp at dan.${path}`)

	return value
}

/**
 * The px value of `ramp` at each step. A text ramp gives its font size. A ring
 * utility subtracts its 1 px ring. Each other ramp gives its spacing stop.
 */
function parsePx(ramp: string): Record<DensityStep, number> {
	const match = /density-([a-z-]+)-\[([^\]]+)\](?:\/\[--[a-z0-9-]+\])?$/.exec(ramp)

	if (!match) throw new Error(`Not a ramp: ${ramp}`)

	const [, utility, list] = match as unknown as [string, string, string]

	const values = valuesByStep(list)

	if (!values) throw new Error(`Not a list of three or five values: ${ramp}`)

	const px = (value: string) => {
		if (utility === 'text') return textScale[value] ?? Number.NaN

		const stop = Number(value) * 4

		return utility.endsWith('-ring') ? stop - 1 : stop
	}

	return Object.fromEntries(densitySteps.map((step) => [step, px(values[step])])) as Record<
		DensityStep,
		number
	>
}

describe('density geometry', () => {
	describe.each(Object.entries(geometry))('dan.%s', (path, formula) => {
		const ramp = rampAt(path)

		it.each(densitySteps)('renders the formula at %s', (step) => {
			expect(parsePx(ramp)[step]).toBe(formula(step))
		})
	})

	describe.each(densitySteps)('at %s', (step) => {
		const body = parsePx(dan.text.body)[step]

		const chip = parsePx(dan.text.chip)[step]

		const icon = parsePx(dan.size.icon.base)[step]

		const leading = lineHeight(step)

		it('centers the icon in the line box with a 2 px margin', () => {
			expect((leading - icon) / 2).toBe(2)
		})

		it('gives the line height of the text plus 8 px', () => {
			expect(leading).toBe(body + 8)

			expect(leading).toBe(chip + 8)
		})

		it('gives an icon-only button the height of a labeled button', () => {
			const square = icon + 2 * parsePx(dan.space.button.base)[step]

			const labeled = chip + 8 + 2 * parsePx(dan.space.button.label)[step]

			expect(square).toBe(labeled)
		})

		it('gives a control the height of a button', () => {
			const control = body + 8 + 2 * parsePx(dan.space.control.y)[step]

			const button = chip + 8 + 2 * parsePx(dan.space.button.label)[step]

			expect(control).toBe(button)
		})
	})
})

describe('spacing steps', () => {
	it.each([
		[
			[8, 12, 16],
			[4, 8, 12, 16, 20],
		],
		[
			[-12, -16, -20],
			[-8, -12, -16, -20, -24],
		],
		[
			[4, 8, 12],
			[2, 4, 8, 12, 18],
		],
		[
			[2, 4, 6],
			[1, 2, 4, 6, 10],
		],
		[
			[8, 16, 24],
			[4, 8, 16, 24, 36],
		],
	])('extends %j to %j', ([sm, md, lg], steps) => {
		expect(spacingSteps(sm as number, md as number, lg as number)).toStrictEqual(steps)
	})

	const scales = {
		'gap.scale': dan.gap.scale,
		'gap.x': dan.gap.x,
		'gap.y': dan.gap.y,
		'space.scale.p': dan.space.scale.p,
		'space.scale.px': dan.space.scale.px,
		'space.scale.py': dan.space.scale.py,
	}

	/** The plain value of each stop of the scale, in px: the value at `md`. */
	const plain = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const

	/** The factor of each density step: each step multiplies the plain value by one factor. */
	const factors = [0.5, 0.75, 1, 1.25, 1.5]

	/** The stops of a scale with a plain value: each stop but the `0` stop. */
	const valued = (scale: Record<string, string>) =>
		Object.fromEntries(Object.entries(scale).filter(([stop]) => stop !== '0'))

	describe.each(Object.entries(scales))('dan.%s', (_, scale) => {
		it('has a stop for each plain value', () => {
			expect(Object.keys(valued(scale))).toStrictEqual(Object.keys(plain))
		})

		it.each(Object.entries(plain))(
			'multiplies the %s stop by the factor of each step',
			(stop, md) => {
				const px = parsePx(scale[stop as keyof typeof plain])

				expect(densitySteps.map((step) => px[step])).toStrictEqual(
					factors.map((factor) => md * factor),
				)
			},
		)

		it.each(Object.entries(valued(scale)))('extends the %s stop by the rule', (_, ramp) => {
			const { sm, md, lg } = parsePx(ramp)

			expect(densitySteps.map((step) => parsePx(ramp)[step])).toStrictEqual(
				spacingSteps(sm, md, lg),
			)
		})
	})

	// One list for each stop: the padding scale and the axis forms of the gap
	// scale take the lists of the gap scale.
	it.each(Object.entries(scales))('gives dan.%s the lists of the gap scale', (_, scale) => {
		expect(Object.values(valued(scale)).map(parseValues)).toStrictEqual(
			Object.values(valued(dan.gap.scale)).map(parseValues),
		)
	})

	describe.each(['x', 'y'] as const)('dan.gap.touch.%s', (axis) => {
		it.each(Object.keys(plain) as (keyof typeof plain)[])(
			'fills the gap of the %s stop at each step',
			(stop) => {
				const gap = parsePx(dan.gap.scale[stop])

				const ramp = dan.gap.touch[axis][stop]

				expect(ramp).toMatch(
					new RegExp(`^density-set-\\[[^\\]]+\\]/\\[--touch-target-gap-${axis}\\]$`),
				)

				expect(parsePx(ramp)).toStrictEqual(gap)
			},
		)
	})
})

/**
 * Each ramp of `dan` and its path, such as `size.icon.base`. A string with more
 * than one stepped class gives each class, and each path takes the number of
 * its class, such as `size.icon.base#1`.
 */
function collectRamps(node: unknown, path: string[] = []): [string, string][] {
	// A token can list its classes, such as `[top, 'density-pe-[2,3,4,5,6]']`.
	if (Array.isArray(node) && node.every((entry) => typeof entry === 'string')) {
		return collectRamps(node.join(' '), path)
	}

	if (typeof node === 'string') {
		const classes = node
			.split(/\s+/)
			.filter((token) => /density-[a-z-]+-\[[^\]]+\](?:\/\[--[a-z0-9-]+\])?$/.test(token))

		return classes.map((token, index) => [
			classes.length > 1 ? `${path.join('.')}#${index}` : path.join('.'),
			token,
		])
	}

	if (node && typeof node === 'object' && !Array.isArray(node)) {
		return Object.entries(node).flatMap(([key, child]) => collectRamps(child, [...path, key]))
	}

	return []
}

/** The values of `ramp` at each step, as written. */
const parseValues = (ramp: string) =>
	(/\[([^\]]+)\](?:\/\[--[a-z0-9-]+\])?$/.exec(ramp)?.[1] ?? '').split(',')

/**
 * The ramps of the combinator between query chips. The combinator sits one step
 * below the chips, which sit one step below the scope, so each ramp is the ramp
 * of the Button or the chip at the slot step. No step is below `xs`, so `xs` and
 * `sm` share a value (`slotStep`).
 */
const slotRamps = {
	'text.combinator': dan.text.chip,
	'space.combinator.base': dan.space.button.base,
	'space.combinator.label': dan.space.button.label,
	'radius.combinator': dan.radius.button,
} as const

/**
 * The ramps that give one value to two or more steps:
 *
 *   - The sidebar width and its edge take the three container widths `2xs`,
 *     `xs`, and `sm`.
 *   - The avatar overlap takes two stops, so the overlap and the ring stay
 *     narrower than the space beside two initials.
 *   - The inline touch gaps of the tag row and of the query chips are for a
 *     row in a slot, so `xl` keeps the value of `lg`. The tag row also gives
 *     `xs` the value of `sm`.
 *   - The top padding of the sidebar layout header, and of the content with no
 *     header, in the drawer layout is 0 at each step. It is a ramp so that it
 *     is in the layer of the padding of the inline layout, and a breakpoint can
 *     switch the two.
 *   - The `0` stop of the spacing scale (`gap.scale` and `space.scale`) is 0 at
 *     each step, for the same reason: a breakpoint switches it with a stop of
 *     the scale.
 *   - The end padding of the actions cell of a grid, and the start padding of
 *     a subtitle above rows with pictures, are 0 in a phone row, so that `sm`
 *     can switch them to the padding of a cell.
 *   - The scale of a calendar is `sm` to `lg`. Its own ramps give `xs` the
 *     value of `sm` and `xl` the value of `lg`. Thus its static skeleton in an
 *     `xs` or `xl` scope has the box of the calendar, which renders at its
 *     inner step there (`useDensityScale`).
 *   - The room of a panel body for the focus rings of its content: a ring has
 *     one width at each step. It is a ramp so that the inset of the first and
 *     the last slot can replace it. The block padding of a body as wide as its
 *     panel keeps that room.
 */
const sharedRamps = new Set([
	'size.sidebar.width',
	'size.sidebar.edge',
	'space.avatar.overlap',
	'gap.touch.tags.x',
	'gap.touch.chips',
	'space.panel.room',
	'space.panel.bleed.py',
	'space.shell.top.none',
	'space.shell.headless.none',
	'space.scale.p.0',
	'space.cell.phone.start#0',
	'space.cell.phone.end#0',
	'space.scale.px.0',
	'space.scale.py.0',
	'gap.scale.0',
	'size.calendar.width',
	'size.calendar.touch',
	'size.calendar.row',
	'size.calendar.day',
	'size.calendar.cell',
	'space.calendar.header.bottom',
])

/**
 * The gap ramps of a toolbar group and their touch gaps. At each step, the gap
 * is the `xs` stop of the gap scale at the step below, and 0 at `xs`. Thus the
 * gap of a group is less than the toolbar gap at each step.
 */
const toolbarRamps = {
	'gap.toolbar.group': dan.gap.toolbar.group,
	'gap.touch.toolbar.group.x': dan.gap.touch.toolbar.group.x,
	'gap.touch.toolbar.group.y': dan.gap.touch.toolbar.group.y,
} as const

/**
 * The margin that holds the first child of a slot at the `md` slot gap. At each
 * step, it is the `md` gap less the gap of the step, so it goes through 0.
 */
const LEVEL_RAMP = 'space.panel.level'

/**
 * The gutter of a menu sheet: the inset of a panel, less the padding of a row and
 * the room of the body. It goes through 0. `menu-sheet-gutter.test.ts` holds it.
 */
const GUTTER_RAMP = 'space.menu.item.mx'

/** The stops of `ramp` at each step, in px, before a ring utility removes its ring. */
const parseStops = (ramp: string) => parseValues(ramp).map((value) => Number(value) * 4)

describe('every ramp of dan', () => {
	const ramps = collectRamps(dan)

	it('finds the ramps', () => {
		expect(ramps.length).toBeGreaterThan(100)
	})

	const own = ramps.filter(([path]) => !(path in slotRamps) && !sharedRamps.has(path))

	it.each(own)('gives dan.%s a distinct value at each step', (_, ramp) => {
		const values = parseValues(ramp)

		expect(values).toHaveLength(5)

		expect(new Set(values).size).toBe(5)
	})

	it.each(Object.entries(slotRamps))('reads dan.%s at the slot step', (path, source) => {
		const ramp = collectRamps(dan).find(([name]) => name === path)?.[1] ?? ''

		const values = parseValues(ramp)

		const sourceValues = parseValues(source)

		expect(densitySteps.map((step) => values[densitySteps.indexOf(step)])).toStrictEqual(
			densitySteps.map((step) => sourceValues[densitySteps.indexOf(slotStep(step))]),
		)
	})

	it.each(Object.entries(toolbarRamps))(
		'gives dan.%s the toolbar gap of the step below',
		(_, ramp) => {
			const gap = parseValues(dan.gap.scale.xs)

			expect(parseValues(ramp)).toStrictEqual(
				densitySteps.map((step) =>
					step === 'xs' ? '0' : gap[densitySteps.indexOf(stepDown(step))],
				),
			)
		},
	)

	it('gives dan.space.panel.level the md slot gap less the slot gap of the step', () => {
		const gap = parseStops(dan.gap.scale.lg)

		const { md } = parsePx(dan.gap.scale.lg)

		expect(parseStops(dan.space.panel.level)).toStrictEqual(gap.map((stop) => md - stop))
	})

	// Two rows of tags put the `xs` gap of the row and the `py-ring-1` pad of two
	// chips (3 px each) between their remove buttons. The touch gap of the row
	// caps the hit areas at that space, so the areas meet and do not overlap.
	it('gives dan.gap.touch.tags.y the space between two rows of tags', () => {
		const gap = parseValues(dan.gap.scale.xs)

		expect(parseValues(dan.gap.touch.tags.y).map(Number)).toStrictEqual(
			gap.map((value) => Number(value) + 1.5),
		)
	})

	// A ramp that does not follow the text keeps its three inner steps, and
	// `spacingSteps` gives its outer steps (`core/density/geometry.ts`). The rule
	// reads the stops, before a ring utility removes its ring.
	const spaced = own.filter(
		([path, ramp]) =>
			!(path in geometry) &&
			!(path in toolbarRamps) &&
			path !== LEVEL_RAMP &&
			path !== GUTTER_RAMP &&
			!/(?:^|:)density-text-/.test(ramp),
	)

	it.each(spaced)('extends dan.%s by the rule of its inner steps', (_, ramp) => {
		const stops = parseStops(ramp)

		const [, sm = 0, md = 0, lg = 0] = stops

		expect(stops).toStrictEqual(spacingSteps(sm, md, lg))
	})
})
