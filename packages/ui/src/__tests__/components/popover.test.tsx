import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '../../components/popover'
import {
	bySlot,
	fireEvent,
	present,
	readDensityStep,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

// PopoverContent renders through FloatingPortal, so the query reads the document.
const popoverContent = () => document.querySelector<HTMLElement>('[data-slot="popover-content"]')

describe('Popover', () => {
	it.each([true, false])('marks the content as glass when glass is %s', (glass) => {
		renderUI(
			<Popover defaultOpen>
				<PopoverTrigger>Open</PopoverTrigger>
				<PopoverContent glass={glass}>panel</PopoverContent>
			</Popover>,
		)

		const content = popoverContent()

		if (glass) {
			expect(content).toHaveAttribute('data-glass', '')

			expect(content).toHaveClass('group/glass')
		} else {
			expect(content).not.toHaveAttribute('data-glass')

			expect(content).not.toHaveClass('group/glass')
		}
	})

	it('renders a default button when PopoverTrigger has non-element children', () => {
		const { container } = renderUI(
			<Popover>
				<PopoverTrigger>Open</PopoverTrigger>
			</Popover>,
		)

		const trigger = bySlot(container, 'popover-trigger')

		expect(trigger?.tagName).toBe('BUTTON')

		expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')

		expect(trigger?.textContent).toBe('Open')
	})

	it('renders its own button around a Fragment child, and opens on a click', () => {
		const { container } = renderUI(
			<Popover>
				<PopoverTrigger>
					<>
						Open <span data-testid="icon" />
					</>
				</PopoverTrigger>
				<PopoverContent>panel</PopoverContent>
			</Popover>,
		)

		const trigger = bySlot(container, 'popover-trigger')

		expect(trigger?.tagName).toBe('BUTTON')

		expect(trigger).toBeCollapsed()

		expect(trigger).toContainElement(screen.getByTestId('icon'))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(trigger).toBeExpanded()

		expect(popoverContent()).not.toBeNull()
	})

	it('preserves the original child element on an element trigger', () => {
		const { container } = renderUI(
			<Popover>
				<PopoverTrigger>
					<button type="button" data-testid="manual-child">
						Open
					</button>
				</PopoverTrigger>
			</Popover>,
		)

		const trigger = bySlot(container, 'popover-trigger')

		expect(trigger).toHaveAttribute('data-testid', 'manual-child')
	})

	it('gives a host element child the anchor that the trigger props carry', () => {
		renderUI(
			<Popover>
				<PopoverTrigger data-slot="filters-trigger">
					<button type="button">Open</button>
				</PopoverTrigger>
			</Popover>,
		)

		expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute(
			'data-slot',
			'filters-trigger',
		)
	})

	it('keeps the anchor of a component child', () => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
			</Popover>,
		)

		expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('data-slot', 'button')
	})

	it('lets the className of the child win over the className of the trigger', () => {
		renderUI(
			<Popover>
				<PopoverTrigger className="p-1">
					<button type="button" className="p-2">
						Open
					</button>
				</PopoverTrigger>
			</Popover>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		expect(trigger).toHaveClass('p-2')

		expect(trigger).not.toHaveClass('p-1')
	})

	it('merges the floating ref with a ref already on the child', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(
			<Popover>
				<PopoverTrigger>
					<button ref={ref} type="button">
						Open
					</button>
				</PopoverTrigger>
			</Popover>,
		)

		// The consumer's ref still receives the node; it is composed with the
		// floating reference, not clobbered by it.
		expect(ref.current).toBe(bySlot(container, 'popover-trigger'))
	})
})

describe('Popover root', () => {
	it('renders a span root, which is valid in phrasing content', () => {
		const { container } = renderUI(
			<p>
				See the{' '}
				<Popover>
					<PopoverTrigger>note</PopoverTrigger>
				</Popover>
			</p>,
		)

		// A `<div>` inside a `<p>` is invalid HTML. The panel renders in a portal.
		expect(bySlot(container, 'popover')?.tagName).toBe('SPAN')
	})
})

describe('PopoverContent size scope', () => {
	// PopoverContent renders through FloatingPortal; query the document.
	const buttonInPopover = () => document.querySelector<HTMLElement>('[data-slot="button"]')

	it('gives descendant Buttons the PopoverContent size', () => {
		renderUI(
			<Popover open>
				<PopoverTrigger>
					<button type="button">Open</button>
				</PopoverTrigger>
				<PopoverContent size="sm">
					<Button>Save</Button>
				</PopoverContent>
			</Popover>,
		)

		expect(readDensityStep(present(buttonInPopover(), 'button'))).toBe('sm')
	})
})

describe('Popover open/close control', () => {
	it('omits content when controlled open=false', () => {
		renderUI(
			<Popover open={false} onOpenChange={() => {}}>
				<PopoverTrigger>
					<button type="button">Open</button>
				</PopoverTrigger>
				<PopoverContent>hidden</PopoverContent>
			</Popover>,
		)

		expect(popoverContent()).toBeNull()
	})

	it('opens uncontrolled from defaultOpen, with the trigger reflecting it', () => {
		renderUI(
			<Popover defaultOpen>
				<PopoverTrigger>
					<button type="button">Open</button>
				</PopoverTrigger>
				<PopoverContent>panel</PopoverContent>
			</Popover>,
		)

		// Uncontrolled: the panel starts open with no `open` prop, and the
		// disclosure's state reaches the trigger's aria-expanded.
		expect(popoverContent()).not.toBeNull()

		expect(document.querySelector('button')).toBeExpanded()
	})
})

