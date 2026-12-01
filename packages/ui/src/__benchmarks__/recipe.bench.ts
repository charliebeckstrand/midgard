// @vitest-environment node

import clsx from 'clsx'
import { cn } from '../core/cn'
import { defineKata } from '../core/recipe/engine/kata'
import { defineRecipe } from '../core/recipe/engine/recipe'
import { k as button } from '../recipes/kata/button'
import { twMerge } from '../utilities/tw-merge'
import { compareBenches } from './compare'

/**
 * The style resolution every component render pays, benched with no DOM and no
 * React. A recipe call and a `cn` merge run once per styled element (the most
 * frequently executed code in the package by orders of magnitude) so a
 * constant-factor change here moves every mount number in every other bench,
 * and none of those can isolate it.
 *
 * Three costs are separated because they behave differently. A **memo hit** is
 * what a render normally pays: a kata joins the value of each prop name into a
 * string, then reads a Map, so it scales with the *axis count* of the kata, not
 * with its class payload. A **memo miss** composes the class list and runs
 * it through `clsx` + `tailwind-merge`, which is one to two orders of magnitude
 * dearer and scales with the payload. **`cn`** is the merge a call site adds on
 * top of the recipe's output, once per element, every render: memoized on its
 * arguments in its own right (`core/cn.ts`), so these bars read its hit path;
 * the bars that first justified that memo are one rung down in the diff that
 * added it, not here.
 *
 * `Button` stands in for a real kata throughout: three axes, an eight-color
 * palette, four compound rules, and a base of a dozen classes.
 */

// The five class sets a mid-sized component merges per element: the recipe's
// output, a layout class, a state class, a caller override.
const CALLER = 'w-full shrink-0'

const STATE = 'data-[pending]:opacity-50'

const OVERRIDE = 'px-6 text-sm'

compareBenches('recipe · call (memo hit, the render path)', (bench) => {
	// What a mounted component actually runs per element. No props is the
	// commonest call. A kata joins the value of each prop name, from the props or
	// the defaults, on every call, so no call skips the join.
	bench('button · defaults (no props)', () => {
		button()
	})

	bench('button · one axis set', () => {
		button({ color: 'blue' })
	})

	bench('button · both axes set', () => {
		button({ variant: 'outline', color: 'blue' })
	})
})

compareBenches('recipe · memo hit vs miss (same recipe, same payload)', (bench) => {
	// One recipe whose single axis carries more values than the memo's 1,024-entry
	// cap, called two ways: a fixed value that always hits, and a cycling value
	// that never does (and pays the cap's clear every 1,024th call). Same recipe
	// and same class payload on both bars, so the ratio is exactly what the memo
	// buys. Synthetic because no real kata declares enough combinations to defeat
	// the memo: the point is the cost of the branch, not that a component takes
	// it.
	const WIDE = 2_048

	const wide = defineRecipe({
		base: 'relative isolate inline-flex w-fit shrink-0 font-semibold',
		slot: Object.fromEntries(
			Array.from({ length: WIDE }, (_, index) => [`v${index}`, `px-${index % 12} py-2`]),
		),
		defaults: { slot: 'v0' },
	})

	// The axis is built from `Object.fromEntries`, so its type carries an index
	// signature. The variant types of the engine do not widen it into a variant
	// union (see `engine/types.ts`). A kata always
	// declares its values as literals; only a generated axis like this one needs
	// the call signature spelled out.
	const call = wide as unknown as (props: { slot: string }) => string

	let index = 0

	bench('fixed value · every call a hit', () => {
		call({ slot: 'v7' })
	})

	bench('cycling value · every call a miss', () => {
		index = (index + 1) % WIDE

		call({ slot: `v${index}` })
	})
})

compareBenches('recipe · compose (twMerge ∘ clsx, what a miss runs)', (bench) => {
	// The merge itself, without the key join or the Map write, over two payload
	// sizes: a leaf's handful of classes against the fifty-odd a real kata's
	// base + variant resolves to. `tailwind-merge` scans every class for
	// conflicts, so this scales with the payload, which is why the memo above
	// matters more for a heavy kata than for a light one.
	const config = button.config.slots.base

	const light = ['inline-flex', 'p-2', 'rounded-md']

	const heavy = [config.base, config.variants.variant?.outline]

	bench('3 classes', () => {
		twMerge(clsx(light))
	})

	bench('button base + variant', () => {
		twMerge(clsx(heavy))
	})
})

compareBenches('recipe · cn (once per element per render)', (bench) => {
	// Every rung is a real call shape at its memo hit: the steady state of a
	// mounted tree, where the arguments are the same objects render after render:
	// a leaf with nothing but the recipe, a leaf with a caller override, a
	// composite folding in state and layout.
	const recipeOutput = button({ variant: 'solid', color: 'zinc' }).base

	bench('recipe output only', () => {
		cn(recipeOutput)
	})

	bench('recipe + caller className', () => {
		cn(recipeOutput, CALLER)
	})

	bench('recipe + state + layout + override (conflicting)', () => {
		cn(recipeOutput, STATE, CALLER, OVERRIDE)
	})

	// The conditional form a component writes when a flag drives a class. `clsx`
	// must walk and drop the falsy entries before the merge sees them.
	bench('conditional entries · half falsy', () => {
		cn(recipeOutput, false && STATE, CALLER, undefined, null, OVERRIDE)
	})
})

compareBenches('recipe · key join (scales with axis count, not payload)', (bench) => {
	// A kata hit joins one key part for each prop name of the kata, so its axis
	// count (plus every key its compound rules condition on) sets the floor for
	// every render that touches it. These three hold the class payload fixed and
	// vary only that count.
	const axis = { a: 'p-1', b: 'p-2', c: 'p-3' }

	// The axes are built from `Object.fromEntries`, so the call signature is
	// spelled out, as for the wide recipe above.
	const kataWith = (count: number) =>
		defineKata({
			base: 'inline-flex',
			...Object.fromEntries(Array.from({ length: count }, (_, index) => [`x${index}`, axis])),
			defaults: Object.fromEntries(Array.from({ length: count }, (_, index) => [`x${index}`, 'a'])),
		} as never) as unknown as (props?: Record<string, string>) => { base: string }

	for (const axes of [1, 4, 16]) {
		const kata = kataWith(axes)

		bench(`${axes} axes · memo hit`, () => {
			kata({ x0: 'b' })
		})
	}
})

compareBenches('recipe · defineRecipe (creation, once per module load)', (bench) => {
	// Every kata builds its recipes at import time: `defineKata` runs
	// `defineRecipe` one time for each slot, which expands the config, splices the
	// palette into the `variant` × `color` axes, and compiles the plan. The memo
	// of each recipe then fills lazily, on the first call of each key. A page that imports a hundred components pays this a
	// hundred times before it renders anything, so it is startup cost, not render
	// cost: measured against a bare recipe to separate the palette's share.
	const config = button.config.slots.base

	bench('bare (base + one axis)', () => {
		defineRecipe({ base: 'inline-flex', size: { sm: 'p-1', md: 'p-2' }, defaults: { size: 'md' } })
	})

	bench('button-shaped (2 axes + 8-color palette)', () => {
		defineRecipe({
			base: config.base,
			variant: config.variants.variant,
			color: config.variants.color,
			defaults: config.defaults,
		})
	})
})
