import { ChevronLeft, Search } from 'lucide-react'
import { createRef } from 'react'
import type { Mock } from 'vitest'
import { describe, expect, it, vi } from 'vitest'
import { Button, ButtonSkeleton } from '../../components/button'
import { Icon } from '../../components/icon'
import { Input } from '../../components/input'
import { cn } from '../../core/cn'
import { ControlScope } from '../../primitives/control/context'
import { HeadlessProvider } from '../../providers/headless'
import { LocaleProvider } from '../../providers/locale'
import { k } from '../../recipes/kata/button'
import {
	act,
	bySlot,
	fireEvent,
	getSlot,
	present,
	readDensityStep,
	renderUI,
	screen,
	setupUser,
} from '../helpers'
import { findSteps } from '../helpers/class-stops'
import { expectInlineSkeleton } from '../helpers/inline-skeleton'

describe('Button', () => {
	it('renders a button element with data-slot', () => {
		const { container } = renderUI(<Button>Click me</Button>)

		const button = bySlot(container, 'button')

		expect(button).toBeInTheDocument()

		expect(button?.tagName).toBe('BUTTON')
	})

	it('defaults to the native submit type without emitting a type attribute', () => {
		const { container } = renderUI(<Button>Submit</Button>)

		const button = getSlot<HTMLButtonElement>(container, 'button')

		// No explicit attribute: the DOM applies the native `submit` default, so
		// the IDL property reads `submit` while the attribute stays absent.
		expect(button).not.toHaveAttribute('type')

		expect(button.type).toBe('submit')
	})

	it('keeps the classes of the link recipe off a link', () => {
		const { container } = renderUI(<Button href="/next">Next</Button>)

		const anchor = getSlot(container, 'button')

		expect(anchor.tagName).toBe('A')

		// The link recipe gives a link `inline` and the text color around it. A
		// Button takes its display and its color from its own recipe.
		expect(anchor.className).toBe(cn(k({}).base))

		expect(anchor).not.toHaveAttribute('type')
	})

	it('renders a headless link with no recipe classes', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<Button href="/next">Next</Button>
			</HeadlessProvider>,
		)

		const anchor = getSlot(container, 'button')

		expect(anchor.tagName).toBe('A')

		expect(anchor).not.toHaveAttribute('class')
	})

	it('makes a link with a size a density scope', () => {
		const { container } = renderUI(
			<Button href="/next" size="lg">
				Next
			</Button>,
		)

		expect(getSlot(container, 'button')).toHaveAttribute('data-density', 'lg')
	})

	it('forwards an explicit type, overriding the submit default', () => {
		const { container } = renderUI(<Button type="button">Action</Button>)

		expect(bySlot(container, 'button')).toHaveAttribute('type', 'button')
	})

	it('forwards click handler', () => {
		const onClick = vi.fn()

		const { container } = renderUI(<Button onClick={onClick}>Click</Button>)

		fireEvent.click(getSlot(container, 'button'))

		expect(onClick).toHaveBeenCalledOnce()
	})

	it('forwards ref to the button element', () => {
		const ref = createRef<HTMLButtonElement>()

		renderUI(<Button ref={ref}>Click</Button>)

		expect(ref.current).toBeInstanceOf(HTMLButtonElement)
	})

	it('forwards ref to the anchor element when href is provided', () => {
		const ref = createRef<HTMLAnchorElement>()

		renderUI(
			<Button href="/about" ref={ref}>
				About
			</Button>,
		)

		expect(ref.current).toBeInstanceOf(HTMLAnchorElement)
	})

	it('disables the button when disabled prop is set', () => {
		const { container } = renderUI(<Button disabled>No</Button>)

		const button = bySlot(container, 'button')

		expect(button).toBeDisabled()
	})

	it('keeps the focus of a button that disables while it holds the focus', () => {
		const onClick = vi.fn()

		const { container, rerender } = renderUI(<Button onClick={onClick}>Next</Button>)

		const button = getSlot(container, 'button')

		act(() => button.focus())

		rerender(
			<Button disabled onClick={onClick}>
				Next
			</Button>,
		)

		expect(document.activeElement).toBe(button)

		expect(button).not.toBeDisabled()

		expect(button).toHaveAttribute('aria-disabled', 'true')

		expect(button).toHaveAttribute('tabindex', '-1')

		fireEvent.click(button)

		expect(onClick).not.toHaveBeenCalled()

		act(() => button.blur())

		expect(button).toBeDisabled()

		expect(button).not.toHaveAttribute('aria-disabled')
	})

	/**
	 * A loading button or link is out of the tab order, and it cancels a click
	 * before the `onClick` of the consumer runs.
	 */
	const expectGated = vi.defineHelper((element: HTMLElement, onClick: Mock) => {
		expect(element).toHaveAttribute('aria-disabled', 'true')

		expect(element).toHaveAttribute('aria-busy', 'true')

		expect(element).toHaveAttribute('tabindex', '-1')

		expect(fireEvent.click(element)).toBe(false)

		expect(onClick).not.toHaveBeenCalled()
	})

	it('gates a loading button: enabled for its focus, no onClick, no form submission', () => {
		const onClick = vi.fn()

		const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		const { container } = renderUI(
			<form onSubmit={onSubmit}>
				<Button loading onClick={onClick}>
					Save
				</Button>
			</form>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'button')

		// A disabled button drops the focus that it has, so a loading button stays enabled.
		expect(button).toBeEnabled()

		expectGated(button, onClick)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('makes a button inert in a locked scope, and keeps it focusable', () => {
		const onClick = vi.fn()

		const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		const { container } = renderUI(
			<ControlScope locked>
				<form onSubmit={onSubmit}>
					<Button onClick={onClick}>Preview</Button>
				</form>
			</ControlScope>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'button')

		expect(button).toBeEnabled()

		expect(button).toHaveAttribute('aria-disabled', 'true')

		expect(button).toHaveAttribute('data-disabled')

		expect(button).not.toHaveAttribute('aria-busy')

		// It stays in the tab order, so the reader can find it.
		expect(button).not.toHaveAttribute('tabindex')

		button.focus()

		fireEvent.click(button)

		expect(onClick).not.toHaveBeenCalled()

		expect(onSubmit).not.toHaveBeenCalled()

		expect(button).toHaveFocus()
	})

	it('keeps a lockable={false} button live in a locked scope', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			<ControlScope locked>
				<Button lockable={false} onClick={onClick}>
					Cancel
				</Button>
			</ControlScope>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'button')

		expect(button).not.toHaveAttribute('aria-disabled')

		fireEvent.click(button)

		expect(onClick).toHaveBeenCalledOnce()
	})

	it('leaves a link live in a locked scope', () => {
		const { container } = renderUI(
			<ControlScope locked>
				<Button href="/about">About</Button>
			</ControlScope>,
		)

		expect(getSlot(container, 'button')).not.toHaveAttribute('aria-disabled')
	})

	it('makes a headless button inert in a locked scope', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			<HeadlessProvider>
				<ControlScope locked>
					<Button onClick={onClick}>Preview</Button>
				</ControlScope>
			</HeadlessProvider>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'button')

		expect(button).toHaveAttribute('aria-disabled', 'true')

		fireEvent.click(button)

		expect(onClick).not.toHaveBeenCalled()
	})

	it('gates a loading link: no navigation, no onClick, out of the tab order', () => {
		const onClick = vi.fn()

		const { container } = renderUI(
			<Button href="/about" loading onClick={onClick}>
				About
			</Button>,
		)

		const link = getSlot<HTMLAnchorElement>(container, 'button')

		// The canceled click prevents the navigation.
		expectGated(link, onClick)

		// A middle click opens a link in a new tab unless its own event is canceled.
		const auxNotCanceled = fireEvent(
			link,
			new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }),
		)

		expect(auxNotCanceled).toBe(false)
	})

	it('paints the zinc fill for a solid or soft button with the inherit color', () => {
		// `inherit` is a text color, and a text color cannot fill a button.
		renderUI(
			<>
				<Button variant="solid" color="inherit">
					Solid
				</Button>
				<Button variant="solid">Solid reference</Button>
				<Button variant="soft" color="inherit">
					Soft
				</Button>
				<Button variant="soft">Soft reference</Button>
			</>,
		)

		for (const name of ['Solid', 'Soft']) {
			expect(screen.getByRole('button', { name }).className).toBe(
				screen.getByRole('button', { name: `${name} reference` }).className,
			)
		}
	})

	it('renders a link button as the anchor itself, with no wrapper', () => {
		const { container } = renderUI(
			<Button href="/report.pdf" type="application/pdf">
				Report
			</Button>,
		)

		const anchor = getSlot<HTMLAnchorElement>(container, 'button')

		expect(anchor.tagName).toBe('A')

		expect(anchor).toHaveAttribute('href', '/report.pdf')

		expect(anchor).toHaveAttribute('type', 'application/pdf')

		// The anchor is the box that a parent lays out, so `flex-1` and the like reach it.
		expect(anchor.parentElement).toBe(container)
	})

	it('shows the spinner in place of the icon of a loading icon-only button', () => {
		renderUI(
			<Button aria-label="Search" loading>
				<Icon icon={<Search />} />
			</Button>,
		)

		const button = screen.getByRole('button', { name: 'Search' })

		expect(button.querySelector('[data-slot="loading-spinner"]')).toBeInTheDocument()

		// The icon stays in the tree for assistive technology, but takes no room.
		expect(button.querySelector('.sr-only [data-slot="icon"]')).toBeInTheDocument()
	})

	it('keeps the prefix and the suffix under the headless provider', () => {
		renderUI(
			<HeadlessProvider>
				<Button type="button" prefix={<span>Before</span>} suffix={<span>After</span>}>
					Label
				</Button>
			</HeadlessProvider>,
		)

		expect(screen.getByRole('button')).toHaveTextContent('BeforeLabelAfter')
	})

	// A button can sit in a line of text, so its skeleton has to be able to as well.
	it('stands in for a button inside a paragraph, as server markup and inline', () => {
		expectInlineSkeleton(<ButtonSkeleton size="sm" />)
	})

	// The skeleton takes the stepped radius of a button. A fixed radius matches the button only at
	// `md`.
	it('gives the skeleton the stepped radius of a button', () => {
		const { container } = renderUI(<ButtonSkeleton />)

		const { classList } = getSlot(container, 'placeholder')

		expect(classList).toContain('density-rounded-[1,1.5,2,2.5,3]')

		expect(classList).not.toContain('rounded-lg')
	})

	describe('size resolution', () => {
		// jsdom loads no stylesheet, so each test reads the step that the stepped
		// classes give the button from its density scopes (`readDensityStep`).
		// A control slot (`<Input>` prefix / suffix, `<SelectTrigger>` slots) is a
		// density scope one step below its host. A button in the slot reads that
		// step, whatever scope encloses the control.

		it('takes the step below its host control in a slot', () => {
			const { container } = renderUI(
				<div data-density="lg">
					<Input aria-label="Field" size="md" prefix={<Button>Slot</Button>} />
				</div>,
			)

			expect(readDensityStep(present(bySlot(container, 'button'), 'button'))).toBe('sm')
		})

		it('drops to xs in a slot of an sm control', () => {
			const { container } = renderUI(
				<Input aria-label="Field" size="sm" prefix={<Button>Slot</Button>} />,
			)

			expect(readDensityStep(present(bySlot(container, 'button'), 'button'))).toBe('xs')
		})

		it('explicit size prop still wins in a slot', () => {
			const { container } = renderUI(
				<Input aria-label="Field" size="lg" prefix={<Button size="md">Override</Button>} />,
			)

			expect(readDensityStep(present(bySlot(container, 'button'), 'button'))).toBe('md')
		})

		it('takes xl in an xl scope', () => {
			const { container } = renderUI(
				<div data-density="xl">
					<Button>Large</Button>
				</div>,
			)

			expect(readDensityStep(present(bySlot(container, 'button'), 'button'))).toBe('xl')

			// The stepped classes give `xl` a value of its own.
			expect(findSteps([k.config.slots.base.base], 'density-text-').xl).toBe('xl')
		})
	})

	describe('label detection', () => {
		// A labeled button carries `data-has-label`, which the recipe reads to
		// override py so the button matches same-size Input/Select height. An
		// icon-only button omits the attribute and keeps its square padding.
		it.for([
			['marks a text-only button as labeled', <Button key="text">Save</Button>, true],
			[
				'marks a button with an icon prefix and text as labeled',
				<Button key="prefix" prefix={<Icon icon={<Search />} />}>
					Search
				</Button>,
				true,
			],
			[
				'does not mark an icon-only button as labeled',
				<Button key="icon" aria-label="Search">
					<Icon icon={<Search />} />
				</Button>,
				false,
			],
			[
				'does not count a visually hidden name as a label',
				<Button key="hidden">
					<Icon icon={<Search />} />
					<span className="sr-only">Search</span>
				</Button>,
				false,
			],
			[
				'does not count a hidden span that names the button as a label',
				<Button key="hidden-attribute" aria-labelledby="search-name">
					<span id="search-name" hidden>
						Search
					</span>
					<Icon icon={<Search />} />
				</Button>,
				false,
			],
		] as const)('%s', ([, button, labeled]) => {
			const { container } = renderUI(button)

			expect(getSlot(container, 'button').hasAttribute('data-has-label')).toBe(labeled)
		})
	})
})

