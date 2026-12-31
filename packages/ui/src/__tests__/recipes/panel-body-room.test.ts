// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { densitySteps } from '../../core/density/steps'
import { dan } from '../../recipes/kiso/dan'
import { findSteps, findStop } from '../helpers/class-stops'

// Panel body room invariant.
//
// The body of a panel pads its content, so the content has room for its focus
// rings. A drawer body and a sheet body take the inset of the panel as a margin,
// less that room. The content thus stands at the inset at each step. If the
// inset, the room, or a margin changes alone, the case fails and names the step.

const { panel } = dan.space

/** The stepped margin of a class that has a variant before it. */
const margin = (name: string) => [name.slice(name.lastIndexOf(':') + 1)]

describe('Panel body room', () => {
	const inset = findSteps([panel.x], 'density-px-')

	const room = { side: findStop([panel.room], 'px-'), block: findStop([panel.room], 'py-') }

	it.each([
		['a side', room.side, findSteps([panel.mx], 'density-mx-')],
		['the top of a drawer', room.block, findSteps(margin(panel.first.drawer), 'density-mt-')],
		['the top of a sheet', room.block, findSteps(margin(panel.first.sheet), 'density-mt-')],
		['the foot of a drawer', room.block, findSteps(margin(panel.last.drawer), 'density-mb-')],
		['the foot of a sheet', room.block, findSteps(margin(panel.last.sheet), 'density-mb-')],
	])('stands the content at the inset of the panel at %s', (_name, pad, margins) => {
		for (const step of densitySteps) {
			expect(Number(margins[step]) + pad, step).toBe(Number(inset[step]))
		}
	})

	it('takes back the inset at each side for a region as wide as the panel', () => {
		const bleed = findSteps([panel.bleed.mx], 'density-mx-')

		for (const step of densitySteps) {
			expect(Number(bleed[step]), step).toBe(-Number(inset[step]))
		}
	})

	it('leaves the slot gap above a header with a breadcrumb', () => {
		const top = findSteps([panel.top], 'density-pt-')

		const trail = findSteps(margin(panel.trail), 'density-mt-')

		const gap = findSteps([dan.gap.scale.lg], 'density-gap-')

		for (const step of densitySteps) {
			expect(Number(top[step]) + Number(trail[step]), step).toBe(Number(gap[step]))
		}
	})
})
