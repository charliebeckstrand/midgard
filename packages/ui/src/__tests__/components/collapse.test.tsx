import { describe, expect, it, vi } from 'vitest'
import type { CollapseTriggerProps } from '../../components/collapse'
import {
	Collapse,
	CollapseIndicator,
	CollapsePanel,
	CollapseTrigger,
	useCollapseContext,
} from '../../components/collapse'
import type { Mount } from '../../primitives/mount'
import { act, bySlot, fireEvent, getSlot, renderUI, screen, setupUser } from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

describe('Collapse', () => {
	it('renders panel when open', () => {
		renderUI(
			<Collapse defaultOpen>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Content</p>
				</CollapsePanel>
			</Collapse>,
		)

		expect(screen.getByText('Content')).toBeInTheDocument()
	})

	it.each([
		['animated', undefined],
		['not animated', false as const],
	])('keeps the %s open panel out of the landmarks, with no role and no name', (_name, animate) => {
		renderUI(
			<Collapse defaultOpen animate={animate}>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Content</p>
				</CollapsePanel>
			</Collapse>,
		)

		expect(screen.queryByRole('region')).not.toBeInTheDocument()

		const panel = bySlot(document.body, 'collapse-panel')

		expect(panel?.tagName).toBe('DIV')

		expect(panel).not.toHaveAttribute('aria-labelledby')
	})

	it.each(['fade', 'slide', false] as const)(
		'puts className on the inner body, and the other props on the panel, animate=%s',
		(animate) => {
			renderUI(
				<Collapse defaultOpen animate={animate}>
					<CollapseTrigger>Toggle</CollapseTrigger>
					<CollapsePanel className="pt-4" data-testid="panel">
						<p>Content</p>
					</CollapsePanel>
				</Collapse>,
			)

			const panel = bySlot(document.body, 'collapse-panel')

			const body = bySlot(document.body, 'collapse-body')

			expect(body).toHaveClass('pt-4')

			expect(body?.parentElement).toBe(panel)

			expect(panel).not.toHaveClass('pt-4')

			expect(panel).toHaveAttribute('data-testid', 'panel')
		},
	)

	// `data-slot` is admitted on JSX but not on a props object, so widen it.
	const triggered = (props: CollapseTriggerProps & { 'data-slot'?: string }) => (
		<Collapse>
			<CollapseTrigger {...props}>Toggle</CollapseTrigger>
			<CollapsePanel>
				<p>Content</p>
			</CollapsePanel>
		</Collapse>
	)

	it('draws a decorative indicator in the trigger, out of its accessible name', () => {
		renderUI(
			<Collapse>
				<CollapseTrigger>
					Toggle
					<CollapseIndicator />
				</CollapseTrigger>
				<CollapsePanel>Content</CollapsePanel>
			</Collapse>,
		)

		const trigger = screen.getByRole('button', { name: 'Toggle' })

		expect(trigger.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
	})

	it('keeps type="button" when a consumer supplies a type', () => {
		renderUI(triggered({ type: 'submit' }))

		// §3.9: a stray `type` must not turn the trigger into a submit button for
		// the form that encloses the collapse.
		expect(screen.getByText('Toggle')).toHaveAttribute('type', 'button')
	})

	it('stamps data-disabled on a disabled trigger', () => {
		const { unmount } = renderUI(triggered({ disabled: true }))

		expect(screen.getByText('Toggle')).toHaveAttribute('data-disabled')

		unmount()

		renderUI(triggered({}))

		expect(screen.getByText('Toggle')).not.toHaveAttribute('data-disabled')
	})

	it('renders with a custom data-slot', () => {
		// The anchor is renameable per §3.9.
		const { container } = renderUI(triggered({ 'data-slot': 'chat-tool-head' }))

		expect(bySlot(container, 'chat-tool-head')).toBeInTheDocument()

		expect(bySlot(container, 'collapse-trigger')).toBeNull()
	})

	it('toggles open state on trigger click', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Collapse onOpenChange={onOpenChange}>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Content</p>
				</CollapsePanel>
			</Collapse>,
		)

		fireEvent.click(screen.getByText('Toggle'))

		expect(onOpenChange).toHaveBeenCalledWith(true)
	})

	it('supports a controlled open state', () => {
		const { rerender } = renderUI(
			<Collapse open={false}>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Body</p>
				</CollapsePanel>
			</Collapse>,
		)

		rerender(
			<Collapse open={true}>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Body</p>
				</CollapsePanel>
			</Collapse>,
		)

		expect(screen.getByText('Body')).toBeInTheDocument()
	})

	it('renders without a built-in trigger when none is provided', () => {
		const { container } = renderUI(
			<Collapse defaultOpen>
				<p>Just body</p>
			</Collapse>,
		)

		expect(bySlot(container, 'collapse-trigger')).toBeNull()

		expect(screen.getByText('Just body')).toBeInTheDocument()
	})

	it.each(['slide', false] as const)('renders the open panel with animate=%s', (animate) => {
		const { container } = renderUI(
			<Collapse animate={animate} defaultOpen>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<p>Body</p>
				</CollapsePanel>
			</Collapse>,
		)

		expect(bySlot(container, 'collapse')).toBeInTheDocument()

		expect(screen.getByText('Body')).toBeInTheDocument()
	})

	describe('mount policy', () => {
		function Panel({ mount }: { mount?: Mount }) {
			return (
				<Collapse mount={mount}>
					<CollapseTrigger>Toggle</CollapseTrigger>
					<CollapsePanel>
						<input data-testid="field" defaultValue="" />
					</CollapsePanel>
				</Collapse>
			)
		}

		it('unmounts the closed panel by default, losing its state', async () => {
			const user = setupUser()

			renderUI(<Panel />)

			await user.click(screen.getByText('Toggle'))

			await user.type(screen.getByTestId('field'), 'typed')

			await user.click(screen.getByText('Toggle'))

			expect(screen.queryByTestId('field')).not.toBeInTheDocument()

			await user.click(screen.getByText('Toggle'))

			expect(screen.getByTestId<HTMLInputElement>('field').value).toBe('')
		})

		it('mount="lazy" defers the panel, then holds its state across a close', async () => {
			const user = setupUser()

			renderUI(<Panel mount="lazy" />)

			// Never opened, so never mounted.
			expect(screen.queryByTestId('field')).not.toBeInTheDocument()

			await user.click(screen.getByText('Toggle'))

			await user.type(screen.getByTestId('field'), 'typed')

			await user.click(screen.getByText('Toggle'))

			// Held, not unmounted, and hidden once the close animation lands.
			expect(screen.getByTestId('field')).toBeInTheDocument()

			expect(screen.getByTestId('field')).not.toBeVisible()

			await user.click(screen.getByText('Toggle'))

			expect(screen.getByTestId<HTMLInputElement>('field').value).toBe('typed')
		})

		// Outside `AnimatePresence`, the `m` element does not go `inert` as it
		// exits. The held panel sets it while it closes, so Tab cannot move focus
		// into it before it lands hidden.
		it('mount="lazy" makes the held panel inert while it closes, and not while it is open', async () => {
			const user = setupUser()

			renderUI(<Panel mount="lazy" />)

			await user.click(screen.getByText('Toggle'))

			const panel = getSlot(document.body, 'collapse-panel')

			expect(panel).not.toHaveAttribute('inert')

			await user.click(screen.getByText('Toggle'))

			expect(panel).toHaveAttribute('inert')

			// A reopen during the close clears it.
			await user.click(screen.getByText('Toggle'))

			expect(panel).not.toHaveAttribute('inert')
		})

		it('mount="always" mounts the panel closed and hidden from the start', () => {
			renderUI(<Panel mount="always" />)

			expect(screen.getByTestId('field')).toBeInTheDocument()

			expect(screen.getByTestId('field')).not.toBeVisible()
		})

		// The closed panel rests in a hidden Activity, which the server does not
		// render. The client names it no more than the server, so the two agree.
		it('mount="always" drops aria-controls from the closed trigger', () => {
			renderUI(<Panel mount="always" />)

			expect(screen.getByText('Toggle')).not.toHaveAttribute('aria-controls')
		})

		// The server renders nothing for a hidden Activity, so the closed panel is
		// not in the server markup, and a reference there has no target.
		it('mount="always" keeps aria-controls out of the server markup of the closed trigger', () => {
			const markup = serverMarkup(<Panel mount="always" />)

			expect(bySlot(markup, 'collapse-panel')).toBeNull()

			expect(getSlot(markup, 'collapse-trigger')).not.toHaveAttribute('aria-controls')
		})

		it('mount="always" hydrates with no mismatch, and the closed trigger names no panel after it', () => {
			const { onRecoverableError, consoleError } = hydrateServerRender(<Panel mount="always" />)

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(screen.getByText('Toggle')).not.toHaveAttribute('aria-controls')
		})

		it('mount="lazy" drops aria-controls from the closed trigger', async () => {
			const user = setupUser()

			renderUI(<Panel mount="lazy" />)

			await user.click(screen.getByText('Toggle'))

			await user.click(screen.getByText('Toggle'))

			// The held panel stays in the DOM, but `lazy` gives no presence guarantee.
			expect(screen.getByText('Toggle')).not.toHaveAttribute('aria-controls')
		})

		it('holds the panel without motion when animate is false', async () => {
			const user = setupUser()

			renderUI(
				<Collapse mount="always" animate={false}>
					<CollapseTrigger>Toggle</CollapseTrigger>
					<CollapsePanel>
						<input data-testid="field" defaultValue="" />
					</CollapsePanel>
				</Collapse>,
			)

			// No transition to wait on, so the hold applies on the toggle itself.
			expect(screen.getByTestId('field')).not.toBeVisible()

			await user.click(screen.getByText('Toggle'))

			expect(screen.getByTestId('field')).toBeVisible()
		})
	})
})

