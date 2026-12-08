import { describe, expect, it } from 'vitest'
import { ENTRY_PROPERTIES } from '../../hooks/use-entry-window'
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

/** The delay of a mark in a stagger, which a bar gives as `--mark-delay`. */
const STAGGER = 'var(--mark-delay,0s)'

/** The timing of each property in the `transition` class of `classes`, with no stagger. */
function cssTimings(classes: string | readonly string[]): string[] {
	return transitionParts(classes).map(([, ...timing]) =>
		timing.filter((part) => part !== STAGGER).join(' '),
	)
}

/** The CSS timing of a Motion timing: its duration, its curve, and its delay. */
function motionTiming({ duration, ease, delay }: Timing): string {
	const parts = [`${duration * 1000}ms`, CURVE[ease]]

	if (delay) parts.push(`${delay * 1000}ms`)

	return parts.join(' ')
}

describe('chart entry classes', () => {
	it.each([
		['bar.grow', k.entry.bar.grow.transition, BAR_GROW],
		['cell.reveal', k.entry.cell.reveal.transition, BAR_GROW],
		['line.draw', k.entry.line.draw, LINE_DRAW],
		['line.wipe', k.entry.line.wipe, LINE_DRAW],
		['area.fade', k.entry.area.fade, AREA_FADE],
		['point.pop', k.entry.point.pop, POINT_POP],
		['disc.pop', k.entry.disc.pop, { ...POINT_POP, delay: 0 }],
		['label.fade', k.entry.label.fade, LABEL_FADE.transition],
		['reference.rise', k.entry.reference.rise.transition, REFERENCE_RISE],
		['slice.sweep', k.entry.slice.sweep, SLICE_SWEEP],
		['slice.fade', k.entry.slice.fade, SLICE_FADE],
	] as const)('times the %s entry as its Motion reveal', (_, classes, timing) => {
		for (const css of cssTimings(classes)) expect(css).toBe(motionTiming(timing as Timing))
	})

	it.each([
		['bar.grow', k.entry.bar.grow.transition],
		['cell.reveal', k.entry.cell.reveal.transition],
	] as const)('delays the %s entry by the stagger of the bar', (_, classes) => {
		for (const [, ...timing] of transitionParts(classes)) expect(timing.at(-1)).toBe(STAGGER)
	})

	it('lists each property that an entry moves in ENTRY_PROPERTIES', () => {
		const transitions = [
			k.entry.bar.grow.transition,
			k.entry.cell.reveal.transition,
			k.entry.line.draw,
			k.entry.line.wipe,
			k.entry.area.fade,
			k.entry.point.pop,
			k.entry.disc.pop,
			k.entry.label.fade,
			k.entry.reference.rise.transition,
			k.entry.slice.sweep,
			k.entry.slice.fade,
		]

		expect(new Set(transitions.flatMap(cssProperties))).toEqual(new Set(ENTRY_PROPERTIES))
	})
})
