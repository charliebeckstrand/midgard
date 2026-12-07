// @vitest-environment jsdom
// `serverMarkup` parses the server markup into a DOM node.

import { describe, expect, it } from 'vitest'
import { serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { getSlot } from '../../__tests__/helpers/slot-queries.ts'
import type { DensityLevel } from '../../providers/density/context.ts'
import ContentByStep from '../pages/providers/density/content-by-step.tsx'

// The "Content by step" example reads the step in JS. Its DensityProvider
// opens the density context on the server too, so the prerender already shows
// the content of the level, and not the content of `md`.

const cases: [DensityLevel, string, boolean][] = [
	['loose', 'Total revenue', true],
	['snug', 'Revenue', true],
	['compact', 'Revenue', false],
]

describe('Content by step example', () => {
	it.each(cases)('renders the content of %s on the server', (density, label, icon) => {
		const markup = serverMarkup(<ContentByStep density={density} />)

		const chip = getSlot(markup, 'badge')

		expect(chip.textContent?.startsWith(`${label} `)).toBe(true)

		expect(chip.querySelector('svg') !== null).toBe(icon)
	})
})
