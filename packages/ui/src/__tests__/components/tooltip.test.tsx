import { renderHook } from '@testing-library/react'
import type { ComponentProps, ReactNode } from 'react'
import { createRef } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { Button } from '../../components/button'
import { CardTitle } from '../../components/card'
import { HoldButton } from '../../components/hold-button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import type { TooltipContextValue } from '../../components/tooltip/context'
import { TooltipContext, TooltipTriggerContext } from '../../components/tooltip/context'
import { tooltipBody } from '../../components/tooltip/tooltip-body-loader'
import { observeReferenceDisabled } from '../../components/tooltip/tooltip-reference-disabled'
import type { TooltipIntent } from '../../components/tooltip/use-tooltip-intent'
import { useTooltipIntent } from '../../components/tooltip/use-tooltip-intent'
import { useTooltipState } from '../../components/tooltip/use-tooltip-state'
import { useTooltipTriggerValue } from '../../components/tooltip/use-tooltip-trigger-value'
import { Overlay } from '../../primitives/overlay/overlay'
import { registerLayer } from '../../utilities/layer-stack'
import {
	act,
	attach,
	bySlot,
	fireEvent,
	getSlot,
	noop,
	renderUI,
	screen,
	setupUser,
	unmountAtCleanup,
	waitFor,
} from '../helpers'
import { it } from '../helpers/fake-clock'

/** Opens a surface on the layer stack, which sends the overlay signal. Returns its close. */
function openSurface(): () => void {
	return registerLayer({ node: () => null })
}

/** Shares a tooltip value through both contexts, as `<Tooltip>` does. */
function Shared({ value, children }: { value: TooltipContextValue; children: ReactNode }) {
	return (
		<TooltipContext value={value}>
			<TooltipTriggerContext value={{ ...value, echo: false }}>{children}</TooltipTriggerContext>
		</TooltipContext>
	)
}

function makeContext(
	overrides: { open?: boolean; interactive?: boolean; takesPointer?: boolean } = {},
) {
	return {
		open: overrides.open ?? true,
		interactive: overrides.interactive ?? false,
		takesPointer: overrides.takesPointer ?? overrides.interactive ?? false,
		enabled: true,
		setReference: noop,
		setFloating: noop,
		getReference: () => null,
		floatingStyles: {},
		getReferenceProps: () => ({}),
		// Mirrors floating-ui's contract: user props merge into the result.
		getFloatingProps: (userProps?: object) => ({ ...userProps }),
	}
}

/**
 * Renders a tooltip with the text "Tooltip text". The trigger holds `child`,
 * which is a "Hover me" button by default.
 */
function tip(
	props: Omit<ComponentProps<typeof Tooltip>, 'children'> = {},
	child: ReactNode = <button type="button">Hover me</button>,
) {
	return (
		<Tooltip {...props}>
			<TooltipTrigger>{child}</TooltipTrigger>
			<TooltipContent>Tooltip text</TooltipContent>
		</Tooltip>
	)
}

