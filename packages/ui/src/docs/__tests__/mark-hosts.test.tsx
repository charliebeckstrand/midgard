import model from 'virtual:docs/page/primitives/mark'
import { describe, expect, it } from 'vitest'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { markHosts } from '../pages/primitives/mark/components.tsx'

// The Mark page shows one of `markHosts` at a time, and the page smoke test
// renders only the first, so each host must show its mark here. A Switch
// gives its mark the slot of its thumb, and a Radio the slot of its disc.
const MARK = [
	'[data-slot="mark"]',
	'[data-slot="switch-thumb"]',
	'[data-slot="switch-choice-thumb"]',
	'[data-slot="radio-disc"]',
].join(', ')

describe('markHosts', () => {
	it('are the options of the picker of the page', () => {
		const options = model.sections[0]?.controls?.component?.options

		expect(options?.map(({ value }) => value)).toEqual(markHosts.map(({ name }) => name))
	})

	it.each(markHosts.map(({ name, component }) => [name, component] as const))(
		'shows the mark of the active item of %s',
		(_, Host) => {
			const { container } = renderUI(<Host />)

			expect(container.querySelector(MARK)).not.toBeNull()
		},
	)
})