describe('PopoverTrigger ignore subtree', () => {
	it('runs the handler of the child but not the toggle on a click in an ignored subtree', () => {
		const track = vi.fn()

		renderUI(
			<Popover>
				<PopoverTrigger>
					<button type="button" onClick={track}>
						Open <span data-popover-ignore>clear</span>
					</button>
				</PopoverTrigger>
				<PopoverContent>panel</PopoverContent>
			</Popover>,
		)

		fireEvent.click(screen.getByText('clear'))

		expect(track).toHaveBeenCalledTimes(1)

		expect(popoverContent()).toBeNull()
	})

	it('toggles a child trigger inside an ignored ancestor', () => {
		renderUI(
			<div data-popover-ignore>
				<Popover>
					<PopoverTrigger>
						<button type="button">Open</button>
					</PopoverTrigger>
					<PopoverContent>panel</PopoverContent>
				</Popover>
			</div>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(popoverContent()).not.toBeNull()
	})

	it('toggles its own button inside an ignored ancestor', () => {
		renderUI(
			<div data-popover-ignore>
				<Popover>
					<PopoverTrigger>Open</PopoverTrigger>
					<PopoverContent>panel</PopoverContent>
				</Popover>
			</div>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(popoverContent()).not.toBeNull()
	})
})

describe('Popover non-modal semantics', () => {
	it('exposes a labeled, non-modal dialog with no aria-modal', () => {
		renderUI(
			<Popover open>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details">Body</PopoverContent>
			</Popover>,
		)

		expect(popoverContent()).toHaveRole('dialog')

		expect(popoverContent()).toHaveAccessibleName('Details')

		// The defining attribute of a *modal* dialog is absent, so the rest of the
		// page stays in the accessibility tree and focus is not contained.
		expect(popoverContent()).not.toHaveAttribute('aria-modal')
	})

	it('exposes a single dialog wired to the trigger, with no role on the positioning wrapper', () => {
		renderUI(
			<Popover open>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details">Body</PopoverContent>
			</Popover>,
		)

		// The disclosure takes no role, so floating-ui's `useRole` is off; only the panel
		// itself carries `role="dialog"`, not the positioning wrapper.
		expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)

		const panel = popoverContent()

		expect(panel?.parentElement).not.toHaveAttribute('role')

		// The trigger's `aria-controls` resolves to the real panel id.
		const trigger = screen.getByRole('button', { name: 'Open' })

		expect(panel?.id).toBeTruthy()

		expect(trigger).toControl(panel)
	})

	// The trigger announces a dialog popup only when the panel is a dialog, and an
	// unlabeled panel is a generic surface.
	it.each([
		['an unlabeled panel', {}, null],
		['a labeled panel', { 'aria-label': 'Details' }, 'dialog'],
	])('sets aria-haspopup on the trigger to match %s', (_name, nameProps, haspopup) => {
		renderUI(
			<Popover>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent {...nameProps}>Body</PopoverContent>
			</Popover>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		expect(trigger.getAttribute('aria-haspopup')).toBe(haspopup)
	})

	it('does not trap focus inside the panel', async () => {
		const user = setupUser()

		renderUI(
			<Popover open>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent initialFocus aria-label="Details">
					<Button>Inside</Button>
				</PopoverContent>
			</Popover>,
		)

		// Focus starts on the panel (initialFocus); tabbing past its single control
		// leaves the panel, where a modal focus trap would keep focus inside.
		await user.tab()

		await user.tab()

		expect(popoverContent()).not.toContainElement(document.activeElement as HTMLElement)
	})
})

describe('PopoverClose', () => {
	it('renders the standard Close button, which closes an uncontrolled popover', async () => {
		const user = setupUser()

		const onOpenChange = vi.fn()

		renderUI(
			<Popover defaultOpen onOpenChange={onOpenChange}>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details">
					<PopoverClose />
				</PopoverContent>
			</Popover>,
		)

		const close = present(bySlot(document.body, 'popover-close'), 'close')

		expect(close).toHaveTextContent('Close')

		await user.click(close)

		expect(popoverContent()).toBeNull()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('closes on a click on its child, after the own onClick of the child', async () => {
		const user = setupUser()

		const calls: string[] = []

		const onOpenChange = vi.fn(() => calls.push('close'))

		renderUI(
			<Popover defaultOpen onOpenChange={onOpenChange}>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details">
					<PopoverClose>
						<Button onClick={() => calls.push('child')}>Done</Button>
					</PopoverClose>
				</PopoverContent>
			</Popover>,
		)

		await user.click(screen.getByRole('button', { name: 'Done' }))

		expect(popoverContent()).toBeNull()

		expect(calls).toEqual(['child', 'close'])
	})

	it('reports no change for a close of a popover that is already closed', async () => {
		const user = setupUser()

		const onOpenChange = vi.fn()

		renderUI(
			<Popover onOpenChange={onOpenChange}>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverClose>
					<Button>Dismiss</Button>
				</PopoverClose>
			</Popover>,
		)

		await user.click(screen.getByRole('button', { name: 'Dismiss' }))

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('returns focus to the trigger', async () => {
		const user = setupUser()

		renderUI(
			<Popover defaultOpen>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Details">
					<PopoverClose />
				</PopoverContent>
			</Popover>,
		)

		await user.click(present(bySlot(document.body, 'popover-close'), 'close'))

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open' }))
	})
})
