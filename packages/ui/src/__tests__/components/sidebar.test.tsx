import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import {
	Sidebar,
	SidebarBody,
	SidebarHeader,
	SidebarItem,
	SidebarLabel,
	SidebarList,
	useSidebarMini,
} from '../../components/sidebar'
import { OffcanvasContext } from '../../primitives/offcanvas'
import {
	allBySlot,
	attach,
	bySlot,
	fireEvent,
	getSlot,
	readDensityStep,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
} from '../helpers'
import { hydrate } from '../helpers/hydrate'

describe('Sidebar', () => {
	it('renders with data-slot="sidebar" and a default aria-label', () => {
		const { container } = renderUI(<Sidebar>content</Sidebar>)

		const el = bySlot(container, 'sidebar')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('NAV')

		expect(bySlot(container, 'sidebar')).toHaveAttribute('aria-label', 'Sidebar')
	})

	// Roving is a keyboard model no consumer switches off, so a consumer
	// `preventDefault()` does not cancel it (CONVENTIONS.md §3.9).
	it('runs a consumer onKeyDown before roving, which still moves focus when it prevents the default', () => {
		const seen: [boolean, Element | null][] = []

		const { container } = renderUI(
			<Sidebar
				onKeyDown={(event) => {
					seen.push([event.defaultPrevented, document.activeElement])

					event.preventDefault()
				}}
			>
				<SidebarItem>Home</SidebarItem>
				<SidebarItem>Settings</SidebarItem>
			</Sidebar>,
		)

		const items = allBySlot(container, 'sidebar-item-inner')

		items[0]?.focus()

		fireEvent.keyDown(getSlot(container, 'sidebar'), { key: 'ArrowDown' })

		expect(seen).toEqual([[false, items[0]]])

		expect(items[1]).toHaveFocus()
	})

	it('forwards a consumer ref without losing roving navigation', () => {
		const ref = createRef<HTMLElement>()

		const { container } = renderUI(
			<Sidebar ref={ref}>
				<SidebarItem>Home</SidebarItem>
				<SidebarItem>Settings</SidebarItem>
			</Sidebar>,
		)

		const nav = getSlot(container, 'sidebar')

		const items = allBySlot(container, 'sidebar-item-inner')

		expect(ref.current).toBe(nav)

		items[0]?.focus()

		fireEvent.keyDown(nav, { key: 'ArrowDown' })

		expect(items[1]).toHaveFocus()
	})

	it('roves into affix actions with Left/Right and back to items with Up/Down', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem>Home</SidebarItem>
				<SidebarItem
					prefix={<button type="button">drag</button>}
					suffix={<button type="button">more</button>}
				>
					Settings
				</SidebarItem>
			</Sidebar>,
		)

		const nav = getSlot(container, 'sidebar')

		const items = allBySlot(container, 'sidebar-item-inner')

		items[1]?.focus()

		fireEvent.keyDown(nav, { key: 'ArrowRight' })

		expect(screen.getByRole('button', { name: 'more' })).toHaveFocus()

		fireEvent.keyDown(nav, { key: 'ArrowLeft' })

		expect(items[1]).toHaveFocus()

		fireEvent.keyDown(nav, { key: 'ArrowLeft' })

		expect(screen.getByRole('button', { name: 'drag' })).toHaveFocus()

		// Main-axis arrows move from the action to the adjacent row's item.
		fireEvent.keyDown(nav, { key: 'ArrowUp' })

		expect(items[0]).toHaveFocus()
	})

	it('keeps affix actions out of the Tab order', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem suffix={<button type="button">more</button>}>Home</SidebarItem>
			</Sidebar>,
		)

		const action = screen.getByRole('button', { name: 'more' })

		expect(action.tabIndex).toBe(-1)

		// Focusing the action keeps the resting Tab stop on the item.
		action.focus()

		const inner = bySlot(container, 'sidebar-item-inner') as HTMLButtonElement | null

		expect(inner?.tabIndex).toBe(0)
	})

	it('is a single Tab stop seated on the current page', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem>Home</SidebarItem>
				<SidebarItem current>Settings</SidebarItem>
				<SidebarItem>Help</SidebarItem>
			</Sidebar>,
		)

		const items = allBySlot(container, 'sidebar-item-inner')

		// The nav is one Tab stop, resting on the current page rather than one
		// stop per item.
		expect(items.map((b) => b.tabIndex)).toEqual([-1, 0, -1])
	})

	it('marks a current link as the page, and a current button as the current view', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem href="/home" current>
					Home
				</SidebarItem>
				<SidebarItem current>Settings</SidebarItem>
			</Sidebar>,
		)

		const [link, button] = allBySlot(container, 'sidebar-item-inner')

		expect(link).toHaveAttribute('aria-current', 'page')

		// A button switches a view in the page, so it is not the current page.
		expect(button).toHaveAttribute('aria-current', 'true')
	})

	it('makes only the row that is current at its mount the initial scroll target', () => {
		const items = (current: string) => (
			<Sidebar>
				{['Home', 'Settings', 'Help'].map((name) => (
					<SidebarItem key={name} current={name === current}>
						{name}
					</SidebarItem>
				))}
			</Sidebar>
		)

		const { container, rerender } = renderUI(items('Settings'))

		const targets = () =>
			allBySlot(container, 'sidebar-item-inner').map((b) => b.hasAttribute('data-initial-target'))

		expect(targets()).toEqual([false, true, false])

		// A selection is not a mount, so no row is a target, and a browser that
		// applies a new target again does not scroll the sidebar.
		rerender(items('Help'))

		expect(targets()).toEqual([false, false, false])

		// The row that was current at its mount does not take the target again.
		rerender(items('Settings'))

		expect(targets()).toEqual([false, false, false])
	})
})

