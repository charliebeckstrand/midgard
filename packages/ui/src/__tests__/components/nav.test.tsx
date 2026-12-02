import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Nav, NavBar, NavContent, NavContents, NavItem, NavList } from '../../components/nav'
import { Density } from '../../primitives/density/context'
import { OffcanvasContext } from '../../primitives/offcanvas'
import { LocaleProvider } from '../../providers/locale'
import { allBySlot, bySlot, fireEvent, readDensityStep, renderUI, screen } from '../helpers'

describe('Nav', () => {
	it('renders with data-slot="nav"', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>content</NavList>
			</Nav>,
		)

		const el = bySlot(container, 'nav')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('NAV')
	})
})

describe('NavBar', () => {
	it('renders with data-slot="nav-bar" and a default aria-label', () => {
		const { container } = renderUI(<NavBar>content</NavBar>)

		const el = bySlot(container, 'nav-bar')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('NAV')

		expect(bySlot(container, 'nav-bar')).toHaveAttribute('aria-label', 'Main')
	})
})

describe('NavList', () => {
	it('defaults to vertical orientation outside of a NavBar', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>content</NavList>
			</Nav>,
		)

		expect(bySlot(container, 'nav-list')).toHaveAttribute('data-orientation', 'vertical')
	})

	it('honors an explicit orientation prop over the contextual default', () => {
		const { container } = renderUI(
			<Nav>
				<NavList orientation="horizontal">content</NavList>
			</Nav>,
		)

		expect(bySlot(container, 'nav-list')).toHaveAttribute('data-orientation', 'horizontal')
	})

	it('defaults to horizontal orientation inside a NavBar', () => {
		const { container } = renderUI(
			<NavBar>
				<Nav>
					<NavList>content</NavList>
				</Nav>
			</NavBar>,
		)

		expect(bySlot(container, 'nav-list')).toHaveAttribute('data-orientation', 'horizontal')
	})
})

/** A nav of three items, with `current` as the current item. */
const navItems = (current: string) => (
	<Nav>
		<NavList>
			{['Home', 'Settings', 'Help'].map((name) => (
				<NavItem key={name} current={name === current}>
					{name}
				</NavItem>
			))}
		</NavList>
	</Nav>
)