describe('Tooltip', () => {
	it.for([
		[150, 250],
		[400, 0],
		[401, 0],
	] as const)(
		'after a load of %i ms, waits %i ms of the first hover delay',
		async ([elapsed, remaining], { clock, signal }) => {
			const props = { delay: 400, onOpenChange: vi.fn() }

			// The suite preloads the module. Hide it until the load ends on the test clock.
			const read = vi.spyOn(tooltipBody, 'read').mockReturnValue(null)

			const { container, rerender } = renderUI(tip(props))

			// Start the hover after time zero so that a lost start time changes the delay.
			await clock.advance(100)

			fireEvent.pointerEnter(getSlot(container, 'tooltip-trigger'), { pointerType: 'mouse' })

			await clock.advance(elapsed)

			expect(props.onOpenChange).not.toHaveBeenCalled()

			signal.throwIfAborted()
			read.mockRestore()
			rerender(tip(props))

			if (remaining > 0) {
				await clock.advance(remaining - 1)

				expect(props.onOpenChange).not.toHaveBeenCalled()
			}

			await clock.advance(remaining > 0 ? 1 : 0)

			expect(props.onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
		},
	)

	it('closes when an overlay opens', async () => {
		const user = setupUser()

		renderUI(tip())

		// A keyboard focus opens the tooltip. The focus that a click gives a button
		// does not match `:focus-visible`, so it opens none.
		await user.tab()

		expect(screen.getByText('Tooltip text')).toBeInTheDocument()

		let close = noop

		act(() => {
			close = openSurface()
		})

		expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument()

		act(() => close())
	})

	it('closes when an overlay opens on the layer stack', async () => {
		const user = setupUser()

		// A non-modal overlay takes no focus, so only the signal closes the tooltip.
		const dialog = (open: boolean) => (
			<>
				{tip()}
				<Overlay open={open} onOpenChange={noop} modal={false}>
					Body
				</Overlay>
			</>
		)

		const { rerender } = renderUI(dialog(false))

		await user.tab()

		expect(screen.getByText('Tooltip text')).toBeInTheDocument()

		rerender(dialog(true))

		await waitFor(() => expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument())
	})

	it('reports both ends of the open state, whatever drove them', async () => {
		const user = setupUser()

		const onOpenChange = vi.fn()

		renderUI(tip({ onOpenChange }))

		expect(onOpenChange).not.toHaveBeenCalled()

		// A keyboard focus opens the tooltip.
		await user.tab()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		// A close nothing in the consumer's hands drove: the shared overlay signal.
		let close = noop

		act(() => {
			close = openSurface()
		})

		await waitFor(() => expect(onOpenChange).toHaveBeenLastCalledWith(false))

		expect(onOpenChange).toHaveBeenCalledTimes(2)

		act(() => close())
	})

	it('keeps reporting the resolved state while open holds it open', async () => {
		const user = setupUser()

		const onOpenChange = vi.fn()

		const { container } = renderUI(tip({ open: true, onOpenChange }))

		// Mounting already open is not a transition, so there is nothing to report yet:
		// the same contract the panel family's `onOpenChange` keeps.
		expect(onOpenChange).not.toHaveBeenCalled()

		const trigger = getSlot(container, 'tooltip-trigger')

		// `open` holds the disclosure controlled, so the interactions still call its
		// setter and `useControllable` still fires on every set. Reporting the resolved
		// state rather than that setter is what keeps a close the reader never saw (the
		// tooltip is still on screen) from being announced.
		await user.click(trigger)

		expect(screen.getByText('Tooltip text')).toBeInTheDocument()

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('clones the reference onto the child element instead of a wrapper', () => {
		const { container } = renderUI(tip())

		const trigger = bySlot(container, 'tooltip-trigger')

		// The trigger IS the button: no intermediate non-focusable <div>.
		expect(trigger?.tagName).toBe('BUTTON')

		expect(trigger).toHaveTextContent('Hover me')
	})

	it('wraps a non-element child in a span, which is valid in phrasing content', () => {
		const { container } = renderUI(
			<p>
				<Tooltip>
					<TooltipTrigger>Hover text</TooltipTrigger>
					<TooltipContent>Tooltip text</TooltipContent>
				</Tooltip>
			</p>,
		)

		// A `<div>` inside a `<p>` is invalid HTML.
		expect(getSlot(container, 'tooltip-trigger').tagName).toBe('SPAN')
	})

	it("preserves the child's own data-slot instead of overwriting it", () => {
		const { container } = renderUI(
			tip(
				{},
				<button type="button" data-slot="custom-trigger">
					Hover me
				</button>,
			),
		)

		// A child that declares its own slot keeps it; only slotless children
		// fall back to the generic `tooltip-trigger` marker.
		expect(bySlot(container, 'custom-trigger')).toBeInTheDocument()

		expect(bySlot(container, 'tooltip-trigger')).not.toBeInTheDocument()
	})

	it.each([true, false])('marks a glass panel as glass when glass is %s', (glass) => {
		const { container } = renderUI(
			<Shared value={makeContext({ open: true })}>
				<TooltipContent glass={glass}>Tip body</TooltipContent>
			</Shared>,
		)

		const panel = getSlot(container, 'tooltip-content').firstElementChild

		if (glass) {
			expect(panel).toHaveAttribute('data-glass', '')

			expect(panel).toHaveClass('group/glass')
		} else {
			expect(panel).not.toHaveAttribute('data-glass')

			expect(panel).not.toHaveClass('group/glass')
		}
	})

	it.each([
		['button', <Button key="button">Hover me</Button>],
		['hold-button', <HoldButton key="hold-button">Hold me</HoldButton>],
		['card-title', <CardTitle key="card-title">Title</CardTitle>],
	])('keeps the %s anchor that a component child writes for itself', (slot, child) => {
		const { container } = renderUI(tip({}, child))

		// The component writes its own anchor, so the trigger stamps no slot on it.
		expect(bySlot(container, slot)).toBeInTheDocument()

		expect(bySlot(container, 'tooltip-trigger')).not.toBeInTheDocument()
	})

	it('merges the floating ref with a ref already on the child', () => {
		const ref = createRef<HTMLButtonElement>()

		const { container } = renderUI(
			tip(
				{},
				<button ref={ref} type="button">
					Hover me
				</button>,
			),
		)

		expect(ref.current).toBe(bySlot(container, 'tooltip-trigger'))
	})

	it("composes the child's own onClick with the tooltip handlers", async () => {
		const onClick = vi.fn()

		const user = setupUser()

		const { container } = renderUI(
			tip(
				{},
				<button type="button" onClick={onClick}>
					Hover me
				</button>,
			),
		)

		await user.click(getSlot(container, 'tooltip-trigger'))

		expect(onClick).toHaveBeenCalledOnce()
	})

	it('opens on keyboard focus of the trigger', async () => {
		const user = setupUser()

		const { container } = renderUI(tip())

		await user.tab()

		expect(bySlot(container, 'tooltip-trigger')).toHaveFocus()

		expect(screen.getByText('Tooltip text')).toBeInTheDocument()
	})

	// The focus that a click gives a button does not match `:focus-visible`, so
	// it opens no tooltip. A hover opens it in a browser.
	it('opens no tooltip on the focus that a click gives the trigger', async () => {
		const user = setupUser()

		const { container } = renderUI(tip())

		await user.click(getSlot(container, 'tooltip-trigger'))

		expect(bySlot(container, 'tooltip-trigger')).toHaveFocus()

		expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument()
	})

	it('describes the focusable trigger via the panel when open', async () => {
		const user = setupUser()

		const { container } = renderUI(tip())

		const trigger = getSlot(container, 'tooltip-trigger')

		await user.tab()

		expect(trigger).toHaveFocus()

		expect(bySlot(container, 'tooltip-content')).toBeInTheDocument()

		const panel = getSlot(container, 'tooltip-content')

		// The description relationship is anchored on the focusable trigger itself,
		// pointing at the role="tooltip" panel.
		expect(panel).toHaveRole('tooltip')

		expect(trigger.getAttribute('aria-describedby')).toBe(panel.getAttribute('id'))
	})

	it('holds open while open is set, then hands back to the interactions', async () => {
		const { rerender } = renderUI(tip({ open: true }))

		// Open with no hover, focus, or click: the reveal is programmatic.
		expect(screen.getByText('Tooltip text')).toBeInTheDocument()

		// Releasing it hands control back to the idle interactions, so it closes.
		rerender(tip({ open: false }))

		await waitFor(() => expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument())
	})

	it('opens on a click again after a hold is released', async () => {
		const user = setupUser()

		const { rerender } = renderUI(tip({ open: true, trigger: 'click' }))

		rerender(tip({ open: false, trigger: 'click' }))

		await waitFor(() => expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument())

		await user.click(screen.getByRole('button', { name: 'Hover me' }))

		expect(await screen.findByText('Tooltip text')).toBeInTheDocument()
	})

	it('yields open to disabled', () => {
		renderUI(tip({ open: true, disabled: true }))

		// A suppressed tooltip stays shut even when forced.
		expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument()
	})

	it('stays shut when it turns enabled again with no new hover or focus', async () => {
		const user = setupUser()

		const { rerender } = renderUI(tip())

		await user.tab()

		expect(screen.getByText('Tooltip text')).toBeInTheDocument()

		rerender(tip({ disabled: true }))

		rerender(tip())

		expect(screen.queryByText('Tooltip text')).not.toBeInTheDocument()
	})
})

describe('useTooltipState', () => {
	// The trigger can attach its node in the commit that mounts the state. A
	// child attaches its ref before the layout effects of its parent run, so the
	// replay that `setReference` calls must already hold the handler of that commit.
	it('replays the intent of a trigger that attaches in the commit that mounts the state', () => {
		const takeIntent = vi.fn(
			(): TooltipIntent => ({
				hover: null,
				focus: null,
				click: new MouseEvent('click'),
				reenabled: false,
				pointer: null,
			}),
		)

		let open = false

		function Harness() {
			const { value: state } = useTooltipState({ trigger: 'click', takeIntent })

			open = state.open

			return (
				<button type="button" ref={state.setReference}>
					Trigger
				</button>
			)
		}

		renderUI(<Harness />)

		expect(takeIntent).toHaveBeenCalledTimes(1)

		expect(open).toBe(true)
	})
})

/**
 * Makes each node match `:hover`, as a node under a resting pointer does. jsdom
 * matches `:hover` on no node. Touch browsers keep `:hover` on a tapped node.
 */
function stubHover() {
	const matches = Element.prototype.matches

	return vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
		this: Element,
		selector: string,
	) {
		return selector === ':hover' || matches.call(this, selector)
	})
}

// A trigger that turns enabled under the pointer opens its tooltip again, as a
// hover would. Only a mouse or pen hover on a hover tooltip does that.
describe('the reopen of a re-enabled trigger', () => {
	const cases = [
		['click', 'mouse', false],
		['hover', 'touch', false],
		['hover', 'mouse', true],
		['hover', 'pen', true],
	] as const

	it.each(cases)(
		'replays a re-enabled intent for trigger=%s after a %s pointer as open=%s',
		(trigger, pointer, expected) => {
			stubHover()

			let open = false

			function Harness() {
				const { value: state } = useTooltipState({
					trigger,
					takeIntent: () => ({ hover: null, focus: null, click: null, reenabled: true, pointer }),
				})

				open = state.open

				return (
					<button type="button" ref={state.setReference}>
						Trigger
					</button>
				)
			}

			renderUI(<Harness />)

			expect(open).toBe(expected)
		},
	)

	it.for(cases)(
		'records a re-enabled intent for trigger=%s after a %s pointer as %s',
		async ([trigger, pointer, expected], { signal }) => {
			let take: (() => TooltipIntent) | undefined

			function Harness({ disabled }: { disabled: boolean }) {
				const { setReference, takeIntent } = useTooltipIntent({ enabled: true, trigger })

				take = takeIntent

				return (
					<button type="button" disabled={disabled} ref={setReference}>
						Trigger
					</button>
				)
			}

			const { rerender } = renderUI(<Harness disabled={false} />)

			const button = screen.getByRole('button', { name: 'Trigger' })

			fireEvent.pointerEnter(button, { pointerType: pointer })

			fireEvent.pointerDown(button, { pointerType: pointer })

			fireEvent.pointerLeave(button, { pointerType: pointer })

			// The observer of the `disabled` attribute reports in a microtask, and
			// it reports each change after its own.
			rerender(<Harness disabled />)

			await act(async () => {})

			signal.throwIfAborted()

			const hover = stubHover()

			rerender(<Harness disabled={false} />)

			await act(async () => {})

			hover.mockRestore()

			expect(take?.().reenabled).toBe(expected)
		},
	)
})

describe('TooltipTrigger', () => {
	it.each([
		[
			'an element child',
			<button key="b" type="button">
				Save
			</button>,
		],
		['text', 'Save'],
	])('stamps data-tooltip-open on %s only while the panel is open', (_, child) => {
		const render = (open: boolean) => (
			<Shared value={makeContext({ open })}>
				<TooltipTrigger>{child}</TooltipTrigger>
			</Shared>
		)

		const { container, rerender } = renderUI(render(false))

		const trigger = getSlot(container, 'tooltip-trigger')

		expect(trigger).not.toHaveAttribute('data-tooltip-open')

		rerender(render(true))

		expect(trigger).toHaveAttribute('data-tooltip-open')
	})
})

describe('TooltipContent', () => {
	it('renders the floating panel when the tooltip context reports open=true', () => {
		const { container } = renderUI(
			<Shared value={makeContext({ open: true })}>
				<TooltipContent>Tip body</TooltipContent>
			</Shared>,
		)

		expect(bySlot(container, 'tooltip-content')).toBeInTheDocument()

		expect(screen.getByText('Tip body')).toBeInTheDocument()
	})

	it('omits the floating panel when the tooltip is closed', () => {
		const { container } = renderUI(
			<Shared value={makeContext({ open: false })}>
				<TooltipContent>Hidden</TooltipContent>
			</Shared>,
		)

		expect(bySlot(container, 'tooltip-content')).not.toBeInTheDocument()
	})

	it.each([
		[true, 'auto'],
		[false, 'none'],
	])(
		'marks the open panel with takesPointer=%s as pointer-events:%s',
		(takesPointer, pointerEvents) => {
			const { container } = renderUI(
				<Shared value={makeContext({ open: true, takesPointer })}>
					<TooltipContent>Tip</TooltipContent>
				</Shared>,
			)

			expect(getSlot(container, 'tooltip-content').style.pointerEvents).toBe(pointerEvents)
		},
	)

	it('makes the surface a density scope for an explicit size', () => {
		const { container } = renderUI(
			<Shared value={makeContext({ open: true })}>
				<TooltipContent size="lg">Big</TooltipContent>
			</Shared>,
		)

		const panel = getSlot(container, 'tooltip-content')

		// The portal host writes the scope of the surface.
		expect(panel.closest('[data-slot="portal"]')).toHaveAttribute('data-density', 'lg')
	})
})

describe('Tooltip hydration', () => {
	it('hydrates the server output of an open tooltip after the client loads its module', async ({
		signal,
	}) => {
		const element = (
			<Tooltip open>
				<TooltipTrigger>
					<button type="button">Trigger</button>
				</TooltipTrigger>
				<TooltipContent>Tip</TooltipContent>
			</Tooltip>
		)

		// The server never loads the module. The files of the suite share it, so
		// the server render reads no module.
		const read = vi.spyOn(tooltipBody, 'read').mockReturnValue(null)

		const markup = renderToString(element)

		read.mockRestore()

		// The client loaded the module before it hydrates, as an idle preload does.
		await tooltipBody.load()

		signal.throwIfAborted()

		const container = attach(document.createElement('div'))

		container.innerHTML = markup

		const onRecoverableError = vi.fn()

		// React reports a mismatch of an attribute on the console, not as a
		// recoverable error.
		const consoleError = vi.spyOn(console, 'error').mockImplementation(noop)

		await act(async () => {
			unmountAtCleanup(hydrateRoot(container, element, { onRecoverableError }))
		})

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Tip'))

		expect(screen.getByRole('button', { name: 'Trigger' })).toHaveAttribute('aria-describedby')
	})
})

describe('observeReferenceDisabled', () => {
	it('calls onChange when a disabled control replaces a child of the reference', async () => {
		const reference = attach(document.createElement('span'))

		reference.append(document.createElement('button'))

		const onChange = vi.fn()

		onTestFinished(observeReferenceDisabled(reference, onChange))

		const disabled = document.createElement('button')

		disabled.disabled = true

		reference.replaceChildren(disabled)

		await Promise.resolve()

		expect(onChange).toHaveBeenCalled()
	})

	it('calls onChange when a <fieldset> ancestor added after the subscribe turns disabled', async () => {
		const container = attach(document.createElement('div'))

		const reference = container.appendChild(document.createElement('button'))

		const onChange = vi.fn()

		onTestFinished(observeReferenceDisabled(reference, onChange))

		const fieldset = container.appendChild(document.createElement('fieldset'))

		fieldset.append(reference)

		await Promise.resolve()

		onChange.mockClear()

		fieldset.disabled = true

		await Promise.resolve()

		expect(onChange).toHaveBeenCalled()
	})

	it('ignores a disabled change on a <fieldset> that does not contain the reference', async () => {
		const reference = attach(document.createElement('button'))

		const fieldset = attach(document.createElement('fieldset'))

		const onChange = vi.fn()

		onTestFinished(observeReferenceDisabled(reference, onChange))

		fieldset.disabled = true

		await Promise.resolve()

		expect(onChange).not.toHaveBeenCalled()
	})
})

describe('useTooltipTriggerValue', () => {
	it('keeps its identity when only the position changes, and changes with open', () => {
		const { result, rerender } = renderHook(
			({ value }: { value: TooltipContextValue }) => useTooltipTriggerValue(value, false),
			{ initialProps: { value: makeContext({ open: true }) } },
		)

		const first = result.current

		const base = makeContext({ open: true })

		// A reposition gives the shared value new styles and nothing else.
		rerender({
			value: { ...base, getReferenceProps: first.getReferenceProps, floatingStyles: { top: 4 } },
		})

		expect(result.current).toBe(first)

		rerender({
			value: { ...base, getReferenceProps: first.getReferenceProps, open: false },
		})

		expect(result.current).not.toBe(first)

		expect(result.current.open).toBe(false)
	})
})