describe('Sidebar mini', () => {
	it('marks the nav with data-mini', () => {
		const { container } = renderUI(<Sidebar mini>content</Sidebar>)

		expect(bySlot(container, 'sidebar')).toHaveAttribute('data-mini')
	})

	it('omits data-mini by default', () => {
		const { container } = renderUI(<Sidebar>content</Sidebar>)

		expect(bySlot(container, 'sidebar')).not.toHaveAttribute('data-mini')
	})

	it('backs items with a label tooltip', async () => {
		// A hover-capable pointer.
		stubMatchMedia(() => true)

		const user = setupUser()

		const { container } = renderUI(
			<Sidebar mini>
				<SidebarItem icon={<svg aria-hidden="true" />}>
					<SidebarLabel>Home</SidebarLabel>
				</SidebarItem>
			</Sidebar>,
		)

		const inner = getSlot(container, 'sidebar-item-inner')

		// The trigger clones onto the item button itself, keeping its slot.
		expect(inner.tagName).toBe('BUTTON')

		// A keyboard focus opens the tooltip.
		await user.tab()

		expect(inner).toHaveFocus()

		expect(bySlot(document.body, 'tooltip-content')).toBeInTheDocument()

		expect(bySlot(document.body, 'tooltip-content')).toHaveTextContent('Home')
	})

	it('surfaces only the SidebarLabel in the tooltip', async () => {
		stubMatchMedia(() => true)

		const user = setupUser()

		const { container } = renderUI(
			<Sidebar mini>
				<SidebarItem>
					<SidebarLabel>Home</SidebarLabel>
					<span>New</span>
				</SidebarItem>
			</Sidebar>,
		)

		const inner = getSlot(container, 'sidebar-item-inner')

		// A keyboard focus opens the tooltip.
		await user.tab()

		expect(inner).toHaveFocus()

		expect(bySlot(document.body, 'tooltip-content')).toBeInTheDocument()

		const tooltip = bySlot(document.body, 'tooltip-content')

		// The portal escapes the rail's group-scoped hiding, so the surface
		// must not echo non-label children (actions, affix helpers).
		expect(tooltip).toHaveTextContent('Home')

		expect(tooltip).not.toHaveTextContent('New')
	})

	// The drawer of a layout provides the offcanvas close handle, and the
	// sidebar keeps its full layout inside it.
	const inDrawer = (children: React.ReactNode) => (
		<OffcanvasContext value={{ close: vi.fn() }}>{children}</OffcanvasContext>
	)

	it('keeps plain items in the drawer of a layout', async () => {
		stubMatchMedia(() => true)

		const user = setupUser()

		const { container } = renderUI(
			inDrawer(
				<Sidebar mini>
					<SidebarItem icon={<svg aria-hidden="true" />}>
						<SidebarLabel>Home</SidebarLabel>
					</SidebarItem>
				</Sidebar>,
			),
		)

		expect(bySlot(container, 'sidebar')).not.toHaveAttribute('data-mini')

		const inner = getSlot(container, 'sidebar-item-inner')

		await user.click(inner)

		expect(bySlot(document.body, 'tooltip-content')).toBeNull()
	})

	it('keeps the label in the rail via sr-only rather than removing it', () => {
		const { container } = renderUI(
			<Sidebar mini>
				<SidebarItem>
					<SidebarLabel>Home</SidebarLabel>
				</SidebarItem>
			</Sidebar>,
		)

		// Visually collapsed on the rail, still in the accessible name.
		expect(bySlot(container, 'sidebar-label')?.className).toContain(
			'group-data-mini/sidebar:sr-only',
		)
	})

	it('squares items to the rail width', () => {
		const { container } = renderUI(
			<Sidebar mini>
				<SidebarItem>
					<SidebarLabel>Home</SidebarLabel>
				</SidebarItem>
			</Sidebar>,
		)

		// Height follows the rail width, so items stay uniform squares even
		// when icon glyph aspect ratios differ.
		expect(bySlot(container, 'sidebar-item-inner')?.className).toContain(
			'group-data-mini/sidebar:aspect-square',
		)
	})

	// The root took a render prop for this once, and it was the library's one
	// root render prop. The context it already broadcast does the same work, so
	// the cases below read it instead.
	function Branch() {
		return <span data-testid="branch">{useSidebarMini() ? 'rail' : 'full'}</span>
	}

	// The state reads no width, so the narrow viewport changes no row.
	it.for([
		{
			name: 'resolves mini to true at each width, for a descendant reading the context',
			element: (
				<Sidebar mini>
					<Branch />
				</Sidebar>
			),
			expected: 'rail',
		},
		{
			name: 'resolves mini to false in the drawer of a layout',
			element: inDrawer(
				<Sidebar mini>
					<Branch />
				</Sidebar>,
			),
			expected: 'full',
		},
		{
			name: 'resolves mini to false when the prop is unset',
			element: (
				<Sidebar>
					<Branch />
				</Sidebar>
			),
			expected: 'full',
		},
	])('$name', ({ element, expected }) => {
		stubMatchMedia(() => false)

		renderUI(element)

		expect(screen.getByTestId('branch')).toHaveTextContent(expected)
	})

	// The state reads no width, so the server markup holds the rail, and the
	// hydration render agrees with it.
	const miniSidebar = (
		<Sidebar mini>
			<Branch />
			<SidebarList>
				<SidebarItem icon={<svg />}>
					<SidebarLabel>Home</SidebarLabel>
				</SidebarItem>
			</SidebarList>
		</Sidebar>
	)

	it('prerenders the rail', () => {
		const html = renderToString(miniSidebar)

		expect(html).toContain('data-mini=""')

		expect(html).toContain('<span data-testid="branch">rail</span>')
	})

	it('hydrates with no mismatch', () => {
		const html = renderToString(miniSidebar)

		const container = attach(document.createElement('div'))

		container.innerHTML = html

		const { onRecoverableError, consoleError } = hydrate(container, miniSidebar)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(screen.getByTestId('branch')).toHaveTextContent('rail')
	})
})

