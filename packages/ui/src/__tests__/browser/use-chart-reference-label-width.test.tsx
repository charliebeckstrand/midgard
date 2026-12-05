import { describe, expect, it } from 'vitest'
import type { ChartReferenceLine } from '../../modules/chart/engine/chart-reference'
import {
	bareValueParts,
	useReferenceLabelWidth,
} from '../../modules/chart/engine/use-chart-reference-label-width'
import { getSlot, renderUI, waitFor } from '../helpers'

/**
 * `useReferenceLabelWidth` measures each standing label that a rule can show.
 * A labeled value rule shows its value alone on a value axis that draws no
 * tick labels, so the hook measures that value too. In a font that the table
 * of text widths does not give, a text that the hook does not measure takes a
 * rough estimate.
 *
 * Rides the real browser because the claim is a computed one: jsdom has no
 * text layout.
 */
const format = (value: number) => String(value)

function Probe({ slot, line }: { slot: string; line: ChartReferenceLine & { value: number } }) {
	const { width, hostRef } = useReferenceLabelWidth([line], format)

	return (
		<div ref={hostRef} style={{ fontFamily: 'monospace' }}>
			<output data-slot={slot}>{width(bareValueParts(line, format))}</output>
		</div>
	)
}

const read = (container: HTMLElement, slot: string) => Number(getSlot(container, slot).textContent)

describe('useReferenceLabelWidth (real browser)', () => {
	it('measures the value alone of a labeled rule as the lead of an unlabeled rule', async () => {
		const { container } = renderUI(
			<>
				<Probe slot="labeled" line={{ value: 55, label: 'Target' }} />
				<Probe slot="unlabeled" line={{ value: 55 }} />
			</>,
		)

		// The value of the unlabeled rule is its lead, which the hook always
		// measured. The value alone of the labeled rule must measure the same.
		await waitFor(() => {
			const unlabeled = read(container, 'unlabeled')

			expect(unlabeled).toBeGreaterThan(0)

			expect(read(container, 'labeled')).toBe(unlabeled)
		})
	})
})