describe('NavItem', () => {
	it('keeps its type, current marker and anchor when a consumer supplies them', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem current type="submit" aria-current="step" data-slot="theirs">
						Home
					</NavItem>
				</NavList>
			</Nav>,
		)

		// A stray `type` would submit an enclosing form, and a renamed anchor
		// would take the item out of the kata rule that reads it.
		const inner = bySlot(container, 'nav-item-inner')

		expect(inner).toHaveAttribute('type', 'button')

		expect(inner).toHaveAttribute('aria-current', 'true')
	})

	it('gives a link item no type, as a type on an anchor names a MIME type', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem href="/home" type="submit">
						Home
					</NavItem>
				</NavList>
			</Nav>,
		)

		const inner = bySlot(container, 'nav-item-inner')

		expect(inner?.tagName).toBe('A')

		expect(inner).not.toHaveAttribute('type')
	})

	it('makes only the item that is current at its mount the initial scroll target', () => {
		const { container, rerender } = renderUI(navItems('Settings'))

		const targets = () =>
			allBySlot(container, 'nav-item-inner').map((item) => item.hasAttribute('data-initial-target'))

		expect(targets()).toEqual([false, true, false])

		// A selection is not a mount, so no item is a target, and a browser that
		// applies a new target again does not scroll the row.
		rerender(navItems('Help'))

		expect(targets()).toEqual([false, false, false])

		// The item that was current at its mount does not take the target again.
		rerender(navItems('Settings'))

		expect(targets()).toEqual([false, false, false])
	})

	it('renders as a button by default', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem>Home</NavItem>
				</NavList>
			</Nav>,
		)

		const inner = bySlot(container, 'nav-item-inner')

		expect(inner?.tagName).toBe('BUTTON')
	})

	it('marks the item as current when current is true', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem current>Home</NavItem>
				</NavList>
			</Nav>,
		)

		const inner = bySlot(container, 'nav-item-inner')

		expect(inner).toHaveAttribute('aria-current', 'true')

		expect(inner).toHaveAttribute('data-current')
	})

	it('marks a current link as the page, not as a view in the page', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem href="/home" current>
						Home
					</NavItem>
				</NavList>
			</Nav>,
		)

		expect(bySlot(container, 'nav-item-inner')).toHaveAttribute('aria-current', 'page')
	})

	it('treats the item as current when its value matches the Nav value', () => {
		const { container } = renderUI(
			<Nav value="home">
				<NavList>
					<NavItem value="home">Home</NavItem>
					<NavItem value="about">About</NavItem>
				</NavList>
			</Nav>,
		)

		const inners = container.querySelectorAll('[data-slot="nav-item-inner"]')

		expect(inners[0]).toHaveAttribute('aria-current', 'true')

		expect(inners[1]).not.toHaveAttribute('aria-current')
	})

	it('calls Nav onValueChange with the item value when clicked', () => {
		const onChange = vi.fn()

		renderUI(
			<Nav onValueChange={onChange}>
				<NavList>
					<NavItem value="home">Home</NavItem>
				</NavList>
			</Nav>,
		)

		fireEvent.click(screen.getByText('Home'))

		expect(onChange).toHaveBeenCalledWith('home')
	})

	it('invokes onClick when clicked', () => {
		const onClick = vi.fn()

		renderUI(
			<Nav>
				<NavList>
					<NavItem onClick={onClick}>Home</NavItem>
				</NavList>
			</Nav>,
		)

		fireEvent.click(screen.getByText('Home'))

		expect(onClick).toHaveBeenCalled()
	})

	it('keeps an enclosing drawer open and still selects when onClick calls preventDefault', () => {
		const close = vi.fn()

		const onChange = vi.fn()

		renderUI(
			<OffcanvasContext value={{ close }}>
				<Nav onValueChange={onChange}>
					<NavList>
						<NavItem value="home" onClick={(event) => event.preventDefault()}>
							Home
						</NavItem>
					</NavList>
				</Nav>
			</OffcanvasContext>,
		)

		fireEvent.click(screen.getByText('Home'))

		// The selection is the activation of the item, so the cancel does not stop
		// it. The close is side behavior, so the cancel stops it.
		expect(onChange).toHaveBeenCalledWith('home')

		expect(close).not.toHaveBeenCalled()
	})

	// A Ctrl or Meta click opens the link in a new tab, so this page keeps its
	// selection and its drawer.
	it.each([['Ctrl', { ctrlKey: true }] as const, ['Meta', { metaKey: true }] as const])(
		'keeps the selection and the drawer on a %s click on a link',
		(_name, modifier) => {
			const close = vi.fn()

			const onChange = vi.fn()

			renderUI(
				<OffcanvasContext value={{ close }}>
					<Nav onValueChange={onChange}>
						<NavList>
							<NavItem value="home" href="#home">
								Home
							</NavItem>
						</NavList>
					</Nav>
				</OffcanvasContext>,
			)

			fireEvent.click(screen.getByRole('link', { name: 'Home' }), modifier)

			expect(onChange).not.toHaveBeenCalled()

			expect(close).not.toHaveBeenCalled()
		},
	)

	it('renders the icon prop through the NavItem icon slot', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem icon={<svg aria-hidden />}>Dashboard</NavItem>
				</NavList>
			</Nav>,
		)

		expect(bySlot(container, 'icon')).toBeInTheDocument()
	})

	it('re-seats the interaction chrome on the row when an affix is present', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem suffix={<button type="button">more</button>}>Dashboard</NavItem>
					<NavItem>Plain</NavItem>
				</NavList>
			</Nav>,
		)

		const [affixed, plain] = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="nav-item"]'),
		)

		// The wrapper row has the hover tint and projects the inner button's
		// focus ring via :has, so affix slots render inside the chrome.
		expect(affixed?.className).toContain('has-[>:focus-visible]:ring-2')

		expect(affixed?.className).toContain('hover:bg-zinc-950/5')

		expect(plain?.className).not.toContain('hover:bg-zinc-950/5')

		// The inner button renders without its own surface, keeping only
		// outline suppression.
		const inner = affixed?.querySelector('[data-slot="nav-item-inner"]')

		expect(inner?.className).not.toContain('focus-visible:ring-2')

		expect(inner?.className).toContain('outline-none')

		// The slot insets from the row edge by the padding step of the item, so
		// the control never sits flush against the chrome.
		expect(affixed?.querySelector('[data-slot="nav-item-suffix"]')?.className).toContain(
			'density-me-[1.5,2,2.5,3,3.5]',
		)
	})

	it('renders the affix slots as <div> elements, so a slot can hold flow content', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem prefix={<span>P</span>} suffix={<span>S</span>}>
						Dashboard
					</NavItem>
				</NavList>
			</Nav>,
		)

		expect(bySlot(container, 'nav-item-prefix')?.tagName).toBe('DIV')

		expect(bySlot(container, 'nav-item-suffix')?.tagName).toBe('DIV')
	})

	it('re-draws the focus ring on the active indicator of a current affixed row', () => {
		const { container } = renderUI(
			<Nav>
				<NavList>
					<NavItem current suffix={<button type="button">more</button>}>
						Dashboard
					</NavItem>
				</NavList>
			</Nav>,
		)

		// The row's own ring paints beneath the indicator's opaque pill, so the
		// focused current row re-draws the ring on the pill.
		expect(bySlot(container, 'active-indicator')?.className).toContain(
			'group-has-[>:focus-visible]:ring-2',
		)
	})

	// The item takes `dan.radius.control`, 4 px to 12 px. The marker sits on the
	// item, so it takes the same radius at each step.
	it.each([
		['xs', '4px'],
		['sm', '6px'],
		['md', '8px'],
		['lg', '10px'],
		['xl', '12px'],
	] as const)('gives the marker the radius of the item at %s', (step, radius) => {
		const { container } = renderUI(
			<Density step={step}>
				<Nav>
					<NavList>
						<NavItem current>Dashboard</NavItem>
					</NavList>
				</Nav>
			</Density>,
		)

		expect(bySlot(container, 'active-indicator')?.style.borderRadius).toBe(radius)
	})

	// The server has no step in JS, so the class of the ramp gives the radius
	// at the first paint, and no inline radius covers it.
	it('gives the server marker the radius class and no inline radius', () => {
		const html = renderToString(
			<Nav>
				<NavList>
					<NavItem current>Dashboard</NavItem>
				</NavList>
			</Nav>,
		)

		const marker = /<span[^>]*data-slot="active-indicator"[^>]*>/.exec(html)?.[0] ?? ''

		expect(marker).toContain('density-rounded-[1,1.5,2,2.5,3]')

		expect(marker).not.toMatch(/border-radius/)
	})

	it('steps affix controls down one size, with an explicit size winning', () => {
		renderUI(
			<Nav>
				<NavList>
					<NavItem suffix={<Button aria-label="auto" />}>Dashboard</NavItem>
					<NavItem suffix={<Button aria-label="explicit" size="lg" />}>Reports</NavItem>
				</NavList>
			</Nav>,
		)

		// The md item chrome steps slot controls to sm; an explicit size wins.
		expect(readDensityStep(screen.getByRole('button', { name: 'auto' }))).toBe('sm')

		expect(readDensityStep(screen.getByRole('button', { name: 'explicit' }))).toBe('lg')
	})

	it('keeps affix actions individually Tab-focusable (link list, no roving)', () => {
		renderUI(
			<Nav>
				<NavList>
					<NavItem suffix={<button type="button">more</button>}>Dashboard</NavItem>
				</NavList>
			</Nav>,
		)

		// NavList is a plain link list, not a roving composite; the affix action
		// stays in the natural Tab order.
		expect(screen.getByRole('button', { name: 'more' }).tabIndex).toBe(0)
	})
})