describe('SidebarHeader', () => {
	it('renders a close button inside an offcanvas surface and invokes close on click', () => {
		const close = vi.fn()

		const { container } = renderUI(
			<OffcanvasContext value={{ close }}>
				<Sidebar>
					<SidebarHeader>Header</SidebarHeader>
				</Sidebar>
			</OffcanvasContext>,
		)

		const header = bySlot(container, 'sidebar-header')

		expect(header?.className).toContain('density-gap-[1.5,2.25,3,3.75,4.5]')

		const closeButton = screen.getByRole('button', { name: 'Close navigation' })

		expect(closeButton).toBeInTheDocument()

		fireEvent.click(closeButton)

		expect(close).toHaveBeenCalledOnce()
	})

	it('keeps the focus where it is on a press of the close button', () => {
		renderUI(
			<OffcanvasContext value={{ close: () => {} }}>
				<Sidebar>
					<SidebarHeader>Header</SidebarHeader>
				</Sidebar>
			</OffcanvasContext>,
		)

		// `fireEvent` returns `false` when a handler cancels the default action.
		expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Close navigation' }))).toBe(
			false,
		)
	})
})

describe('SidebarItem', () => {
	// The item takes `dan.radius.control`. The mark sits on the item, so its kata
	// gives it the same ramp. CSS resolves the step, from the scope or from the
	// explicit size of the item, which makes the item a density scope.
	it('gives the mark the radius ramp of the item, with no inline radius', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem current size="lg">
					Home
				</SidebarItem>
			</Sidebar>,
		)

		const mark = bySlot(container, 'mark')

		expect(mark?.className).toContain('density-rounded-[1,1.5,2,2.5,3]')

		expect(mark?.style.borderRadius).toBe('')

		expect(bySlot(container, 'sidebar-item')).toHaveAttribute('data-density', 'lg')
	})

	it('keeps its type, current marker and roving anchor when a consumer supplies them', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem current type="submit" aria-current="step" data-slot="theirs">
					Home
				</SidebarItem>
			</Sidebar>,
		)

		// The Sidebar's roving selects on this anchor, so a rename would drop the
		// item out of the keyboard model.
		const inner = bySlot(container, 'sidebar-item-inner')

		expect(inner).toHaveAttribute('type', 'button')

		expect(inner).toHaveAttribute('aria-current', 'true')
	})

	it('gives a link item no type, as a type on an anchor names a MIME type', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem href="/home" type="submit">
					Home
				</SidebarItem>
			</Sidebar>,
		)

		const inner = bySlot(container, 'sidebar-item-inner')

		expect(inner?.tagName).toBe('A')

		expect(inner).not.toHaveAttribute('type')
	})

	it('renders an icon prop through the SidebarItem icon slot', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem icon={<svg data-testid="sidebar-icon" />}>Home</SidebarItem>
			</Sidebar>,
		)

		expect(bySlot(container, 'sidebar-item')).toBeInTheDocument()

		expect(screen.getByTestId('sidebar-icon')).toBeInTheDocument()
	})

	it('renders prefix and suffix slots outside the inner button', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem
					prefix={<button type="button">drag</button>}
					suffix={<button type="button">more</button>}
				>
					Home
				</SidebarItem>
			</Sidebar>,
		)

		const prefix = bySlot(container, 'sidebar-item-prefix')

		const suffix = bySlot(container, 'sidebar-item-suffix')

		const inner = bySlot(container, 'sidebar-item-inner')

		expect(prefix).toBeInTheDocument()

		expect(suffix).toBeInTheDocument()

		// The slots host their own interactive elements, kept out of the button.
		expect(prefix?.contains(inner ?? null)).toBe(false)

		expect(suffix?.contains(inner ?? null)).toBe(false)

		expect(inner?.querySelector('button')).toBeNull()

		expect(screen.getByRole('button', { name: 'drag' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'more' })).toBeInTheDocument()
	})

	it('re-seats the interaction chrome on the row when an affix is present', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem suffix={<button type="button">more</button>}>Home</SidebarItem>
				<SidebarItem>Plain</SidebarItem>
			</Sidebar>,
		)

		const [affixed, plain] = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="sidebar-item"]'),
		)

		// The wrapper row has the hover tint and projects the inner button's
		// focus ring via :has, so affix slots render inside the chrome.
		expect(affixed?.className).toContain('has-[>:focus-visible]:ring-2')

		expect(affixed?.className).toContain('hover:bg-zinc-950/5')

		expect(plain?.className).not.toContain('hover:bg-zinc-950/5')

		// The inner button renders without its own surface, keeping only
		// outline suppression.
		const inner = affixed?.querySelector('[data-slot="sidebar-item-inner"]')

		expect(inner?.className).not.toContain('focus-visible:ring-2')

		expect(inner?.className).toContain('outline-none')

		// The slot insets from the row edge so the control never sits flush
		// against the chrome, at the step of the row.
		expect(affixed?.querySelector('[data-slot="sidebar-item-suffix"]')?.className).toContain(
			'density-me-[',
		)
	})

	it('re-draws the focus ring on the mark of a current affixed row', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem current suffix={<button type="button">more</button>}>
					Home
				</SidebarItem>
			</Sidebar>,
		)

		// The row's own ring paints beneath the opaque pill of the mark, so the
		// focused current row re-draws the ring on the pill.
		expect(bySlot(container, 'mark')?.className).toContain('group-has-[>:focus-visible]:ring-2')
	})

	it('steps affix controls down one size, with an explicit size winning', () => {
		renderUI(
			<Sidebar>
				<SidebarItem suffix={<Button aria-label="auto" />}>Home</SidebarItem>
				<SidebarItem size="lg" suffix={<Button aria-label="from-lg" />}>
					Docs
				</SidebarItem>
				<SidebarItem suffix={<Button aria-label="explicit" size="lg" />}>Help</SidebarItem>
			</Sidebar>,
		)

		// md host → sm control; lg host → md; an explicit size prop wins.
		expect(readDensityStep(screen.getByRole('button', { name: 'auto' }))).toBe('sm')

		expect(readDensityStep(screen.getByRole('button', { name: 'from-lg' }))).toBe('md')

		expect(readDensityStep(screen.getByRole('button', { name: 'explicit' }))).toBe('lg')
	})

	it('omits the affix slots when no prefix or suffix is provided', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem>Home</SidebarItem>
			</Sidebar>,
		)

		expect(bySlot(container, 'sidebar-item-prefix')).toBeNull()

		expect(bySlot(container, 'sidebar-item-suffix')).toBeNull()
	})

	it('keeps an enclosing drawer open when onClick calls preventDefault', () => {
		const close = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<Sidebar>
					<SidebarItem onClick={(event) => event.preventDefault()}>
						<SidebarLabel>Home</SidebarLabel>
					</SidebarItem>
				</Sidebar>
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Home' }))

		expect(close).not.toHaveBeenCalled()
	})

	it('keeps an enclosing drawer open on each click when closeOnClick is false', () => {
		const close = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<Sidebar>
					<SidebarItem closeOnClick={false}>
						<SidebarLabel>Home</SidebarLabel>
					</SidebarItem>
				</Sidebar>
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Home' }))

		fireEvent.click(screen.getByRole('button', { name: 'Home' }))

		expect(close).not.toHaveBeenCalled()
	})

	it('closes an enclosing drawer once when an href item has no onClick', () => {
		const close = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<Sidebar>
					<SidebarItem href="#home">
						<SidebarLabel>Home</SidebarLabel>
					</SidebarItem>
				</Sidebar>
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByRole('link', { name: 'Home' }))

		expect(close).toHaveBeenCalledOnce()
	})

	// A Ctrl or Meta click opens the link in a new tab, so the drawer stays open.
	it.each([['Ctrl', { ctrlKey: true }] as const, ['Meta', { metaKey: true }] as const])(
		'keeps an enclosing drawer open on a %s click on an href item',
		(_name, modifier) => {
			const close = vi.fn()

			renderUI(
				<OffcanvasContext value={{ close }}>
					<Sidebar>
						<SidebarItem href="#home">
							<SidebarLabel>Home</SidebarLabel>
						</SidebarItem>
					</Sidebar>
				</OffcanvasContext>,
			)

			fireEvent.click(screen.getByRole('link', { name: 'Home' }), modifier)

			expect(close).not.toHaveBeenCalled()
		},
	)
})

