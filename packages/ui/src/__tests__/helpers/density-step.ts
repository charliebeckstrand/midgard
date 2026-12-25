import type { DensityStep } from '../../core/density'
import { readRootDensity } from '../../core/density'
import { isDensityStep, slotStep } from '../../core/density/steps'

/**
 * Reads the density step that the stepped classes give `element`, from its
 * `data-density` scopes. jsdom loads no stylesheet, so a unit test reads the
 * scopes as the base rules of `core/density/utilities.ts` give them. The
 * nearest scope with a step wins, the element itself included. A control slot
 * between the element and that scope takes the slot step of it, and a slot in a
 * slot counts once. With no scope, the step on the root element applies, and
 * `md` with no step there. `browser/density-contract.test.tsx` checks this
 * function against the computed styles.
 */
export function readDensityStep(element: Element): DensityStep {
	const root = document.documentElement

	let inSlot = false

	for (let node: Element | null = element; node && node !== root; node = node.parentElement) {
		const value = node.getAttribute('data-density')

		if (value === 'slot') inSlot = true
		else if (isDensityStep(value)) return inSlot ? slotStep(value) : value
	}

	const step = readRootDensity(root)

	return inSlot ? slotStep(step) : step
}