describe('NavContent / NavContents', () => {
	it('renders content children', () => {
		renderUI(
			<Nav value="home">
				<NavContents>
					<NavContent value="home">Home panel</NavContent>
				</NavContents>
			</Nav>,
		)

		expect(screen.getByText('Home panel')).toBeInTheDocument()
	})

	it('renders the panels after the <nav> landmark, not inside it', () => {
		renderUI(
			<Nav aria-label="Settings" defaultValue="account">
				<NavList>
					<NavItem value="account">Account</NavItem>
					<NavItem value="billing">Billing</NavItem>
				</NavList>
				<NavContents>
					<NavContent value="account">Account panel</NavContent>
					<NavContent value="billing">Billing panel</NavContent>
				</NavContents>
			</Nav>,
		)

		const landmark = screen.getByRole('navigation', { name: 'Settings' })

		expect(landmark).toContainElement(screen.getByRole('button', { name: 'Account' }))

		const panel = screen.getByText('Account panel')

		expect(landmark).not.toContainElement(panel)

		expect(landmark.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

		// The panels still read the selection of the Nav.
		fireEvent.click(screen.getByRole('button', { name: 'Billing' }))

		expect(screen.getByText('Billing panel')).toBeInTheDocument()

		expect(screen.queryByText('Account panel')).not.toBeInTheDocument()
	})
})

describe('NavBar in a locale', () => {
	it('keeps a given name in place of the default name of the locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="es-ES">
				<NavBar aria-label="Account">content</NavBar>
			</LocaleProvider>,
		)

		expect(bySlot(container, 'nav-bar')).toHaveAttribute('aria-label', 'Account')
	})
})
