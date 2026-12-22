import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../components/button'
import { Checkbox } from '../../components/checkbox'
import { Confirm } from '../../components/confirm'
import { Dialog, DialogBody, DialogPanel, DialogTitle } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel } from '../../components/drawer'
import { drawerFloor } from '../../components/drawer/drawer-floor'
import { FileUploadDrop } from '../../components/file-upload'
import { Link } from '../../components/link'
import { RadioCard, RadioGroup } from '../../components/radio'
import { Rating } from '../../components/rating'
import { Sheet, SheetBody, SheetPanel } from '../../components/sheet'
import { sheetFloor } from '../../components/sheet/sheet-floor'
import { getSlot, present, renderUI } from '../helpers'

/**
 * The focus rings in the body of a panel (real paint). The body scrolls, so it clips each paint past
 * its box. A ring outside a control at the edge of the body needs room there.
 */
describe('focus rings in a panel body (real browser)', () => {
	const noop = () => {}

	const controls = (
		<div className="space-y-4">
			<FileUploadDrop aria-label="Files" />
			<Checkbox aria-label="Email me" />
			<Rating aria-label="Score" defaultValue={2} />
			<div>
				<Link href="#terms">Terms</Link>
			</div>
			<RadioGroup aria-label="Plan" defaultValue="a">
				<RadioCard value="a" title="Starter" />
			</RadioGroup>
			<Button color="blue" className="w-full">
				Upload
			</Button>
		</div>
	)

	const panels: Record<string, { slot: string; render: (children: ReactNode) => ReactElement }> = {
		Dialog: {
			slot: 'dialog-body',
			render: (children) => (
				<Dialog open onOpenChange={noop}>
					<DialogPanel aria-label="Panel">
						<DialogBody>{children}</DialogBody>
					</DialogPanel>
				</Dialog>
			),
		},
		Drawer: {
			slot: 'drawer-body',
			render: (children) => (
				<Drawer open onOpenChange={noop}>
					<DrawerPanel aria-label="Panel">
						<DrawerBody>{children}</DrawerBody>
					</DrawerPanel>
				</Drawer>
			),
		},
		Sheet: {
			slot: 'sheet-body',
			render: (children) => (
				<Sheet open onOpenChange={noop}>
					<SheetPanel aria-label="Panel">
						<SheetBody>{children}</SheetBody>
					</SheetPanel>
				</Sheet>
			),
		},
		Confirm: {
			slot: 'confirm-body',
			render: (children) => (
				<Confirm open onOpenChange={noop} onConfirm={noop} title="Panel">
					{children}
				</Confirm>
			),
		},
	}

	/** Each element of `body` that paints a focus outline, and the box of that outline. */
	function rings(body: HTMLElement) {
		return [...body.querySelectorAll('*')].flatMap((element) => {
			const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(element)

			if (outlineStyle !== 'solid') return []

			const reach = Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset)

			const { left, top, right, bottom } = element.getBoundingClientRect()

			return [
				{
					reach,
					left: left - reach,
					top: top - reach,
					right: right + reach,
					bottom: bottom + reach,
				},
			]
		})
	}

	it.each(Object.entries(panels))(
		'keeps each ring inside the body of a %s',
		async (_name, { slot, render }) => {
			renderUI(render(controls))

			const body = getSlot(document.body, slot)

			const names = new Set<string>()

			for (let stop = 0; stop < 12; stop++) {
				await userEvent.tab()

				if (!body.contains(document.activeElement)) continue

				const box = body.getBoundingClientRect()

				const painted = rings(body)

				expect(painted).not.toEqual([])

				for (const ring of painted) {
					// The ring that the control has on a page.
					expect(ring.reach).toBe(4)

					expect(ring.left).toBeGreaterThanOrEqual(box.left)

					expect(ring.top).toBeGreaterThanOrEqual(box.top)

					expect(ring.right).toBeLessThanOrEqual(box.right)

					expect(ring.bottom).toBeLessThanOrEqual(box.bottom)
				}

				names.add(document.activeElement?.outerHTML ?? '')
			}

			// The file drop, the check box, the rating, the link, the radio card, and the button.
			expect(names.size).toBe(6)
		},
	)

	it('scrolls the whole ring of a control into view', async () => {
		renderUI(
			<Dialog open onOpenChange={noop}>
				<DialogPanel aria-label="Panel">
					<DialogBody style={{ height: 100 }}>
						{Array.from({ length: 12 }, (_, index) => `Row ${index + 1}`).map((row) => (
							<Button key={row} color="blue" className="w-full">
								{row}
							</Button>
						))}
					</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		const body = getSlot(document.body, 'dialog-body')

		const rows = [...body.querySelectorAll('button')]

		present(rows[0], 'row').focus()

		for (const key of [...Array(6).fill('{Tab}'), ...Array(4).fill('{Shift>}{Tab}{/Shift}')]) {
			await userEvent.keyboard(key)

			const box = body.getBoundingClientRect()

			const [ring] = rings(body)

			expect(ring?.top).toBeGreaterThanOrEqual(box.top)

			expect(ring?.bottom).toBeLessThanOrEqual(box.bottom)
		}

		expect(body.scrollTop).toBeGreaterThan(0)
	})

	it('lines the content of a body up with the title of the panel', () => {
		renderUI(
			<Dialog open onOpenChange={noop}>
				<DialogPanel>
					<DialogTitle>Title</DialogTitle>
					<DialogBody>
						<p data-slot="text">Text</p>
					</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		const text = getSlot(document.body, 'text').getBoundingClientRect()

		const title = getSlot(document.body, 'dialog-title').getBoundingClientRect()

		expect([text.left, text.right]).toEqual([title.left, title.right])
	})

	/** The bottom edge of the last slot of the panel `slot` at its floor, and of the panel. */
	function atFloor(slot: 'drawer' | 'sheet') {
		const panel = getSlot(document.body, slot)

		const { height } = panel.getBoundingClientRect()

		const floor =
			slot === 'drawer' ? drawerFloor(panel, height) : sheetFloor(panel, height, 'height')

		panel.style.height = `${floor}px`

		const footer = present(panel.querySelector('[data-panel-footer]'), 'footer')

		return {
			footer: footer.getBoundingClientRect().bottom,
			panel: panel.getBoundingClientRect().bottom,
		}
	}

	it.each([
		[
			'drawer',
			<Drawer key="drawer" open onOpenChange={noop}>
				<DrawerPanel aria-label="Panel" handle>
					<DrawerBody>{controls}</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		],
		[
			'sheet',
			<Sheet key="sheet" open onOpenChange={noop}>
				<SheetPanel aria-label="Panel" side="bottom" handle>
					<SheetBody>{controls}</SheetBody>
				</SheetPanel>
			</Sheet>,
		],
	] as const)('keeps the footer of a %s in the panel at its resize floor', (slot, ui) => {
		renderUI(ui)

		const { footer, panel } = atFloor(slot)

		// The client size of the body is a whole pixel.
		expect(footer).toBeLessThanOrEqual(panel + 0.5)
	})
})
