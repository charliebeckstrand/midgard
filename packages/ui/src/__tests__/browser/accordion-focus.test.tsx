import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '../../components/accordion'
import type { Mount } from '../../primitives/mount'
import { renderUI, screen } from '../helpers'

/** Waits for two frames, so that the browser has updated the rendering. */
const frames = () =>
	new Promise<void>((resolve) =>
		requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
	)

/**
 * A close or a disable that takes the focus from an accordion keeps the focus in
 * the accordion.
 *
 * Rides the real browser, because jsdom neither blurs an `inert` subtree nor a
 * disabled button. A browser does both when it updates the rendering, so the
 * focus falls to the body unless the accordion moves it first.
 */
describe('Accordion focus on a close or a disable (real browser)', () => {
	function Sections({ mount }: { mount: Mount }) {
		const [value, setValue] = useState<string | null>('a')

		return (
			<Accordion value={value} onValueChange={setValue} collapsible mount={mount}>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel>
						<button type="button" onClick={() => setValue(null)}>
							Done
						</button>
					</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b" disabled={value === 'b'}>
					<AccordionTrigger>Second</AccordionTrigger>
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="c">
					<AccordionTrigger>Third</AccordionTrigger>
					<AccordionPanel>C</AccordionPanel>
				</AccordionItem>
			</Accordion>
		)
	}

	it.each<Mount>(['active', 'always'])(
		'gives the focus to the header button when a button in the panel closes it (mount="%s")',
		async (mount) => {
			renderUI(<Sections mount={mount} />)

			await userEvent.click(screen.getByRole('button', { name: 'Done' }))

			await frames()

			expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
		},
	)

	it('gives the focus to the next enabled header when the focused header turns disabled', async () => {
		renderUI(<Sections mount="active" />)

		// The item of the second header disables itself once it opens.
		await userEvent.click(screen.getByRole('button', { name: 'Second' }))

		await frames()

		expect(screen.getByRole('button', { name: 'Third' })).toHaveFocus()
	})
})
