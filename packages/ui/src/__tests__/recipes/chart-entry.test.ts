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
import type { Timing } from '../helpers/entry-transition'
import {
	STAGGER,
	cssProperties,
	cssTimings,
	motionTiming,
	transitionParts,
} from '../helpers/entry-transition'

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
		['slice.fade', k.entry.slice.fade],
	] as const)('delays the %s entry by its --mark-delay', (_, classes) => {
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
