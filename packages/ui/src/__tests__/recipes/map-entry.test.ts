import { describe, expect, it } from 'vitest'
import { ENTRY_PROPERTIES } from '../../hooks/use-entry-window'
import { POINT_POP, REGION_FADE, ROUTE_DRAW } from '../../modules/map/engine/map-motion'
import { k } from '../../recipes/kata/map'
import type { Timing } from '../helpers/entry-transition'
import {
	STAGGER,
	cssProperties,
	cssTimings,
	motionTiming,
	transitionParts,
} from '../helpers/entry-transition'

describe('map entry classes', () => {
	it.each([
		['disc.pop', k.entry.disc.pop, POINT_POP],
		['line.draw', k.entry.line.draw, ROUTE_DRAW],
		['summary.fade', k.entry.summary.fade, POINT_POP],
		['geofence.wash', k.entry.geofence.wash, { ...REGION_FADE, delay: ROUTE_DRAW.duration }],
	] as const)('times the %s entry as its reveal', (_, classes, timing) => {
		for (const css of cssTimings(classes)) expect(css).toBe(motionTiming(timing as Timing))
	})

	it.each([
		['disc.pop', k.entry.disc.pop],
		['line.draw', k.entry.line.draw],
		['summary.fade', k.entry.summary.fade],
	] as const)('delays the %s entry by the delay that the mark gives', (_, classes) => {
		for (const [, ...timing] of transitionParts(classes)) expect(timing.at(-1)).toBe(STAGGER)
	})

	it('moves only the properties in ENTRY_PROPERTIES', () => {
		const transitions = [
			k.entry.disc.pop,
			k.entry.line.draw,
			k.entry.summary.fade,
			k.entry.geofence.wash,
		]

		for (const property of transitions.flatMap(cssProperties)) {
			expect(ENTRY_PROPERTIES).toContain(property)
		}
	})

	it('gates each transition and from state behind motion-safe (WCAG 2.3.3)', () => {
		const moves = Object.values(k.entry)
			.flatMap((entry) => Object.values(entry).flat())
			.flatMap((name) => name.split(' '))
			.filter((name) => name.includes('[transition:') || name.includes('starting:'))

		// The count is live, so the check below can fail.
		expect(moves.length).toBeGreaterThan(0)

		for (const name of moves) expect(name.startsWith('motion-safe:')).toBe(true)
	})
})
