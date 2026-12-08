// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	AREA_FADE,
	BAR_GROW,
	LABEL_FADE,
	LINE_DRAW,
	POINT_POP,
	REFERENCE_RISE,
	SLICE_FADE,
	SLICE_SWEEP,
} from '../../modules/chart/engine/chart-motion'
import { ENTRY_PROPERTIES } from '../../modules/chart/engine/use-chart-entry'
import { k } from '../../recipes/kata/chart'

/** The CSS curve of each named ease of Framer Motion that a mark reveal takes. */
const CURVE: Record<string, string> = {
	easeOut: 'cubic-bezier(0,0,0.58,1)',
	easeInOut: 'cubic-bezier(0.42,0,0.58,1)',
}

type Timing = { duration: number; ease: string; delay?: number }

/** Each `<property>_<timing>` part of the `transition` class of `classes`. */
function transitionParts(classes: string | readonly string[]): string[][] {
	const list =
		typeof classes === 'string' ? classes.split(' ') : classes.flatMap((name) => name.split(' '))

	const transition = list.find((name) => name.includes(':[transition:'))

	const value = transition?.slice(transition.indexOf('[transition:') + 12, -1) ?? ''

	// A comma between two properties comes before a name, and a comma in a curve before a number.
	return value.split(/,(?=[a-z])/).map((part) => part.split('_'))
}

/** The property of each transition in the `transition` class of `classes`. */
function cssProperties(classes: string | readonly string[]): string[] {
	return transitionParts(classes).map(([property = '']) => property)
}

/** The timing of each property in the `transition` class of `classes`. */
function cssTimings(classes: string | readonly string[]): string[] {
	return transitionParts(classes).map(([, ...timing]) => timing.join(' '))
}

/** The CSS timing of a Motion timing: its duration, its curve, and its delay. */
function motionTiming({ duration, ease, delay }: Timing): string {
	const parts = [`${duration * 1000}ms`, CURVE[ease]]

	if (delay) parts.push(`${delay * 1000}ms`)

	return parts.join(' ')
}

describe('chart entry classes', () => {
	it.each([
		['barGrow', k.entry.barGrow.transition, BAR_GROW],
		['cellReveal', k.entry.cellReveal.transition, BAR_GROW],
		['lineDraw', k.entry.lineDraw, LINE_DRAW],
		['lineWipe', k.entry.lineWipe, LINE_DRAW],
		['areaFade', k.entry.areaFade, AREA_FADE],
		['pointPop', k.entry.pointPop, POINT_POP],
		['disc.pop', k.entry.disc.pop, { ...POINT_POP, delay: 0 }],
		['labelFade', k.entry.labelFade, LABEL_FADE.transition],
		['referenceRise', k.entry.referenceRise.transition, REFERENCE_RISE],
		['slice.sweep', k.entry.slice.sweep, SLICE_SWEEP],
		['slice.fade', k.entry.slice.fade, SLICE_FADE],
	] as const)('times the %s entry as its Motion reveal', (_, classes, timing) => {
		for (const css of cssTimings(classes)) expect(css).toBe(motionTiming(timing as Timing))
	})

	it('lists each property that an entry moves in ENTRY_PROPERTIES', () => {
		const transitions = [
			k.entry.barGrow.transition,
			k.entry.cellReveal.transition,
			k.entry.lineDraw,
			k.entry.lineWipe,
			k.entry.areaFade,
			k.entry.pointPop,
			k.entry.disc.pop,
			k.entry.labelFade,
			k.entry.referenceRise.transition,
			k.entry.slice.sweep,
			k.entry.slice.fade,
		]

		expect(new Set(transitions.flatMap(cssProperties))).toEqual(new Set(ENTRY_PROPERTIES))
	})
})
