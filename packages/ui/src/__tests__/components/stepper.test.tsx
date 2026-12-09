import type { ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
	Stepper,
	StepperDescription,
	StepperIndicator,
	StepperPanel,
	StepperPanels,
	StepperSeparator,
	StepperStep,
	StepperTitle,
} from '../../components/stepper'
import type { Mount } from '../../primitives/mount'
import {
	act,
	allBySlot,
	bySlot,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
	within,
} from '../helpers'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

/**
 * Gives a stepper with the steps 1, 2, and 3. The props go to the `Stepper`,
 * and `titles` holds the title of each step.
 */
function threeSteps(
	props: ComponentProps<typeof Stepper>,
	titles: [string, string, string] = ['One', 'Two', 'Three'],
) {
	return (
		<Stepper {...props}>
			{titles.map((title, index) => (
				<StepperStep key={title} value={index + 1}>
					<StepperTitle>{title}</StepperTitle>
				</StepperStep>
			))}
		</Stepper>
	)
}

describe('Stepper', () => {
	it('reads a display-only stepper as a list of its steps', () => {
		renderUI(
			<Stepper value={1}>
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
				<StepperSeparator />
				<StepperStep value={1}>
					<StepperTitle>Profile</StepperTitle>
				</StepperStep>
				<StepperSeparator />
				<StepperStep value={2}>
					<StepperTitle>Confirm</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const list = screen.getByRole('list', { name: 'Steps' })

		expect(list).not.toHaveAttribute('aria-orientation')

		const items = within(list).getAllByRole('listitem')

		expect(items).toHaveLength(3)

		expect(items[1]).toHaveAttribute('aria-current', 'step')

		expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
	})

	it('holds an ordered list of the step buttons in the toolbar of an interactive stepper', () => {
		renderUI(
			<Stepper defaultValue={0}>
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
				<StepperSeparator />
				<StepperStep value={1}>
					<StepperTitle>Profile</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const toolbar = screen.getByRole('toolbar', { name: 'Steps' })

		const list = within(toolbar).getByRole('list')

		expect(list.tagName).toBe('OL')

		// The separator is aria-hidden, so the list counts the steps only.
		const items = within(list).getAllByRole('listitem')

		expect(items).toHaveLength(2)

		expect(within(present(items[0], 'item')).getByRole('button')).toHaveAttribute(
			'aria-current',
			'step',
		)
	})

	it.for([
		{ mode: 'an interactive', props: { value: 0, onValueChange: () => {} } },
		{ mode: 'a display-only', props: { value: 0 } },
	])('gives className to the step row in $mode stepper', ({ props }) => {
		const { container } = renderUI(
			<Stepper {...props} orientation="horizontal" className="justify-center px-0">
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		// The row is the flex list of the steps. A class such as px-0 must
		// replace the padding of the row, not land on a wrapper around it.
		const row = present(container.querySelector('ol'), 'row')

		expect(row).toHaveClass('justify-center', 'px-0')

		expect(row).not.toHaveClass('px-4')
	})

	it('roves the arrow keys across the step buttons inside the list', async () => {
		renderUI(
			<Stepper defaultValue={0} orientation="horizontal">
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
				<StepperSeparator />
				<StepperStep value={1}>
					<StepperTitle>Profile</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const [first, second] = screen.getAllByRole('button')

		expect(first?.tabIndex).toBe(0)

		expect(second?.tabIndex).toBe(-1)

		first?.focus()

		fireEvent.keyDown(present(first, 'first step'), { key: 'ArrowRight' })

		expect(document.activeElement).toBe(second)
	})

	// The title and the separator read no context, so they render in React Server Components.
	it('renders a title and a separator outside a stepper', () => {
		const html = renderToString(
			<ol>
				<StepperSeparator />
				<li>
					<StepperTitle>Account</StepperTitle>
				</li>
			</ol>,
		)

		expect(html).toContain('data-slot="stepper-separator"')

		expect(html).toContain('data-slot="stepper-title"')
	})

	it('runs the onKeyDown of the consumer, and roving still moves the focus', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Stepper defaultValue={0} orientation="horizontal" onKeyDown={onKeyDown}>
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
				<StepperSeparator />
				<StepperStep value={1}>
					<StepperTitle>Profile</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const [first, second] = screen.getAllByRole('button')

		first?.focus()

		fireEvent.keyDown(present(first, 'first step'), { key: 'ArrowRight' })

		expect(onKeyDown).toHaveBeenCalledOnce()

		expect(document.activeElement).toBe(second)
	})

	it('runs the onKeyDown of the consumer on a display-only stepper', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Stepper value={0} onKeyDown={onKeyDown}>
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
					<StepperDescription>
						<a href="/terms">Terms</a>
					</StepperDescription>
				</StepperStep>
			</Stepper>,
		)

		fireEvent.keyDown(screen.getByRole('link', { name: 'Terms' }), { key: 'Enter' })

		expect(onKeyDown).toHaveBeenCalledOnce()
	})

	it('takes an aria-label, so two steppers on one page have distinct names', () => {
		renderUI(
			<>
				<Stepper value={0} aria-label="Checkout">
					<StepperStep value={0}>
						<StepperTitle>Cart</StepperTitle>
					</StepperStep>
				</Stepper>
				<Stepper value={0} aria-label="Onboarding">
					<StepperStep value={0}>
						<StepperTitle>Profile</StepperTitle>
					</StepperStep>
				</Stepper>
			</>,
		)

		expect(screen.getByRole('list', { name: 'Checkout' })).toBeInTheDocument()

		expect(screen.getByRole('list', { name: 'Onboarding' })).toBeInTheDocument()
	})
})

describe('StepperTitle', () => {
	it('renders with data-slot="stepper-title"', () => {
		const { container } = renderUI(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>My Step</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-title')).toBeInTheDocument()

		expect(screen.getByText('My Step')).toBeInTheDocument()
	})
})

describe('StepperDescription', () => {
	it('renders with data-slot="stepper-description"', () => {
		const { container } = renderUI(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
					<StepperDescription>Details</StepperDescription>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-description')).toBeInTheDocument()

		expect(screen.getByText('Details')).toBeInTheDocument()
	})
})

describe('StepperIndicator', () => {
	it.each(['horizontal', 'vertical'] as const)(
		'names each step state for assistive tech after its title (%s)',
		(orientation) => {
			const { container } = renderUI(threeSteps({ value: 2, onValueChange: () => {}, orientation }))

			// The query takes buttons only, so it also proves that a step with a
			// handler is a button.
			const steps = Array.from(
				container.querySelectorAll<HTMLButtonElement>('button[data-slot="stepper-step"]'),
			)

			// Completed/current/upcoming differ visually by color and the checkmark
			// glyph only (WCAG 1.4.1); each step's name must carry its state. The
			// state follows the title, so the name does not start with a comma.
			expect(steps[0]).toHaveAccessibleName('One, completed')

			// The current step takes its state from aria-current="step", which AT
			// reads as "current step". A suffix in the name would read it twice.
			expect(steps[1]).toHaveAttribute('aria-current', 'step')

			expect(steps[1]).toHaveAccessibleName('Two')

			expect(steps[2]).toHaveAccessibleName('Three, not started')
		},
	)

	it('reads the state after the title and description of a display-only step', () => {
		const { container } = renderUI(
			<Stepper value={2}>
				<StepperStep value={1}>
					<StepperTitle>One</StepperTitle>
					<StepperDescription>First</StepperDescription>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-step')).toHaveTextContent(/^OneFirst, completed$/)
	})

	it('draws a checkmark on a completed step, and none on the others', () => {
		const { container } = renderUI(threeSteps({ value: 2 }))

		const marks = allBySlot(container, 'stepper-indicator').map(
			(indicator) => indicator.querySelector('svg') !== null,
		)

		expect(marks).toEqual([true, false, false])
	})

	it('replaces the checkmark of a completed step with its children', () => {
		const { container } = renderUI(
			<Stepper value={2}>
				<StepperStep value={1}>
					<StepperIndicator>1</StepperIndicator>
					<StepperTitle>One</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const indicator = bySlot(container, 'stepper-indicator')

		expect(indicator?.querySelector('svg')).toBeNull()

		expect(indicator).toHaveTextContent(/^1$/)
	})

	it('names a numbered step with its number, its title, and then its state', () => {
		const { container } = renderUI(
			<Stepper value={0} onValueChange={() => {}}>
				<StepperStep value={1}>
					<StepperIndicator>2</StepperIndicator>
					<StepperTitle>Two</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(container.querySelector('button')).toHaveAccessibleName(/^2\s?Two, not started$/)
	})
})

describe('StepperStep invalid', () => {
	function renderSteps() {
		return renderUI(
			<Stepper value={2} onValueChange={() => {}}>
				<StepperStep value={1} invalid>
					<StepperTitle>One</StepperTitle>
				</StepperStep>
				<StepperStep value={2} invalid>
					<StepperTitle>Two</StepperTitle>
				</StepperStep>
				<StepperStep value={3}>
					<StepperTitle>Three</StepperTitle>
				</StepperStep>
			</Stepper>,
		)
	}

	it('stamps data-invalid on an invalid step only, in any state', () => {
		const { container } = renderSteps()

		const steps = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="stepper-step"]'))

		expect(steps.map((step) => step.hasAttribute('data-invalid'))).toEqual([true, true, false])

		// Orthogonal to the state: the completed and the current step both carry it.
		expect(steps.map((step) => step.getAttribute('data-state'))).toEqual([
			'completed',
			'current',
			'upcoming',
		])
	})

	it('names the problem for assistive tech, not by colour alone', () => {
		const { container } = renderSteps()

		const steps = Array.from(
			container.querySelectorAll<HTMLButtonElement>('button[data-slot="stepper-step"]'),
		)

		expect(steps[0]).toHaveAccessibleName(expect.stringContaining('completed, needs attention'))

		expect(steps[1]).toHaveAccessibleName(/Two, needs attention$/)

		expect(steps[2]).not.toHaveAccessibleName(expect.stringContaining('needs attention'))
	})

	it('shows a mark in the dot of an invalid step, hidden from assistive tech', () => {
		const { container } = renderSteps()

		const steps = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="stepper-step"]'))

		const marks = steps.map((step) => step.querySelector('[data-slot="stepper-invalid-mark"]'))

		expect(marks.map((mark) => mark?.textContent ?? null)).toEqual(['!', '!', null])

		expect(marks[0]).toHaveAttribute('aria-hidden', 'true')
	})

	it('shows the mark in place of the content of the indicator', () => {
		const { container } = renderUI(
			<Stepper value={0}>
				<StepperStep value={0} invalid>
					<StepperIndicator>2</StepperIndicator>
					<StepperTitle>Two</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-indicator')).toHaveTextContent(/^!$/)
	})

	it('marks a display-only step too', () => {
		const { container } = renderUI(
			<Stepper value={0}>
				<StepperStep value={0} invalid>
					<StepperTitle>One</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-step')).toHaveAttribute('data-invalid', '')
	})
})

describe('StepperPanel', () => {
	it('renders matching panel content', () => {
		renderUI(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperPanels>
					<StepperPanel value={1}>Panel Content</StepperPanel>
				</StepperPanels>
			</Stepper>,
		)

		expect(screen.getByText('Panel Content')).toBeInTheDocument()
	})

	it('keeps its derived id when a consumer supplies a competing one', () => {
		const { container } = renderUI(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperPanels>
					<StepperPanel value={1} id="mine" aria-labelledby="theirs">
						Panel Content
					</StepperPanel>
				</StepperPanels>
			</Stepper>,
		)

		const panel = bySlot(container, 'stepper-panel')

		// The StepperStep derives the same id from the shared baseId, so the
		// panel keeps it. Assert it is present, not merely that `mine` lost:
		// a bare `not.toHaveAttribute` also passes when the attribute is gone.
		expect(panel?.id).toBeTruthy()

		expect(panel?.id).not.toBe('mine')
	})

	it('returns null when value does not match the current step', () => {
		renderUI(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperPanels>
					<StepperPanel value={2}>Hidden</StepperPanel>
				</StepperPanels>
			</Stepper>,
		)

		expect(screen.queryByText('Hidden')).not.toBeInTheDocument()
	})

	it('associates the current step with its panel', () => {
		const { container } = renderUI(
			<Stepper value={1} onValueChange={() => {}}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperPanels>
					<StepperPanel value={1}>Panel Content</StepperPanel>
				</StepperPanels>
			</Stepper>,
		)

		const step = screen.getByRole('button')

		const panel = bySlot(container, 'stepper-panel')

		expect(step.getAttribute('aria-controls')).toBe(panel?.id)
	})

	it('adds no region landmark, as a CollapsePanel adds none', () => {
		renderUI(
			<Stepper value={1} onValueChange={() => {}}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperPanels>
					<StepperPanel value={1}>Panel Content</StepperPanel>
				</StepperPanels>
			</Stepper>,
		)

		expect(screen.queryByRole('region')).not.toBeInTheDocument()

		expect(screen.getByText('Panel Content')).not.toHaveAttribute('aria-labelledby')
	})
})

describe('StepperStep interactive mode', () => {
	it('calls onValueChange when an interactive step is clicked', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Stepper value={1} onValueChange={onValueChange}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperStep value={2}>
					<StepperTitle>Step 2</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const second = allBySlot(container, 'stepper-step')[1] as HTMLButtonElement

		fireEvent.click(second)

		expect(onValueChange).toHaveBeenCalledWith(2)
	})

	it('disables upcoming steps in linear mode', () => {
		const { container } = renderUI(
			<Stepper value={1} linear onValueChange={() => {}}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
				<StepperStep value={2}>
					<StepperTitle>Step 2</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const buttons = allBySlot(container, 'stepper-step')

		expect(buttons[1]).toBeDisabled()
	})

	it('respects an explicit disabled prop on a step', () => {
		const { container } = renderUI(
			<Stepper value={1} onValueChange={() => {}}>
				<StepperStep value={1} disabled>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-step')).toBeDisabled()
	})

	it('marks a disabled non-interactive step with data-disabled', () => {
		const { container } = renderUI(
			<Stepper value={1}>
				<StepperStep value={1} disabled>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const el = bySlot(container, 'stepper-step')

		expect(el?.tagName).toBe('LI')

		expect(el).toHaveAttribute('data-disabled', '')
	})

	it('partitions vertical-orientation children so non-indicator content lives in stepper-content', () => {
		const { container } = renderUI(
			<Stepper value={1} orientation="vertical">
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		expect(bySlot(container, 'stepper-content')).toBeInTheDocument()
	})

	// Asserted against `renderToString`, because the server render is the first paint.
	it('renders a vertical row at each width when orientation is not set', () => {
		const html = renderToString(
			<Stepper value={1}>
				<StepperStep value={1}>
					<StepperTitle>Step 1</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const rootTag = html.match(/<ol[^>]*data-slot="stepper"[^>]*>/)?.[0] ?? ''

		expect(rootTag).toContain('flex-col')

		expect(rootTag).toContain('data-orientation="vertical"')

		expect(rootTag).not.toContain('sm:flex-row')

		expect(html).toContain('data-slot="stepper-content"')
	})

	it('passes the current state through to descendants', () => {
		const { container } = renderUI(threeSteps({ value: 2 }))

		const states = allBySlot(container, 'stepper-step').map((el) => el.getAttribute('data-state'))

		expect(states).toEqual(['completed', 'current', 'upcoming'])
	})
})

describe('Stepper keyboard navigation', () => {
	function renderStepper() {
		const { container } = renderUI(
			<Stepper value={1} orientation="horizontal" onValueChange={() => {}}>
				<StepperStep value={1}>
					<StepperTitle>One</StepperTitle>
				</StepperStep>
				<StepperStep value={2} disabled>
					<StepperTitle>Two</StepperTitle>
				</StepperStep>
				<StepperStep value={3}>
					<StepperTitle>Three</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		return allBySlot(container, 'stepper-step')
	}

	it('moves focus across steps with arrows, skipping the disabled step', async () => {
		const user = setupUser()

		const steps = renderStepper()

		act(() => steps[0]?.focus())

		await user.keyboard('{ArrowRight}')

		expect(steps[2]).toHaveFocus()

		await user.keyboard('{Home}')

		expect(steps[0]).toHaveFocus()

		await user.keyboard('{End}')

		expect(steps[2]).toHaveFocus()
	})

	it('makes the step row a single Tab stop seated on the current step', () => {
		const { container } = renderUI(threeSteps({ value: 3, onValueChange: () => {} }))

		const steps = allBySlot(container, 'stepper-step')

		// value=3 → the third step is current and holds the only tab stop.
		expect(steps.map((s) => s.tabIndex)).toEqual([-1, -1, 0])
	})

	it('navigates uncontrolled from defaultValue', async () => {
		const user = setupUser()

		renderUI(
			<Stepper defaultValue={0}>
				<StepperStep value={0}>One</StepperStep>
				<StepperStep value={1}>Two</StepperStep>
			</Stepper>,
		)

		// Uncontrolled: no `value`/`onValueChange`, yet the steps are interactive
		// and the stepper owns the index.
		expect(screen.getByRole('button', { name: /One/ })).toHaveAttribute('aria-current', 'step')

		await user.click(screen.getByRole('button', { name: /Two/ }))

		expect(screen.getByRole('button', { name: /Two/ })).toHaveAttribute('aria-current', 'step')
	})

	it('stays a display-only readout with a value and no handler', () => {
		renderUI(
			<Stepper value={0}>
				<StepperStep value={0}>One</StepperStep>
				<StepperStep value={1}>Two</StepperStep>
			</Stepper>,
		)

		// No way to advance, so steps render inert rather than as buttons.
		expect(screen.queryByRole('button', { name: /Two/ })).not.toBeInTheDocument()
	})

	describe('mount policy', () => {
		function Flow({ mount }: { mount?: Mount }) {
			return (
				<Stepper defaultValue={0} mount={mount}>
					<StepperStep value={0}>
						<StepperTitle>One</StepperTitle>
					</StepperStep>
					<StepperStep value={1}>
						<StepperTitle>Two</StepperTitle>
					</StepperStep>
					<StepperPanels>
						<StepperPanel value={0}>
							<input data-testid="first" defaultValue="" />
						</StepperPanel>
						<StepperPanel value={1}>Second panel</StepperPanel>
					</StepperPanels>
				</Stepper>
			)
		}

		const step = (name: string) => screen.getByRole('button', { name: new RegExp(name) })

		it('discards the outgoing panel by default', async () => {
			const user = setupUser()

			renderUI(<Flow />)

			await user.type(screen.getByTestId('first'), 'typed')

			await user.click(step('Two'))

			expect(screen.queryByTestId('first')).not.toBeInTheDocument()

			await user.click(step('One'))

			expect(screen.getByTestId<HTMLInputElement>('first').value).toBe('')
		})

		it('mount="lazy" carries panel state back across a step change', async () => {
			const user = setupUser()

			renderUI(<Flow mount="lazy" />)

			// The second step has never been visited, so its panel is absent.
			expect(screen.queryByText('Second panel')).not.toBeInTheDocument()

			await user.type(screen.getByTestId('first'), 'typed')

			await user.click(step('Two'))

			// Held hidden rather than unmounted: the panel has no transition to
			// wait on, so the hold applies on the step change itself.
			expect(screen.getByTestId('first')).not.toBeVisible()

			await user.click(step('One'))

			expect(screen.getByTestId<HTMLInputElement>('first').value).toBe('typed')
		})

		// The panel of a step off screen rests in a hidden Activity, which the
		// server does not render. The client names it no more than the server, so
		// the two agree.
		it('mount="always" lets only the current step reference its panel', () => {
			renderUI(<Flow mount="always" />)

			const panels = allBySlot(document.body, 'stepper-panel')

			expect(panels).toHaveLength(2)

			expect(step('One')).toControl(panels[0])

			expect(step('Two')).not.toHaveAttribute('aria-controls')
		})

		// The server renders nothing for a hidden Activity, so the panel of an
		// upcoming step is not in the server markup. Only the current step can
		// point at its panel there.
		it('mount="always" keeps aria-controls out of the server markup of a step off screen', () => {
			const markup = serverMarkup(<Flow mount="always" />)

			const steps = allBySlot(markup, 'stepper-step')

			expect(steps).toHaveLength(2)

			expect(allBySlot(markup, 'stepper-panel')).toHaveLength(1)

			expect(steps[0]).toControl(getSlot(markup, 'stepper-panel'))

			expect(steps[1]).not.toHaveAttribute('aria-controls')
		})

		it('mount="always" hydrates with no mismatch, and a step off screen names no panel after it', () => {
			const { onRecoverableError, consoleError } = hydrateServerRender(<Flow mount="always" />)

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(step('Two')).not.toHaveAttribute('aria-controls')
		})

		it('mount="lazy" leaves an unvisited step without a dangling reference', () => {
			renderUI(<Flow mount="lazy" />)

			expect(step('Two')).not.toHaveAttribute('aria-controls')
		})
	})
})