describe('useCollapseContext in trigger children', () => {
	function OpenLabel() {
		const { open } = useCollapseContext()

		return open ? 'Open!' : 'Closed'
	}

	it.for([
		['open=true to trigger children', true, 'Open!'],
		['open=false when collapsed', false, 'Closed'],
	] as const)('exposes %s', ([, defaultOpen, label]) => {
		renderUI(
			<Collapse defaultOpen={defaultOpen}>
				<CollapseTrigger>
					<OpenLabel />
				</CollapseTrigger>
				<CollapsePanel>Body</CollapsePanel>
			</Collapse>,
		)

		expect(screen.getByText(label)).toBeInTheDocument()
	})

	// A custom trigger spreads the context bag, so the bag carries the presence
	// rule: `aria-controls` names the panel only while the panel is in the DOM.
	it('names the panel in the aria-controls of a custom trigger only while it is open', async () => {
		function CustomTrigger() {
			const { triggerProps, toggle } = useCollapseContext()

			return (
				<button type="button" {...triggerProps} onClick={toggle}>
					Custom
				</button>
			)
		}

		const user = setupUser()

		renderUI(
			<Collapse>
				<CustomTrigger />
				<CollapsePanel>
					<p>Body</p>
				</CollapsePanel>
			</Collapse>,
		)

		expect(screen.getByText('Custom')).not.toHaveAttribute('aria-controls')

		await user.click(screen.getByText('Custom'))

		const controls = screen.getByText('Custom').getAttribute('aria-controls')

		expect(document.getElementById(controls as string)).toContainElement(screen.getByText('Body'))
	})

	// The toggle is the activation the trigger exists to perform, so a consumer
	// `preventDefault()` does not cancel it (CONVENTIONS.md §3.9).
	it('runs the user onClick first, and toggles when it prevents the default', () => {
		const calls: string[] = []

		renderUI(
			<Collapse onOpenChange={() => calls.push('change')}>
				<CollapseTrigger
					onClick={(event) => {
						calls.push('consumer')

						event.preventDefault()
					}}
				>
					Toggle
				</CollapseTrigger>
				<CollapsePanel>Body</CollapsePanel>
			</Collapse>,
		)

		fireEvent.click(screen.getByText('Toggle'))

		expect(calls).toEqual(['consumer', 'change'])

		expect(screen.getByText('Body')).toBeInTheDocument()
	})
})

