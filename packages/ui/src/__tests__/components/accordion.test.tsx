import { createRef, useEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { AccordionProps, AccordionTriggerProps } from '../../components/accordion'
import * as accordionBarrel from '../../components/accordion'
import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '../../components/accordion'
import { useAccordionItem } from '../../components/accordion/context'
import type { Mount } from '../../primitives/mount'
import { act, allBySlot, bySlot, fireEvent, getSlot, renderUI, screen, setupUser } from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

/**
 * The props of the root without `children`. The omit goes into each member of
 * the union, so the open-set shapes stay apart.
 */
type TreeProps = AccordionProps extends infer P
	? P extends unknown
		? Omit<P, 'children'>
		: never
	: never

/** An accordion with one item `a`: the trigger `Toggle` and the panel `Panel A`. */
const oneItem = (props: TreeProps = {}) => (
	<Accordion {...props}>
		<AccordionItem value="a">
			<AccordionTrigger>Toggle</AccordionTrigger>
			<AccordionPanel>Panel A</AccordionPanel>
		</AccordionItem>
	</Accordion>
)

/** An accordion with the items `a` and `b`: the triggers `A` and `B`, and their panels. */
const twoItems = (props: TreeProps = {}) => (
	<Accordion {...props}>
		<AccordionItem value="a">
			<AccordionTrigger>A</AccordionTrigger>
			<AccordionPanel>Panel A</AccordionPanel>
		</AccordionItem>
		<AccordionItem value="b">
			<AccordionTrigger>B</AccordionTrigger>
			<AccordionPanel>Panel B</AccordionPanel>
		</AccordionItem>
	</Accordion>
)

describe('AccordionTrigger', () => {
	// `data-slot` is admitted on JSX but not on a props object, so widen it.
	const triggered = (props: AccordionTriggerProps & { 'data-slot'?: string }) => (
		<Accordion>
			<AccordionItem value="a">
				<AccordionTrigger {...props}>Toggle</AccordionTrigger>
				<AccordionPanel>Panel A</AccordionPanel>
			</AccordionItem>
		</Accordion>
	)

	it('fires a consumer onClick alongside the toggle', () => {
		const onClick = vi.fn()

		renderUI(triggered({ onClick }))

		fireEvent.click(screen.getByText('Toggle'))

		// The consumer handler must not clobber the panel toggle, and vice versa.
		expect(onClick).toHaveBeenCalledTimes(1)

		expect(screen.getByText('Panel A')).toBeInTheDocument()
	})

	// The toggle is the activation the trigger exists to perform, so a consumer
	// `preventDefault()` does not cancel it (CONVENTIONS.md §3.9).
	it('runs a consumer onClick first, and toggles when it prevents the default', () => {
		const calls: string[] = []

		renderUI(
			<Accordion onValueChange={() => calls.push('change')}>
				<AccordionItem value="a">
					<AccordionTrigger
						onClick={(event) => {
							calls.push('consumer')

							event.preventDefault()
						}}
					>
						Toggle
					</AccordionTrigger>
					<AccordionPanel>Panel A</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		fireEvent.click(screen.getByText('Toggle'))

		expect(calls).toEqual(['consumer', 'change'])

		expect(screen.getByText('Panel A')).toBeInTheDocument()
	})

	it('ignores a custom data-slot', () => {
		// Accordion's roving itemSelector reads this anchor, so a rename must not
		// drop the header out of the item set (§3.9).
		const { container } = renderUI(triggered({ 'data-slot': 'renamed' }))

		expect(bySlot(container, 'accordion-trigger')).toBeInTheDocument()

		expect(bySlot(container, 'renamed')).toBeNull()
	})

	it('keeps the panels out of the landmarks with region={false}, and keeps aria-controls', () => {
		renderUI(oneItem({ region: false }))

		const trigger = screen.getByRole('button', { name: 'Toggle' })

		fireEvent.click(trigger)

		expect(screen.queryByRole('region')).not.toBeInTheDocument()

		const panel = bySlot(document.body, 'accordion-panel')

		expect(panel).not.toHaveAttribute('aria-labelledby')

		expect(trigger).toControl(panel)
	})

	it('keeps type="button" when a consumer supplies a type', () => {
		renderUI(triggered({ type: 'submit' }))

		// §3.9: a stray `type` must not turn a header into a submit button for the
		// form that encloses the accordion.
		expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('type', 'button')
	})

	it('takes no disabled of its own, because the item owns it', () => {
		renderUI(
			<Accordion>
				<AccordionItem value="a">
					{/* @ts-expect-error: the item owns `disabled` */}
					<AccordionTrigger disabled>Toggle</AccordionTrigger>
					<AccordionPanel>Panel A</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		// A JavaScript caller can still pass it, and the state of the item wins.
		expect(screen.getByRole('button', { name: 'Toggle' })).toBeEnabled()
	})

	// Roving is a keyboard model that no consumer switches off (CONVENTIONS.md §3.9).
	it('keeps the arrow keys when a consumer onKeyDown prevents the default', async () => {
		const user = setupUser()

		renderUI(
			<Accordion>
				<AccordionItem value="a">
					<AccordionTrigger onKeyDown={(event) => event.preventDefault()}>First</AccordionTrigger>
					<AccordionPanel>A</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b">
					<AccordionTrigger>Second</AccordionTrigger>
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		act(() => screen.getByRole('button', { name: 'First' }).focus())

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus()
	})

	it('marks the open header aria-disabled while its section cannot close', () => {
		renderUI(twoItems({ defaultValue: 'a', collapsible: false }))

		const a = screen.getByRole('button', { name: 'A' })

		const b = screen.getByRole('button', { name: 'B' })

		// The WAI-ARIA accordion pattern: a header whose panel cannot collapse is
		// aria-disabled. The header stays in the Tab sequence.
		expect(a).toHaveAttribute('aria-disabled', 'true')

		expect(a).toBeEnabled()

		expect(b).not.toHaveAttribute('aria-disabled')

		fireEvent.click(b)

		expect(a).not.toHaveAttribute('aria-disabled')

		expect(b).toHaveAttribute('aria-disabled', 'true')
	})

	it('leaves aria-disabled off the open header of a collapsible accordion', () => {
		renderUI(oneItem({ defaultValue: 'a' }))

		expect(screen.getByRole('button', { name: 'Toggle' })).not.toHaveAttribute('aria-disabled')
	})
})

describe('AccordionPanel', () => {
	it('takes the data-slot of a wrapper, because the library selects no panel anchor', () => {
		const { container } = renderUI(
			<Accordion defaultValue="a">
				<AccordionItem value="a">
					<AccordionTrigger>Toggle</AccordionTrigger>
					<AccordionPanel data-slot="faq-answer">Panel A</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		expect(bySlot(container, 'faq-answer')).toHaveTextContent('Panel A')
	})

	it('renders panel content when open', () => {
		renderUI(oneItem({ defaultValue: 'a' }))

		expect(screen.getByText('Panel A')).toBeInTheDocument()
	})
})

describe('Accordion single-select behavior', () => {
	it('collapses a single-mode item when clicked again with collapsible defaulting to true', () => {
		const onValueChange = vi.fn()

		renderUI(oneItem({ defaultValue: 'a', onValueChange }))

		fireEvent.click(screen.getByText('Toggle'))

		expect(onValueChange).toHaveBeenCalledWith(null)
	})

	it('keeps an item open when collapsible is false', () => {
		const onValueChange = vi.fn()

		renderUI(oneItem({ defaultValue: 'a', collapsible: false, onValueChange }))

		fireEvent.click(screen.getByText('Toggle'))

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('reports nothing for a click on the locked open item of a controlled accordion', () => {
		const onValueChange = vi.fn()

		function Controlled() {
			const [value, setValue] = useState('a')

			return twoItems({
				value,
				collapsible: false,
				onValueChange: (next) => {
					onValueChange(next)
					setValue(next)
				},
			})
		}

		renderUI(<Controlled />)

		fireEvent.click(screen.getByText('B'))

		fireEvent.click(screen.getByText('B'))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('b')
	})

	it('switches the open item when a different button is clicked', () => {
		const onValueChange = vi.fn()

		renderUI(twoItems({ defaultValue: 'a', onValueChange }))

		fireEvent.click(screen.getByText('B'))

		expect(onValueChange).toHaveBeenCalledWith('b')
	})

	it('supports controlled value', () => {
		renderUI(oneItem({ value: 'a' }))

		expect(screen.getByText('Panel A')).toBeInTheDocument()
	})

	it('supports a controlled null value (closed)', () => {
		renderUI(oneItem({ value: null }))

		expect(screen.queryByText('Panel A')).not.toBeInTheDocument()
	})
})

describe('Accordion multiple-select behavior', () => {
	it('opens multiple items at once', () => {
		const onValueChange = vi.fn()

		renderUI(twoItems({ multiple: true, defaultValue: ['a'], onValueChange }))

		expect(screen.getByText('Panel A')).toBeInTheDocument()

		fireEvent.click(screen.getByText('B'))

		expect(onValueChange).toHaveBeenCalledWith(['a', 'b'])
	})

	it('closes one of many open items when its button is clicked', () => {
		const onValueChange = vi.fn()

		renderUI(twoItems({ multiple: true, defaultValue: ['a', 'b'], onValueChange }))

		fireEvent.click(screen.getByText('A'))

		expect(onValueChange).toHaveBeenCalledWith(['b'])
	})

	it('treats a multi-select value of undefined defaultValue as empty', () => {
		renderUI(oneItem({ multiple: true }))

		expect(screen.queryByText('Panel A')).not.toBeInTheDocument()
	})

	it('supports a controlled multi-select value', () => {
		renderUI(twoItems({ multiple: true, value: ['a', 'b'] }))

		expect(screen.getByText('Panel A')).toBeInTheDocument()

		expect(screen.getByText('Panel B')).toBeInTheDocument()
	})

	it('keeps each toggle of one batch', () => {
		const onValueChange = vi.fn()

		const toggles = new Map<string, () => void>()

		function Grab() {
			const { value, toggle } = useAccordionItem()

			useEffect(() => {
				toggles.set(value, toggle)
			}, [value, toggle])

			return null
		}

		renderUI(
			<Accordion multiple onValueChange={onValueChange}>
				<AccordionItem value="a">
					<AccordionTrigger>A</AccordionTrigger>
					<AccordionPanel>Panel A</AccordionPanel>
					<Grab />
				</AccordionItem>
				<AccordionItem value="b">
					<AccordionTrigger>B</AccordionTrigger>
					<AccordionPanel>Panel B</AccordionPanel>
					<Grab />
				</AccordionItem>
			</Accordion>,
		)

		// The second toggle of the batch starts from the first.
		act(() => {
			toggles.get('a')?.()

			toggles.get('b')?.()
		})

		expect(onValueChange).toHaveBeenLastCalledWith(['a', 'b'])

		expect(screen.getByText('Panel A')).toBeInTheDocument()

		expect(screen.getByText('Panel B')).toBeInTheDocument()
	})

	it('starts a toggle from the committed set after a controlled owner refuses one', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		// One identity across renders, so a refused toggle leaves the value unchanged.
		const none: string[] = []

		renderUI(twoItems({ multiple: true, value: none, onValueChange }))

		await user.click(screen.getByRole('button', { name: 'A' }))

		await user.click(screen.getByRole('button', { name: 'B' }))

		expect(onValueChange).toHaveBeenLastCalledWith(['b'])
	})
})

describe('useAccordionItem in trigger children', () => {
	function OpenLabel() {
		const { open } = useAccordionItem()

		return open ? 'Open!' : 'Closed'
	}

	it('is exported from the accordion barrel for a custom trigger or panel', () => {
		expect(accordionBarrel).toHaveProperty('useAccordionItem', useAccordionItem)
	})

	it.each([
		['open=true to trigger children', 'a', 'Open!'],
		['open=false when the item is closed', undefined, 'Closed'],
	])('exposes %s', (_, defaultValue, label) => {
		renderUI(
			<Accordion defaultValue={defaultValue}>
				<AccordionItem value="a">
					<AccordionTrigger>
						<OpenLabel />
					</AccordionTrigger>
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		expect(screen.getByText(label)).toBeInTheDocument()
	})

	it('gives a custom header aria-controls only while its panel is in the DOM', () => {
		function CustomHeader() {
			const { toggle, triggerProps } = useAccordionItem()

			return (
				<button type="button" {...triggerProps} onClick={toggle}>
					Custom
				</button>
			)
		}

		renderUI(
			<Accordion>
				<AccordionItem value="a">
					<CustomHeader />
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		const header = screen.getByRole('button', { name: 'Custom' })

		// Closed: the panel is unmounted, so the reference would dangle.
		expect(header).not.toHaveAttribute('aria-controls')

		fireEvent.click(header)

		expect(header).toControl(bySlot(document.body, 'accordion-panel'))
	})
})

describe('Accordion focus on a close or a disable', () => {
	const sections = (value: string | null, mount: Mount, disabled = false) => (
		<Accordion value={value} collapsible mount={mount}>
			<AccordionItem value="a" disabled={disabled}>
				<AccordionTrigger>First</AccordionTrigger>
				<AccordionPanel>
					<button type="button">Done</button>
				</AccordionPanel>
			</AccordionItem>
			<AccordionItem value="b">
				<AccordionTrigger>Second</AccordionTrigger>
				<AccordionPanel>B</AccordionPanel>
			</AccordionItem>
		</Accordion>
	)

	it.each<Mount>(['active', 'always'])(
		'gives the focus to the header button when a panel closes with the focus in it (mount="%s")',
		(mount) => {
			const { rerender } = renderUI(sections('a', mount))

			act(() => screen.getByRole('button', { name: 'Done' }).focus())

			rerender(sections(null, mount))

			expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
		},
	)

	it('leaves the focus where it is when it is not in the panel that closes', () => {
		const { rerender } = renderUI(sections('a', 'active'))

		act(() => screen.getByRole('button', { name: 'Second' }).focus())

		rerender(sections(null, 'active'))

		expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus()
	})

	it('gives the focus back to the first enabled header when the focused last header turns disabled', () => {
		const sections = (disabled: boolean) => (
			<Accordion>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel>A</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b" disabled={disabled}>
					<AccordionTrigger>Last</AccordionTrigger>
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
			</Accordion>
		)

		const { rerender } = renderUI(sections(false))

		act(() => screen.getByRole('button', { name: 'Last' }).focus())

		rerender(sections(true))

		expect(screen.getByRole('button', { name: 'First' })).toHaveFocus()
	})

	it('keeps a focus that left the panel when a new consumer ref swaps in before the close', () => {
		const sections = (value: string | null) => (
			<Accordion value={value} collapsible>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel ref={() => {}}>
						<button type="button">Done</button>
					</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b">
					<AccordionTrigger>Second</AccordionTrigger>
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
			</Accordion>
		)

		const { rerender } = renderUI(sections('a'))

		act(() => screen.getByRole('button', { name: 'Done' }).focus())

		// The inline ref is new, so the panel detaches and attaches with the focus in it.
		rerender(sections('a'))

		act(() => screen.getByRole('button', { name: 'Second' }).focus())

		rerender(sections(null))

		expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus()
	})

	it('gives the focus to the next enabled header when the focused header turns disabled', () => {
		const { rerender } = renderUI(sections(null, 'active'))

		act(() => screen.getByRole('button', { name: 'First' }).focus())

		rerender(sections(null, 'active', true))

		expect(screen.getByRole('button', { name: 'Second' })).toHaveFocus()
	})
})

describe('useAccordionItem in a custom panel', () => {
	function CustomPanel() {
		const { open, panelProps } = useAccordionItem()

		return open ? <div {...panelProps}>Custom body</div> : null
	}

	const customTree = (region?: boolean) => (
		<Accordion defaultValue="a" region={region}>
			<AccordionItem value="a">
				<AccordionTrigger>Toggle</AccordionTrigger>
				<CustomPanel />
			</AccordionItem>
		</Accordion>
	)

	it('gives a custom panel the region of the root, named by its header', () => {
		renderUI(customTree())

		expect(screen.getByRole('region', { name: 'Toggle' })).toHaveTextContent('Custom body')
	})

	it('gives a custom panel only its id with region={false}', () => {
		renderUI(customTree(false))

		const panel = screen.getByText('Custom body')

		expect(screen.queryByRole('region')).not.toBeInTheDocument()

		expect(panel).not.toHaveAttribute('aria-labelledby')

		expect(screen.getByRole('button', { name: 'Toggle' })).toControl(panel)
	})
})

describe('Accordion keyboard navigation', () => {
	const trigger = (name: string) => screen.getByRole('button', { name })

	function renderAccordion() {
		renderUI(
			<Accordion>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel>A</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b" disabled>
					<AccordionTrigger>Second</AccordionTrigger>
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="c">
					<AccordionTrigger>Third</AccordionTrigger>
					<AccordionPanel>C</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)
	}

	it('moves focus between headers with arrows, skipping the disabled trigger', async () => {
		const user = setupUser()

		renderAccordion()

		act(() => trigger('First').focus())

		await user.keyboard('{ArrowDown}')

		expect(trigger('Third')).toHaveFocus()

		await user.keyboard('{ArrowUp}')

		expect(trigger('First')).toHaveFocus()
	})

	it('moves the arrow keys to and from a custom header built from useAccordionItem', async () => {
		const user = setupUser()

		function CustomHeader() {
			const { toggle, triggerProps } = useAccordionItem()

			return (
				<h3>
					<button type="button" {...triggerProps} onClick={toggle}>
						Custom
					</button>
				</h3>
			)
		}

		renderUI(
			<Accordion>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel>A</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b">
					<CustomHeader />
					<AccordionPanel>B</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="c">
					<AccordionTrigger>Third</AccordionTrigger>
					<AccordionPanel>C</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		act(() => trigger('First').focus())

		await user.keyboard('{ArrowDown}')

		expect(trigger('Custom')).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(trigger('Third')).toHaveFocus()
	})

	it('keeps every enabled header in the Tab sequence', async () => {
		const user = setupUser()

		renderAccordion()

		act(() => trigger('First').focus())

		// The WAI-ARIA accordion pattern makes each header a Tab stop.
		await user.tab()

		expect(trigger('Third')).toHaveFocus()

		await user.keyboard('{ArrowUp}')

		// An arrow press moves focus, but seats no single Tab stop.
		expect(trigger('First')).toHaveFocus()

		expect(trigger('Third').tabIndex).toBe(0)
	})

	it('keeps the headers of a nested accordion out of the arrow keys of the outer one', async () => {
		const user = setupUser()

		renderUI(
			<Accordion multiple defaultValue={['outer']}>
				<AccordionItem value="outer">
					<AccordionTrigger>Outer first</AccordionTrigger>
					<AccordionPanel>
						<Accordion>
							<AccordionItem value="inner-a">
								<AccordionTrigger>Inner first</AccordionTrigger>
								<AccordionPanel>A</AccordionPanel>
							</AccordionItem>
							<AccordionItem value="inner-b">
								<AccordionTrigger>Inner second</AccordionTrigger>
								<AccordionPanel>B</AccordionPanel>
							</AccordionItem>
						</Accordion>
					</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="next">
					<AccordionTrigger>Outer second</AccordionTrigger>
					<AccordionPanel>C</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		act(() => trigger('Outer first').focus())

		await user.keyboard('{ArrowDown}')

		expect(trigger('Outer second')).toHaveFocus()

		await user.keyboard('{End}')

		expect(trigger('Outer second')).toHaveFocus()

		// The nested accordion moves between its own headers.
		act(() => trigger('Inner first').focus())

		await user.keyboard('{ArrowDown}')

		expect(trigger('Inner second')).toHaveFocus()
	})
})

describe('Accordion mount policy', () => {
	function Panels({ mount, defaultValue }: { mount?: Mount; defaultValue?: string }) {
		return (
			<Accordion collapsible mount={mount} defaultValue={defaultValue}>
				<AccordionItem value="a">
					<AccordionTrigger>First</AccordionTrigger>
					<AccordionPanel>
						<input data-testid="field" defaultValue="" />
					</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="b">
					<AccordionTrigger>Second</AccordionTrigger>
					<AccordionPanel>Second body</AccordionPanel>
				</AccordionItem>
			</Accordion>
		)
	}

	it('unmounts a closed panel by default, losing its state', async () => {
		const user = setupUser()

		renderUI(<Panels />)

		await user.click(screen.getByText('First'))

		await user.type(screen.getByTestId('field'), 'typed')

		await user.click(screen.getByText('First'))

		expect(screen.queryByTestId('field')).not.toBeInTheDocument()
	})

	it('mount="lazy" holds an opened panel and its state across a close', async () => {
		const user = setupUser()

		renderUI(<Panels mount="lazy" />)

		// Never opened, so never mounted.
		expect(screen.queryByText('Second body')).not.toBeInTheDocument()

		await user.click(screen.getByText('First'))

		await user.type(screen.getByTestId('field'), 'typed')

		await user.click(screen.getByText('First'))

		expect(screen.getByTestId('field')).not.toBeVisible()

		await user.click(screen.getByText('First'))

		expect(screen.getByTestId<HTMLInputElement>('field').value).toBe('typed')
	})

	// Outside `AnimatePresence`, the `m` element does not go `inert` as it exits.
	// The held panel sets it while it closes, so Tab cannot move focus into it
	// before it lands hidden.
	it('mount="lazy" makes a held panel inert while it closes, and not while it is open', async () => {
		const user = setupUser()

		renderUI(<Panels mount="lazy" />)

		const first = screen.getByRole('button', { name: 'First' })

		await user.click(first)

		const panel = getSlot(document.body, 'accordion-panel')

		expect(panel).not.toHaveAttribute('inert')

		await user.click(first)

		expect(panel).toHaveAttribute('inert')

		// A reopen during the close clears it.
		await user.click(first)

		expect(panel).not.toHaveAttribute('inert')
	})

	it('mount="always" mounts every panel closed and hidden', () => {
		renderUI(<Panels mount="always" />)

		expect(screen.getByText('Second body')).toBeInTheDocument()

		expect(screen.getByText('Second body')).not.toBeVisible()
	})

	// A closed panel rests in a hidden Activity, which the server does not
	// render. The client names it no more than the server, so the two agree.
	it('mount="always" drops aria-controls from a closed header', () => {
		renderUI(<Panels mount="always" />)

		expect(screen.getByRole('button', { name: 'Second' })).not.toHaveAttribute('aria-controls')
	})

	// The server renders nothing for a hidden Activity, so a closed panel is not
	// in the server markup. Only the open header can point at its panel there.
	it('mount="always" keeps aria-controls out of the server markup of a closed header', () => {
		const markup = serverMarkup(<Panels mount="always" defaultValue="a" />)

		const headers = allBySlot(markup, 'accordion-trigger')

		expect(headers).toHaveLength(2)

		expect(allBySlot(markup, 'accordion-panel')).toHaveLength(1)

		expect(headers[0]).toControl(getSlot(markup, 'accordion-panel'))

		expect(headers[1]).not.toHaveAttribute('aria-controls')
	})

	it('mount="always" hydrates with no mismatch, and a closed header names no panel after it', () => {
		const { onRecoverableError, consoleError } = hydrateServerRender(<Panels mount="always" />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(screen.getByRole('button', { name: 'Second' })).not.toHaveAttribute('aria-controls')
	})

	it('mount="lazy" drops aria-controls from a closed header', async () => {
		const user = setupUser()

		renderUI(<Panels mount="lazy" />)

		const first = screen.getByRole('button', { name: 'First' })

		await user.click(first)

		await user.click(first)

		// The held panel stays in the DOM, but `lazy` gives no presence guarantee.
		expect(first).not.toHaveAttribute('aria-controls')
	})
})

// Held branch, for the reason the Collapse suite records.
describe('Accordion onOpenComplete', () => {
	const accordion = (props: { value: string; onOpenComplete: (value: string) => void }) => (
		<Accordion mount="always" onValueChange={() => {}} {...props}>
			<AccordionItem value="one">
				<AccordionTrigger>One</AccordionTrigger>
				<AccordionPanel>First</AccordionPanel>
			</AccordionItem>
			<AccordionItem value="two">
				<AccordionTrigger>Two</AccordionTrigger>
				<AccordionPanel>Second</AccordionPanel>
			</AccordionItem>
		</Accordion>
	)

	it('names the section that landed', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(accordion({ value: '', onOpenComplete }))

		expect(onOpenComplete).not.toHaveBeenCalled()

		rerender(accordion({ value: 'two', onOpenComplete }))

		expect(onOpenComplete).toHaveBeenCalledExactlyOnceWith('two')
	})

	it('reports only the section that opened on a swap in a single accordion', () => {
		const onOpenComplete = vi.fn()

		const { rerender } = renderUI(accordion({ value: 'one', onOpenComplete }))

		rerender(accordion({ value: 'two', onOpenComplete }))

		// 'one' closes in the same pass, and its exit lands on the same handler; the
		// definition gate keeps it out.
		expect(onOpenComplete).toHaveBeenCalledExactlyOnceWith('two')
	})

	it('says nothing for a section that mounts already open', () => {
		const onOpenComplete = vi.fn()

		renderUI(accordion({ value: 'one', onOpenComplete }))

		expect(onOpenComplete).not.toHaveBeenCalled()
	})
})

// Held branch, for the reason the Collapse suite records.
describe('Accordion onCloseComplete', () => {
	const accordion = (props: { value: string; onCloseComplete: (value: string) => void }) => (
		<Accordion mount="always" collapsible onValueChange={() => {}} {...props}>
			<AccordionItem value="one">
				<AccordionTrigger>One</AccordionTrigger>
				<AccordionPanel>First</AccordionPanel>
			</AccordionItem>
			<AccordionItem value="two">
				<AccordionTrigger>Two</AccordionTrigger>
				<AccordionPanel>Second</AccordionPanel>
			</AccordionItem>
		</Accordion>
	)

	it('names the section that closed', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(accordion({ value: 'two', onCloseComplete }))

		expect(onCloseComplete).not.toHaveBeenCalled()

		rerender(accordion({ value: '', onCloseComplete }))

		expect(onCloseComplete).toHaveBeenCalledExactlyOnceWith('two')
	})

	it('reports only the section that closed on a swap in a single accordion', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(accordion({ value: 'one', onCloseComplete }))

		rerender(accordion({ value: 'two', onCloseComplete }))

		// 'two' opens in the same pass, and its entry lands on the same handler; the
		// definition gate keeps it out.
		expect(onCloseComplete).toHaveBeenCalledExactlyOnceWith('one')
	})

	it('says nothing for a section that mounts already closed', () => {
		const onCloseComplete = vi.fn()

		renderUI(accordion({ value: '', onCloseComplete }))

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})

describe('structure roots pass native props through', () => {
	// Eight structure roots were closed prop bags while six siblings spread. One
	// test covers them all, because the rule is one rule: a root takes native
	// attributes and a `ref`, and its own resolved wiring still wins.
	it('spreads a consumer id and data attribute onto the root element', () => {
		const { container } = renderUI(
			<Accordion id="a11y-accordion" data-testid="acc">
				<AccordionItem value="one">
					<AccordionTrigger>One</AccordionTrigger>
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		const root = bySlot(container, 'accordion')

		expect(root).toHaveAttribute('id', 'a11y-accordion')

		expect(root).toHaveAttribute('data-testid', 'acc')
	})

	it('joins a consumer ref to the root, and keeps the arrow keys', async () => {
		const user = setupUser()

		const ref = createRef<HTMLDivElement>()

		const { container } = renderUI(
			<Accordion ref={ref}>
				<AccordionItem value="one">
					<AccordionTrigger>One</AccordionTrigger>
					<AccordionPanel>Body one</AccordionPanel>
				</AccordionItem>
				<AccordionItem value="two">
					<AccordionTrigger>Two</AccordionTrigger>
					<AccordionPanel>Body two</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		expect(ref.current).toBe(bySlot(container, 'accordion'))

		// Roving reads the internal ref, which the consumer ref joins.
		act(() => screen.getByRole('button', { name: 'One' }).focus())

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('button', { name: 'Two' })).toHaveFocus()
	})

	it('spreads a consumer onKeyDown onto the root element', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Accordion onKeyDown={onKeyDown}>
				<AccordionItem value="one">
					<AccordionTrigger>One</AccordionTrigger>
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		fireEvent.keyDown(screen.getByRole('button', { name: 'One' }), { key: 'x' })

		expect(onKeyDown).toHaveBeenCalledTimes(1)
	})

	// React drops a boolean on an unknown attribute, and it warns once for each
	// name in a process, so neither shows a leak reliably. A string reaches the
	// DOM whenever the prop does.
	it('keeps `collapsible` off the root element', () => {
		const leak = { collapsible: 'leak' } as unknown as { collapsible: true }

		const { container } = renderUI(
			<Accordion {...leak}>
				<AccordionItem value="one">
					<AccordionTrigger>One</AccordionTrigger>
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		expect(bySlot(container, 'accordion')).not.toHaveAttribute('collapsible')
	})

	it('keeps the resolved data-slot against a consumer that passes its own', () => {
		const { container } = renderUI(
			// `data-slot` types through as any other `data-*` attribute; the root
			// writes its own after the spread, so the anchor survives the attempt.
			<Accordion data-slot="mine">
				<AccordionItem value="one">
					<AccordionTrigger>One</AccordionTrigger>
					<AccordionPanel>Body</AccordionPanel>
				</AccordionItem>
			</Accordion>,
		)

		expect(bySlot(container, 'accordion')).toBeInTheDocument()
	})
})
