import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Button } from '../../../components/button'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import type { FloatingPlacement } from '../../../primitives/floating/floating-middleware'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * An anchored panel holds to the edge of its trigger that its placement aligns
 * to. A pick in the panel can change the label of the trigger and close the
 * panel in one commit, as the month picker of a Calendar does. The exit keeps
 * the styles of the last open render, so the browser alone keeps the panel on
 * the trigger while the panel animates out. An offset from the left edge moved
 * a centered panel by half the growth of the trigger.
 */
describe('an anchored panel on a trigger that resizes as it closes (real floating engine)', () => {
	function Picker({ placement }: { placement: FloatingPlacement }) {
		const [open, setOpen] = useState(true)

		const [label, setLabel] = useState('June')

		return (
			<div style={{ display: 'flex', justifyContent: 'center' }}>
				<Popover placement={placement} open={open} onOpenChange={setOpen}>
					<PopoverTrigger>
						<Button>{label}</Button>
					</PopoverTrigger>

					<PopoverContent aria-label="Months">
						<button
							type="button"
							onClick={() => {
								setLabel('December of the next year')

								setOpen(false)
							}}
						>
							December
						</button>
					</PopoverContent>
				</Popover>
			</div>
		)
	}

	/**
	 * Picks the month, and gives the panel and the trigger during the exit. The
	 * pick goes through `fireEvent`, which commits in the same task, so the
	 * rects are read before the 150 ms exit can end. A read of a rect lays out
	 * the page, so the browser resolves `anchor()` for the new trigger first.
	 */
	async function pick(placement: FloatingPlacement) {
		renderUI(<Picker placement={placement} />)

		const panel = await screen.findByRole('dialog')

		// The first position pass anchors the panel.
		await waitFor(() => expect(panel.parentElement?.style.left).toContain('anchor('))

		fireEvent.click(screen.getByRole('button', { name: 'December' }))

		const trigger = screen.getByRole('button', { name: 'December of the next year' })

		expect(panel).toBeInTheDocument()

		return { panel: panel.getBoundingClientRect(), trigger: trigger.getBoundingClientRect() }
	}

	it('keeps a centered panel on the center of the trigger', async () => {
		const { panel, trigger } = await pick('bottom')

		expect(panel.left + panel.width / 2).toBeNear(trigger.left + trigger.width / 2, PIXEL)
	})

	it('keeps an end panel on the end edge of the trigger', async () => {
		const { panel, trigger } = await pick('bottom-end')

		expect(panel.right).toBeNear(trigger.right, PIXEL)
	})
})