// Driven on the held branch: the mock resolves a landing only on an animate-target
// change, never on a mount (`mocks/motion-react.ts`), and an `active` panel enters by
// mounting. Holding it animates between two targets in place, which the mock does see.
describe('Collapse onOpenComplete', () => {
	const collapse = (props: { open: boolean; onOpenComplete: () => void }) => (
		<Collapse mount="always" onOpenChange={() => {}} {...props}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel>Body</CollapsePanel>
		</Collapse>
	)

	const unanimated = (props: { open: boolean; onOpenComplete: () => void }) => (
		<Collapse animate={false} onOpenChange={() => {}} {...props}>
			<CollapsePanel>Body</CollapsePanel>
		</Collapse>
	)

	it('reports the landing once the panel is at its open height', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(collapse({ open: false, onOpenComplete }))

		expect(onOpenComplete).not.toHaveBeenCalled()

		rerender(collapse({ open: true, onOpenComplete }))

		expect(onOpenComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for the close, which lands on the same handler', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(collapse({ open: false, onOpenComplete }))

		rerender(collapse({ open: true, onOpenComplete }))

		rerender(collapse({ open: false, onOpenComplete }))

		// The exit target lands too; the definition gate takes the enter and drops it.
		expect(onOpenComplete).toHaveBeenCalledOnce()
	})

	it('reports the open immediately when animate is false', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(unanimated({ open: false, onOpenComplete }))

		rerender(unanimated({ open: true, onOpenComplete }))

		expect(onOpenComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for a panel that mounts already open', () => {
		const onOpenComplete = vi.fn()

		renderUI(unanimated({ open: true, onOpenComplete }))

		expect(onOpenComplete).not.toHaveBeenCalled()
	})
})