describe('SidebarList', () => {
	it('renders a <ul> and exposes its items as a list', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarBody>
					<SidebarList aria-label="Primary">
						<SidebarItem>Home</SidebarItem>
						<SidebarItem>Inbox</SidebarItem>
					</SidebarList>
				</SidebarBody>
			</Sidebar>,
		)

		const list = bySlot(container, 'sidebar-list')

		expect(list?.tagName).toBe('UL')

		expect(screen.getByRole('list', { name: 'Primary' })).toBe(list)

		const items = screen.getAllByRole('listitem')

		expect(items).toHaveLength(2)

		// Each item is a real <li> wrapping its link, so AT reports count/position.
		expect(items[0]).toHaveAttribute('data-slot', 'sidebar-item')

		expect(items[0]?.tagName).toBe('LI')
	})

	it('renders standalone items as <div> wrappers', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarItem>Home</SidebarItem>
			</Sidebar>,
		)

		// The wrapper holds the affix slots, which can hold flow content.
		expect(bySlot(container, 'sidebar-item')?.tagName).toBe('DIV')
	})

	it('renders the affix slots as <div> elements, so flow content is valid inside', () => {
		const { container } = renderUI(
			<Sidebar>
				<SidebarList>
					<SidebarItem
						prefix={<span>P</span>}
						suffix={
							<div>
								<button type="button">Edit</button>
							</div>
						}
					>
						Home
					</SidebarItem>
				</SidebarList>
			</Sidebar>,
		)

		expect(bySlot(container, 'sidebar-item-prefix')?.tagName).toBe('DIV')

		// A `<span>` slot cannot hold a `<div>`.
		expect(bySlot(container, 'sidebar-item-suffix')?.tagName).toBe('DIV')
	})
})

