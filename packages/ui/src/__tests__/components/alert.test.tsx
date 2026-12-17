import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AlertProps } from '../../components/alert'
import { Alert } from '../../components/alert'
import { Button } from '../../components/button'
import { Dialog, DialogPanel } from '../../components/dialog'
import { ControlSubmitLock } from '../../primitives/control/context'
import {
	bySlot,
	expectAnnouncement,
	fireEvent,
	flushAnnouncer,
	liveRegion,
	renderUI,
	screen,
	within,
} from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

describe('Alert', () => {
	it('renders the title in a div', () => {
		renderUI(<Alert severity="error" title="Payment failed" />)

		expect(screen.getByText('Payment failed').tagName).toBe('DIV')
	})

	it('gives a button in its actions the soft variant in its own color', () => {
		renderUI(
			<>
				<Alert severity="warning" title="Title" actions={<Button>Action</Button>} />
				<Button variant="soft" color="amber">
					Reference
				</Button>
			</>,
		)

		const action = screen.getByRole('button', { name: 'Action' })

		expect(action).toHaveAttribute('data-variant', 'soft')

		expect(action.className).toBe(screen.getByRole('button', { name: 'Reference' }).className)
	})

	it('gives a solid or soft button in a solid alert the color of the recipe, not inherit', () => {
		// `inherit` paints no fill, so a solid or soft action that took it had no fill and looked
		// plain. A variant with no fill keeps `inherit`, the text color of the solid alert.
		renderUI(
			<>
				<Alert
					variant="solid"
					severity="error"
					title="Title"
					actions={
						<>
							<Button variant="solid">Solid</Button>
							<Button variant="soft">Soft</Button>
							<Button variant="outline">Outline</Button>
						</>
					}
				/>
				<Button variant="solid">Solid reference</Button>
				<Button variant="soft">Soft reference</Button>
				<Button variant="outline" color="inherit">
					Outline reference
				</Button>
			</>,
		)

		for (const name of ['Solid', 'Soft', 'Outline']) {
			expect(screen.getByRole('button', { name }).className).toBe(
				screen.getByRole('button', { name: `${name} reference` }).className,
			)
		}
	})

	it('stops its button defaults at a portal that an action opens', () => {
		renderUI(
			<>
				<Alert
					severity="warning"
					title="Title"
					actions={
						<Dialog open onOpenChange={() => {}}>
							<DialogPanel>
								<Button>Confirm</Button>
							</DialogPanel>
						</Dialog>
					}
				/>
				<Button>Reference</Button>
			</>,
		)

		const confirm = screen.getByRole('button', { name: 'Confirm' })

		expect(confirm).toHaveAttribute('data-variant', 'solid')

		expect(confirm.className).toBe(screen.getByRole('button', { name: 'Reference' }).className)
	})

	it('gives its actions the defaults inside a portal of its own', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<Alert severity="warning" title="Title" actions={<Button>Action</Button>} />
				</DialogPanel>
			</Dialog>,
		)

		expect(screen.getByRole('button', { name: 'Action' })).toHaveAttribute('data-variant', 'soft')
	})

	it('lets an explicit color win over the color of the severity, as an explicit icon does', () => {
		renderUI(
			<>
				<Alert severity="error" color="blue" title="Severity" />
				<Alert color="blue" title="Reference" />
			</>,
		)

		const [withSeverity, reference] = Array.from(
			document.querySelectorAll<HTMLElement>('[data-slot="alert"]'),
		)

		expect(withSeverity?.className).toBe(reference?.className)

		// The severity keeps its role.
		expect(withSeverity).toHaveRole('alert')
	})

	it('keeps the variant and color that a button in its actions gives', () => {
		renderUI(
			<Alert
				color="amber"
				title="Title"
				actions={
					<Button variant="outline" color="zinc">
						Action
					</Button>
				}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Action' })).toHaveAttribute(
			'data-variant',
			'outline',
		)
	})

	it('wraps children in the body slot', () => {
		const { container } = renderUI(<Alert>plain text</Alert>)

		const body = bySlot(container, 'alert-body')

		expect(body).toBeInTheDocument()

		expect(body).toHaveTextContent('plain text')
	})

	it('renders no body slot for an empty child', () => {
		// The alert used to reconcile a slot trio against loose children by
		// sniffing each child's `displayName`. The title and description are props
		// alone now, so children are always the body and the sniffing is gone.
		const { container } = renderUI(<Alert title="Title">{null}</Alert>)

		expect(bySlot(container, 'alert-body')).not.toBeInTheDocument()
	})

	it('renders a 0 title and a 0 description in their slots, with the severity icon', () => {
		// `{title && …}` rendered a bare 0 outside the slot, and `Boolean(0)` dropped the icon.
		const { container } = renderUI(
			<>
				<Alert severity="error" title={0} />
				<Alert severity="error" title="Title reference" />
				<Alert description={0} />
				<Alert description="Description reference" />
			</>,
		)

		const [zeroTitle, , zeroDescription] = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="alert"]'),
		)

		expect(zeroTitle && within(zeroTitle).getByText('0').className).toBe(
			screen.getByText('Title reference').className,
		)

		expect(zeroTitle && bySlot(zeroTitle, 'icon')).toBeInTheDocument()

		expect(zeroDescription && within(zeroDescription).getByText('0').className).toBe(
			screen.getByText('Description reference').className,
		)
	})

	it.each([
		['an empty string', ''],
		['an empty array', []],
		['an array of only empty children', [false, '', [null, true]]],
	])('renders no body for %s, and keeps the close button centered', (_, empty) => {
		const { container } = renderUI(
			<>
				<Alert title="Saved" closable>
					{empty}
				</Alert>
				<Alert title="Reference" closable />
			</>,
		)

		const [subject, reference] = screen.getAllByRole('button', { name: 'Close' })

		expect(bySlot(container, 'alert-body')).not.toBeInTheDocument()

		expect(subject?.parentElement?.className).toBe(reference?.parentElement?.className)
	})

	it('shows the severity icon only with a title', () => {
		const { container, rerender } = renderUI(<Alert severity="error">Boom</Alert>)

		expect(bySlot(container, 'icon')).not.toBeInTheDocument()

		rerender(<Alert severity="error" title="Boom" />)

		expect(bySlot(container, 'icon')).toBeInTheDocument()
	})

	it('shows an explicit icon without a title', () => {
		const { container } = renderUI(
			<Alert severity="error" icon={<svg />}>
				Boom
			</Alert>,
		)

		expect(bySlot(container, 'icon')).toBeInTheDocument()
	})

	it('removes the severity icon for icon={false} and keeps the role', () => {
		const { container } = renderUI(<Alert severity="error" icon={false} title="Boom" />)

		expect(bySlot(container, 'icon')).not.toBeInTheDocument()

		expect(screen.getByRole('alert')).toHaveTextContent('Boom')
	})

	it('renders nothing for an alert that starts closed and has no way to open', () => {
		const { container } = renderUI(<Alert defaultOpen={false} title="Hidden" />)

		expect(container).toBeEmptyDOMElement()
	})

	it('keeps the open-state props off the root of a static alert', () => {
		const returnFocusTo = { current: null }

		const { container } = renderUI(
			<Alert defaultOpen onOpenChange={vi.fn()} returnFocusTo={returnFocusTo} title="Saved" />,
		)

		const root = bySlot(container, 'alert')

		for (const name of ['defaultopen', 'onopenchange', 'returnfocusto']) {
			expect(root).not.toHaveAttribute(name)
		}
	})

	it('stays closed when a closed alert stops being closable', () => {
		const { rerender } = renderUI(<Alert closable>content</Alert>)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		rerender(<Alert closable={false}>content</Alert>)

		expect(screen.queryByText('content')).not.toBeInTheDocument()
	})

	it('renders the frame, the severity icon, and the role of a static alert in the server markup', () => {
		const markup = serverMarkup(
			<Alert severity="error" title="Payment failed" description="Try another card." />,
		)

		const root = bySlot(markup, 'alert')

		expect(root).toHaveRole('alert')

		expect(root).toHaveTextContent('Payment failedTry another card.')

		expect(root?.querySelector('svg')).not.toBeNull()
	})

	it('dismisses when close button is clicked', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Alert closable onOpenChange={onOpenChange}>
				content
			</Alert>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('closes from its close button while a form submit locks the scope', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<ControlSubmitLock submitting>
				<Alert closable onOpenChange={onOpenChange}>
					content
				</Alert>
			</ControlSubmitLock>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('stays open when controlled open has no onOpenChange', () => {
		// The standard controlled contract: only a change to `open` hides the alert.
		renderUI(
			<Alert open closable>
				content
			</Alert>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(screen.getByText('content')).toBeInTheDocument()
	})

	/** A `Trigger` button, and a closable alert that returns the focus to it. */
	function Harness(props: AlertProps) {
		const triggerRef = useRef<HTMLButtonElement>(null)

		return (
			<>
				<button ref={triggerRef} type="button">
					Trigger
				</button>

				<Alert closable returnFocusTo={triggerRef} {...props}>
					content
				</Alert>
			</>
		)
	}

	it('moves focus to returnFocusTo when dismissed', () => {
		renderUI(<Harness />)

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		// The dismiss button unmounts with the alert; focus lands on the caller's
		// element rather than falling to <body>.
		expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Trigger' })).toHaveFocus()
	})

	it('keeps focus on the dismiss button when a controlled alert stays open', () => {
		renderUI(<Harness open />)

		const dismiss = screen.getByRole('button', { name: 'Close' })

		dismiss.focus()

		fireEvent.click(dismiss)

		// No `onOpenChange`, so the alert stays open, and focus stays on its button.
		expect(screen.getByText('content')).toBeInTheDocument()

		expect(dismiss).toHaveFocus()
	})

	it('moves focus to returnFocusTo when a controlled parent closes the alert', () => {
		function Controlled() {
			const [open, setOpen] = useState(true)

			return <Harness open={open} onOpenChange={setOpen} />
		}

		renderUI(<Controlled />)

		const dismiss = screen.getByRole('button', { name: 'Close' })

		dismiss.focus()

		fireEvent.click(dismiss)

		expect(screen.queryByText('content')).not.toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Trigger' })).toHaveFocus()
	})

	it('moves focus to returnFocusTo when the owner unmounts the alert on close', async () => {
		function Owner() {
			const triggerRef = useRef<HTMLButtonElement>(null)

			const [shown, setShown] = useState(true)

			return (
				<>
					<button ref={triggerRef} type="button">
						Trigger
					</button>

					{shown && (
						<Alert closable returnFocusTo={triggerRef} onOpenChange={setShown}>
							content
						</Alert>
					)}
				</>
			)
		}

		renderUI(<Owner />)

		const dismiss = screen.getByRole('button', { name: 'Close' })

		dismiss.focus()

		fireEvent.click(dismiss)

		expect(screen.queryByText('content')).not.toBeInTheDocument()

		// The focus goes back in a microtask after the commit.
		await Promise.resolve()

		expect(screen.getByRole('button', { name: 'Trigger' })).toHaveFocus()
	})

	it('keeps a focus that the owner moves as it unmounts the alert', async () => {
		function Owner() {
			const triggerRef = useRef<HTMLButtonElement>(null)

			const otherRef = useRef<HTMLButtonElement>(null)

			const [shown, setShown] = useState(true)

			return (
				<>
					<button ref={triggerRef} type="button">
						Trigger
					</button>

					<button ref={otherRef} type="button">
						Other
					</button>

					{shown && (
						<Alert
							closable
							returnFocusTo={triggerRef}
							onOpenChange={(open) => {
								setShown(open)

								otherRef.current?.focus()
							}}
						>
							content
						</Alert>
					)}
				</>
			)
		}

		renderUI(<Owner />)

		const dismiss = screen.getByRole('button', { name: 'Close' })

		dismiss.focus()

		fireEvent.click(dismiss)

		await Promise.resolve()

		expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus()
	})

	it('moves no focus when the owner closes the alert after it refused the press', async () => {
		function Refusing() {
			const [open, setOpen] = useState(true)

			return (
				<>
					<Harness open={open} onOpenChange={() => {}} />

					<button type="button" onClick={() => setOpen(false)}>
						Hide
					</button>
				</>
			)
		}

		renderUI(<Refusing />)

		const dismiss = screen.getByRole('button', { name: 'Close' })

		dismiss.focus()

		fireEvent.click(dismiss)

		expect(dismiss).toHaveFocus()

		// The refused press ends with its task.
		await Promise.resolve()

		const hide = screen.getByRole('button', { name: 'Hide' })

		hide.focus()

		fireEvent.click(hide)

		expect(screen.queryByText('content')).not.toBeInTheDocument()

		expect(hide).toHaveFocus()
	})

	describe('status announcement', () => {
		it('announces an info alert through the polite live region when it appears', async () => {
			const { rerender } = renderUI(
				<Alert severity="info" open={false}>
					Saved
				</Alert>,
			)

			// Wait past the announcer's first write, so that an announcement on mount
			// shows here.
			await flushAnnouncer()

			// Lazily created on first announce; absent means nothing was announced.
			expect(liveRegion()?.textContent ?? '').toBe('')

			rerender(
				<Alert severity="info" open>
					Saved
				</Alert>,
			)

			await expectAnnouncement('Saved')
		})

		it('stays silent for an alert already open on mount', async () => {
			renderUI(
				<Alert severity="success" open>
					Already here
				</Alert>,
			)

			// Wait past the announcer's first write, then confirm nothing was written.
			await flushAnnouncer()

			// Lazily created on first announce; absent means nothing was announced.
			expect(liveRegion()?.textContent ?? '').toBe('')
		})

		it('announces an alert that mounts open when the caller asks for it', async () => {
			renderUI(
				<Alert severity="success" announceOnMount>
					Saved
				</Alert>,
			)

			await expectAnnouncement('Saved')
		})

		it('keeps announceOnMount out of a warning alert, which announces on insertion', async () => {
			renderUI(
				<Alert severity="warning" announceOnMount>
					Storage is almost full
				</Alert>,
			)

			// Wait past the announcer's first write, then confirm nothing was written.
			await flushAnnouncer()

			expect(liveRegion()?.textContent ?? '').toBe('')
		})

		it('does not route warning/error through the announcer (role="alert" already announces)', async () => {
			const { rerender } = renderUI(
				<Alert severity="error" open={false}>
					Boom
				</Alert>,
			)

			rerender(
				<Alert severity="error" open>
					Boom
				</Alert>,
			)

			await flushAnnouncer()

			// Lazily created on first announce; absent means nothing was announced.
			expect(liveRegion()?.textContent ?? '').toBe('')
		})
	})
})