// The same held branch as above: the mock lands a change of the animate target.
describe('Collapse onCloseComplete', () => {
	const collapse = (props: { open: boolean; onCloseComplete: () => void }) => (
		<Collapse mount="always" onOpenChange={() => {}} {...props}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel>Body</CollapsePanel>
		</Collapse>
	)

	const unanimated = (props: { open: boolean; onCloseComplete: () => void }) => (
		<Collapse animate={false} onOpenChange={() => {}} {...props}>
			<CollapsePanel>Body</CollapsePanel>
		</Collapse>
	)

	it('reports the landing once the panel is at its closed height', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(collapse({ open: true, onCloseComplete }))

		expect(onCloseComplete).not.toHaveBeenCalled()

		rerender(collapse({ open: false, onCloseComplete }))

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for the open, which lands on the same handler', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(collapse({ open: false, onCloseComplete }))

		rerender(collapse({ open: true, onCloseComplete }))

		expect(onCloseComplete).not.toHaveBeenCalled()
	})

	it('reports the close immediately when animate is false', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(unanimated({ open: true, onCloseComplete }))

		rerender(unanimated({ open: false, onCloseComplete }))

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for a panel that mounts already closed', () => {
		const onCloseComplete = vi.fn()

		renderUI(unanimated({ open: false, onCloseComplete }))

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})

describe('Collapse focus on a close', () => {
	const disclosure = (open: boolean, mount: Mount, animate: false | undefined) => (
		<Collapse open={open} mount={mount} animate={animate}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel>
				<button type="button">Done</button>
			</CollapsePanel>
		</Collapse>
	)

	it.each<[Mount, false | undefined]>([
		['active', undefined],
		['always', undefined],
		['active', false],
		['always', false],
	])(
		'gives the focus to the trigger when the panel closes with the focus in it (mount="%s", animate=%s)',
		(mount, animate) => {
			const { rerender } = renderUI(disclosure(true, mount, animate))

			act(() => screen.getByRole('button', { name: 'Done' }).focus())

			rerender(disclosure(false, mount, animate))

			expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus()
		},
	)
	it('leaves a focus that an earlier field takes in the same render', () => {
		const page = (open: boolean) => (
			<>
				{/* The field takes the focus in the commit of the close, before the panel. */}
				{!open && <input aria-label="Next" ref={(field) => field?.focus()} />}
				<Collapse open={open} animate={false}>
					<CollapseTrigger>Toggle</CollapseTrigger>
					<CollapsePanel>
						<button type="button">Done</button>
					</CollapsePanel>
				</Collapse>
			</>
		)

		const { rerender } = renderUI(page(true))

		act(() => screen.getByRole('button', { name: 'Done' }).focus())

		rerender(page(false))

		expect(screen.getByRole('textbox', { name: 'Next' })).toHaveFocus()
	})
})