describe('Sidebar value binding', () => {
	it('marks the item whose value matches the Sidebar value as current', () => {
		renderUI(
			<Sidebar value="inbox">
				<SidebarItem value="home">Home</SidebarItem>
				<SidebarItem value="inbox">Inbox</SidebarItem>
			</Sidebar>,
		)

		expect(screen.getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'true')

		expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
	})

	it('moves the current item on a click when uncontrolled', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Sidebar defaultValue="home" onValueChange={onValueChange}>
				<SidebarItem value="home">Home</SidebarItem>
				<SidebarItem value="inbox">Inbox</SidebarItem>
			</Sidebar>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Inbox' }))

		expect(onValueChange).toHaveBeenCalledWith('inbox')

		expect(screen.getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'true')

		expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
	})

	it('keeps the controlled value until the consumer changes it', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Sidebar value="home" onValueChange={onValueChange}>
				<SidebarItem value="home">Home</SidebarItem>
				<SidebarItem value="inbox">Inbox</SidebarItem>
			</Sidebar>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Inbox' }))

		expect(onValueChange).toHaveBeenCalledWith('inbox')

		expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'true')
	})

	it('lets an explicit current prop win over the value binding', () => {
		renderUI(
			<Sidebar value="home">
				<SidebarItem value="home" current={false}>
					Home
				</SidebarItem>
				<SidebarItem value="inbox" current>
					Inbox
				</SidebarItem>
			</Sidebar>,
		)

		expect(screen.getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'true')

		expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
	})

	it('does not write the selection value to the native button value', () => {
		renderUI(
			<Sidebar>
				<SidebarItem value="home">Home</SidebarItem>
			</Sidebar>,
		)

		expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('value')
	})
})
