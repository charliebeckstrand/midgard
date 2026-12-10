import type { AxeResults } from 'axe-core'
import axeCore from 'axe-core'

/**
 * Real-browser axe runner scoped to the two geometry-dependent rules disabled
 * in the jsdom runner (helpers/axe.ts): `color-contrast` (WCAG 1.4.3 / 1.4.11)
 * and `target-size` (WCAG 2.5.8). With a real layout engine and the compiled
 * Tailwind utilities loaded, axe computes foreground/background color and
 * hit-target geometry. `runOnly` restricts the pass to these two rules.
 */
export function axeGeometry(node: Element | Document): Promise<AxeResults> {
	return axeCore.run(node, {
		runOnly: { type: 'rule', values: ['color-contrast', 'target-size'] },
	})
}