describe('Button in a locale', () => {
	it('names the loading spinner in a locale', () => {
		renderUI(
			<LocaleProvider locale="es-ES">
				<Button loading>Save</Button>
			</LocaleProvider>,
		)

		expect(screen.getByRole('status')).toHaveTextContent('Loading')
	})
})

// An icon-only button needs a name that a screen reader can read (WCAG 4.1.2).
describe('Button fallback name', () => {
	const icon = <Icon icon={Search} />

	it('takes the name of its icon', () => {
		renderUI(<Button>{icon}</Button>)

		expect(screen.getByRole('button')).toHaveAccessibleName('Search')
	})

	it('reads an icon name in sentence case', () => {
		renderUI(<Button prefix={<Icon icon={ChevronLeft} />} />)

		expect(screen.getByRole('button')).toHaveAccessibleName('Chevron left')
	})

	it('takes the name of an icon element', () => {
		renderUI(<Button>{<Icon icon={<ChevronLeft />} />}</Button>)

		expect(screen.getByRole('button')).toHaveAccessibleName('Chevron left')
	})

	it('takes the name of an icon in headless mode', () => {
		renderUI(
			<HeadlessProvider>
				<Button>{icon}</Button>
			</HeadlessProvider>,
		)

		expect(screen.getByRole('button')).toHaveAccessibleName('Search')
	})

	it('takes the text of its tooltip, which then adds no description', async () => {
		const user = setupUser()

		renderUI(<Button tooltip="Find a page">{icon}</Button>)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Find a page')

		const button = screen.getByRole('button')

		expect(button).toHaveAccessibleName('Find a page')

		expect(button).not.toHaveAttribute('aria-describedby')
	})

	it('takes the text of the object form of its tooltip', async () => {
		const user = setupUser()

		renderUI(<Button tooltip={{ content: 'Find a page', placement: 'bottom' }}>{icon}</Button>)

		await user.tab()

		expect(screen.getByRole('tooltip')).toHaveTextContent('Find a page')

		const button = screen.getByRole('button')

		expect(button).toHaveAccessibleName('Find a page')

		expect(button).not.toHaveAttribute('aria-describedby')
	})

	it('takes the name of its icon when the tooltip is not text', async () => {
		const user = setupUser()

		renderUI(<Button tooltip={<strong>Find a page</strong>}>{icon}</Button>)

		await user.tab()

		const button = screen.getByRole('button')

		expect(button).toHaveAccessibleName('Search')

		expect(button).toHaveAccessibleDescription('Find a page')
	})

	it('stays unnamed when its icon has no name', () => {
		renderUI(<Button>{<Icon icon={<svg />} />}</Button>)

		expect(screen.getByRole('button')).not.toHaveAttribute('aria-label')
	})

	it.each([
		['a text label', <Button key="a">Search</Button>],
		[
			'an aria-labelledby',
			<Button key="c" aria-labelledby="name">
				{icon}
			</Button>,
		],
		['a text suffix', <Button key="s" prefix={icon} suffix="Search" />],
		[
			'a title',
			<Button key="d" title="Search">
				{icon}
			</Button>,
		],
		[
			'a visually hidden name',
			<Button key="e">
				{icon}
				<span className="sr-only">Search</span>
			</Button>,
		],
		['an icon that names itself', <Button key="f">{<Icon icon={Search} label="Search" />}</Button>],
		[
			'an svg that names itself',
			<Button key="i">
				<svg aria-label="Search" />
			</Button>,
		],
		[
			'aria-hidden',
			<Button key="g" aria-hidden="true" tabIndex={-1}>
				{icon}
			</Button>,
		],
		[
			'a boolean aria-hidden',
			<Button key="j" aria-hidden tabIndex={-1}>
				{icon}
			</Button>,
		],
	])('adds no aria-label to a button with %s', (_, node) => {
		const { container } = renderUI(node)

		expect(container.querySelector('button')).not.toHaveAttribute('aria-label')
	})

	it('keeps its own aria-label, and the tooltip describes it', async () => {
		const user = setupUser()

		renderUI(
			<Button aria-label="Search" tooltip="Find a page">
				{icon}
			</Button>,
		)

		await user.tab()

		const button = screen.getByRole('button')

		expect(button).toHaveAttribute('aria-label', 'Search')

		expect(button).toHaveAccessibleDescription('Find a page')
	})

	it('names a hidden span that no aria-labelledby names from its icon', () => {
		renderUI(
			<Button>
				{icon}
				<span hidden>Find</span>
			</Button>,
		)

		expect(screen.getByRole('button')).toHaveAccessibleName('Search')
	})
})
