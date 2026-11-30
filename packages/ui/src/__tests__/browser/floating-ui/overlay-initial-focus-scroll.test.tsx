import { useRef, useState } from 'react'
import { beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { Sheet, SheetBody, SheetPanel, SheetTitle } from '../../../components/sheet'
import { Grid, type GridColumn } from '../../../modules/grid'
import { act, renderUI, screen, waitFor, within } from '../../helpers'

/**
 * An overlay moves the focus to its dialog, or to its `initialFocus`, without a
 * scroll of the page. The dialog is the root of the overlay, which does not
 * move, and it is not a field, so no on-screen keyboard opens.
 *
 * On iOS, a focus that can scroll opens the keyboard, and Safari scrolls the
 * page under the overlay to show the field. The body lock does not stop this
 * scroll. The focus of a field with `preventScroll` does not move the page.
 * Chromium and the WebKit of Linux do not show the scroll, so each case reads
 * the options of each call to `focus` on the target.
 *
 * Rides the real floating engine: the jsdom mock of the focus manager moves
 * the focus only to `initialFocus`.
 */

let focus: MockInstance<HTMLElement['focus']>

beforeEach(() => {
	focus = vi.spyOn(HTMLElement.prototype, 'focus')
})

/** The options of each call to `focus` on `element`. */
function focusCalls(element: HTMLElement) {
	return focus.mock.contexts.flatMap((context, index) =>
		context === element ? [focus.mock.calls[index]?.[0]] : [],
	)
}

function expectNoScroll(element: HTMLElement) {
	const calls = focusCalls(element)

	expect(calls.length).toBeGreaterThan(0)

	for (const options of calls) expect(options).toMatchObject({ preventScroll: true })
}

type Row = { id: number; name: string; note: string }

const rows: Row[] = [
	{ id: 1, name: 'Alice', note: 'First' },
	{ id: 2, name: 'Bruno', note: 'Second' },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'note', title: 'Note', field: 'note', cell: (row) => row.note },
	{
		id: 'actions',
		actions: (row, { expand }) => (
			<button type="button" onClick={expand}>
				{`expand-${row.id}`}
			</button>
		),
	},
]

describe('overlay initial focus (real floating engine)', () => {
	it('focuses the dialog of a drawer and not its field, without a scroll', async () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Edit">
					<DrawerTitle>Edit</DrawerTitle>
					<DrawerBody>
						<Input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		const dialog = screen.getByRole('dialog', { name: 'Edit' })

		await waitFor(() => expect(dialog).toHaveFocus())

		expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus()

		expectNoScroll(dialog)
	})

	it('focuses the dialog of a sheet and not its field, without a scroll', async () => {
		renderUI(
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Edit">
					<SheetTitle>Edit</SheetTitle>
					<SheetBody>
						<Input aria-label="Name" />
					</SheetBody>
				</SheetPanel>
			</Sheet>,
		)

		const dialog = screen.getByRole('dialog', { name: 'Edit' })

		await waitFor(() => expect(dialog).toHaveFocus())

		expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus()

		expectNoScroll(dialog)
	})

	it('focuses the first field of a Grid row form without a scroll', async () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', onCommit: () => {} }}
			/>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'expand-2' }))

		const sheet = await screen.findByRole('dialog')

		const field = within(sheet).getByRole('textbox', { name: 'Name' })

		await waitFor(() => expect(field).toHaveFocus())

		expectNoScroll(field)
	})

	it('focuses the field of the cursor cell in a Grid row form without a scroll', async () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', onCommit: () => {} }}
			/>,
		)

		await userEvent.click(within(screen.getByRole('grid')).getByRole('gridcell', { name: 'First' }))

		await userEvent.keyboard('{Shift>}{Enter}{/Shift}')

		const sheet = await screen.findByRole('dialog')

		const field = within(sheet).getByRole('textbox', { name: 'Note' })

		await waitFor(() => expect(field).toHaveFocus())

		expectNoScroll(field)
	})

	it('focuses the dialog of a drawer and not its field after a touch', async () => {
		touch()

		renderUI(<EditDrawer />)

		const panel = screen.getByRole('dialog', { name: 'Edit' })

		await waitFor(() => expect(panel).toHaveFocus())

		expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus()

		expectNoScroll(panel)
	})

	it('draws no focus outline on the dialog that a touch focuses after a field', async () => {
		let open: () => void = () => {}

		function Harness() {
			const [isOpen, setOpen] = useState(false)

			open = () => setOpen(true)

			return (
				<>
					<Input aria-label="Page field" />
					<Drawer open={isOpen} onOpenChange={setOpen}>
						<DrawerPanel aria-label="Edit">
							<DrawerTitle>Edit</DrawerTitle>
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		renderUI(<Harness />)

		// Chromium shows the focus of a script on an element that is not a field
		// only when the last focus from a person did not come from the mouse. The
		// files of a page share that state, so a click in an earlier file made the
		// panel not match. A key press sets the state, and the touch after it still
		// opens the drawer as a touch.
		await userEvent.keyboard('{Shift}')

		// A tap on iOS does not move the focus out of the field, so the field still
		// has it when the drawer opens.
		screen.getByRole('textbox', { name: 'Page field' }).focus()

		touch()

		act(open)

		const panel = screen.getByRole('dialog', { name: 'Edit' })

		await waitFor(() => expect(panel).toHaveFocus())

		// A script focus after a field matches `:focus-visible`, but the focus
		// after a touch asks for no ring (`focusFromInput`).
		expect(panel.matches(':focus-visible')).toBe(false)

		expect(getComputedStyle(panel).outlineStyle).toBe('none')
	})

	// The drawer slides in, and a focus in it at the start of the slide makes
	// iOS scroll the page. After a touch, the dialog keeps the focus. A key
	// gives it to `initialFocus`.
	it.each([
		['dialog', touch, 'a touch'],
		['field', key, 'a key'],
	] as const)(
		'focuses the %s of a drawer with initialFocus after %s',
		async (target, input, _after) => {
			input()

			function WithInitialFocus() {
				const ref = useRef<HTMLInputElement>(null)

				return (
					<Drawer open onOpenChange={() => {}}>
						<DrawerPanel aria-label="Search" initialFocus={ref}>
							<DrawerTitle>Search</DrawerTitle>
							<DrawerBody>
								<Input ref={ref} aria-label="Query" />
							</DrawerBody>
						</DrawerPanel>
					</Drawer>
				)
			}

			renderUI(<WithInitialFocus />)

			const element =
				target === 'dialog'
					? screen.getByRole('dialog', { name: 'Search' })
					: screen.getByRole('textbox', { name: 'Query' })

			await waitFor(() => expect(element).toHaveFocus())

			expectNoScroll(element)
		},
	)
})

/** A key press on the page, as before the key that opens an overlay. */
function key() {
	document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
}

/** A press of a finger on the page, as before the tap that opens an overlay. */
function touch() {
	document.body.dispatchEvent(
		new PointerEvent('pointerdown', { pointerType: 'touch', isPrimary: true, bubbles: true }),
	)
}

function EditDrawer() {
	return (
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel aria-label="Edit">
				<DrawerTitle>Edit</DrawerTitle>
				<DrawerBody>
					<Input aria-label="Name" />
				</DrawerBody>
			</DrawerPanel>
		</Drawer>
	)
}
