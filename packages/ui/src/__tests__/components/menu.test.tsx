import type { ComponentProps, ReactNode, Ref } from 'react'
import { Fragment, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import {
	Menu,
	MenuContent,
	MenuDescription,
	MenuHeading,
	MenuItem,
	MenuLabel,
	MenuSection,
	MenuSeparator,
	MenuSub,
	MenuText,
	MenuTrigger,
	useMenuActions,
} from '../../components/menu'
import { MenuCappedContext } from '../../components/menu/context'
import { MenuPointerLevel } from '../../components/menu/menu-pointer-level'
import { MenuViewport } from '../../components/menu/menu-viewport'
import { GlassProvider } from '../../providers/glass'
import { dan, zu } from '../../recipes/kiso'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import {
	act,
	bySlot,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
} from '../helpers'

type DropdownProps = Omit<ComponentProps<typeof Menu>, 'children' | 'placement'> & {
	content?: Omit<ComponentProps<typeof MenuContent>, 'children'>
}

/**
 * A dropdown menu with an `Open` button trigger and one row, `Edit`. A case
 * changes only the props that it tests.
 */
function dropdown({ content, ...menuProps }: DropdownProps = {}) {
	return (
		<Menu placement="bottom-start" {...menuProps}>
			<MenuTrigger>
				<button type="button">Open</button>
			</MenuTrigger>
			<MenuContent {...content}>
				<MenuItem>Edit</MenuItem>
			</MenuContent>
		</Menu>
	)
}

/** Renders a closed {@link dropdown}, and gives its trigger. */
function closedMenu() {
	renderUI(dropdown())

	return screen.getByRole('button', { name: 'Open' })
}

/** An open static menu with one submenu row, `More`, that holds the row `Nested`. */
function staticSubmenu({
	capped,
	onOpenChange,
}: {
	capped?: boolean
	onOpenChange?: (open: boolean) => void
} = {}) {
	return (
		<Menu defaultOpen capped={capped}>
			<MenuContent>
				<MenuSub label="More" onOpenChange={onOpenChange}>
					<MenuItem>Nested</MenuItem>
				</MenuSub>
			</MenuContent>
		</Menu>
	)
}

describe.each([
	['MenuSection', () => <MenuSection>content</MenuSection>, 'menu-section', 'FIELDSET'],
	['MenuHeading', () => <MenuHeading>Heading</MenuHeading>, 'menu-heading', 'LEGEND'],
	['MenuSeparator', () => <MenuSeparator />, 'menu-separator', 'HR'],
])('%s', (_name, ui, slot, tag) => {
	it(`renders a ${tag} with data-slot="${slot}"`, () => {
		const { container } = renderUI(ui())

		expect(bySlot(container, slot)?.tagName).toBe(tag)
	})
})

describe('Menu root', () => {
	it('renders a span root for a dropdown, which is valid in phrasing content', () => {
		const { container } = renderUI(
			<p>
				<Menu placement="bottom-start">
					<MenuTrigger>Options</MenuTrigger>
				</Menu>
			</p>,
		)

		// The dropdown panel renders in a portal, so only the trigger is in the root.
		expect(getSlot(container, 'menu').tagName).toBe('SPAN')
	})

	it.each([
		['context menu', {}],
		['static menu', { defaultOpen: true }],
	])('renders a div root for a %s', (_name, props) => {
		const { container } = renderUI(
			<Menu {...props}>
				<div>Page content</div>
			</Menu>,
		)

		// A context menu wraps block content, and a static panel renders in place.
		expect(getSlot(container, 'menu').tagName).toBe('DIV')
	})
})

describe('MenuTrigger', () => {
	it('clones a single child element with data-slot="menu-trigger"', () => {
		renderUI(
			<Menu>
				<MenuTrigger>
					<button type="button">Open</button>
				</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByText('Open')

		expect(trigger).toHaveAttribute('data-slot', 'menu-trigger')

		expect(trigger).toHaveAttribute('aria-haspopup', 'menu')

		expect(trigger).toBeCollapsed()
	})

	it('keeps its type and menu wiring when a consumer supplies competing props', () => {
		// The closed trigger's first paint: no open, so no autoUpdate runs.
		renderUI(
			<Menu>
				{/* `type="submit"` would submit an enclosing form, and the ARIA pair
				    is how assistive tech finds the menu. */}
				<MenuTrigger type="submit" aria-haspopup="dialog" aria-expanded>
					Open
				</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByText('Open')

		expect(trigger).toHaveAttribute('type', 'button')

		expect(trigger).toHaveAttribute('aria-haspopup', 'menu')

		expect(trigger).toBeCollapsed()
	})

	it('forwards its own props to a cloned child', () => {
		const triggerOnClick = vi.fn()

		const childOnClick = vi.fn()

		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger aria-label="Row actions" title="More" onClick={triggerOnClick}>
					<button type="button" title="Actions" onClick={childOnClick}>
						<svg aria-hidden="true" />
					</button>
				</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Row actions' })

		// The props of the child element win a clash, as its `className` does.
		expect(trigger).toHaveAttribute('title', 'Actions')

		fireEvent.click(trigger)

		expect(childOnClick).toHaveBeenCalledTimes(1)

		expect(triggerOnClick).toHaveBeenCalledTimes(1)

		expect(trigger).toBeExpanded()
	})

	it('keeps the anchor of a component child', () => {
		renderUI(
			<Menu>
				<MenuTrigger>
					<Button>Open</Button>
				</MenuTrigger>
			</Menu>,
		)

		expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('data-slot', 'button')
	})

	it('preserves the child className and onKeyDown when cloning', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger className="trigger-extra">
					<button type="button" className="child-extra" onKeyDown={onKeyDown}>
						Open
					</button>
				</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByText('Open')

		expect(trigger).toHaveClass('trigger-extra', 'child-extra')

		fireEvent.keyDown(trigger, { key: 'a' })

		expect(onKeyDown).toHaveBeenCalled()
	})

	it("composes the cloned child's own ref with the floating reference", () => {
		let node: HTMLElement | null = null

		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button
						type="button"
						ref={(el) => {
							node = el
						}}
					>
						Open
					</button>
				</MenuTrigger>
			</Menu>,
		)

		// The trigger clones the child and wires its own floating ref; the child's
		// ref must still receive the node rather than be clobbered.
		expect(node).toBe(screen.getByText('Open'))
	})

	it('toggles open and still calls a consumer onClick on the fallback button', () => {
		// On the plain-button fallback a consumer onClick must not clobber the
		// open toggle.
		const onClick = vi.fn()

		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger onClick={onClick}>Open</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		expect(trigger).toBeCollapsed()

		fireEvent.click(trigger)

		expect(onClick).toHaveBeenCalled()

		expect(trigger).toBeExpanded()
	})

	// ArrowDown opens a closed menu, as Enter and Space do. The browser suite
	// proves that each of the three keys seats the first row
	// (`menu-trigger-focus.test.tsx`), because the jsdom mock records no open event.
	it('opens on ArrowDown and cancels its page scroll', () => {
		const trigger = closedMenu()

		trigger.focus()

		expect(fireEvent.keyDown(trigger, { key: 'ArrowDown' })).toBe(false)

		expect(trigger).toBeExpanded()
	})

	it('leaves a browser chord such as Meta+ArrowDown to the page', () => {
		const trigger = closedMenu()

		expect(fireEvent.keyDown(trigger, { key: 'ArrowDown', metaKey: true })).toBe(true)

		expect(trigger).toBeCollapsed()
	})

	it('keeps the menu closed on an ArrowDown that a consumer cancels', () => {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger onKeyDown={(event) => event.preventDefault()}>Open</MenuTrigger>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		fireEvent.keyDown(trigger, { key: 'ArrowDown' })

		expect(trigger).toBeCollapsed()
	})
})

describe('MenuContent', () => {
	// The name of an element does not follow a second `aria-labelledby`.
	it('takes the name of a trigger that has an aria-labelledby of its own', () => {
		renderUI(
			<Menu placement="bottom-start" defaultOpen>
				<MenuTrigger>
					<button type="button" aria-labelledby="move-name">
						<span id="move-name" hidden>
							Move Alpha
						</span>
					</button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Up</MenuItem>
				</MenuContent>
			</Menu>,
		)

		expect(screen.getByRole('menu')).toHaveAccessibleName('Move Alpha')
	})

	it('takes the focus of a row that its own action removes, so the keys go on', async () => {
		function Rows() {
			const [rows, setRows] = useState(['Alpha', 'Beta'])

			return (
				<Menu defaultOpen>
					<MenuContent aria-label="Rows">
						{rows.map((name) => (
							<MenuItem
								key={name}
								closeOnAction={false}
								onAction={() => setRows((prev) => prev.filter((row) => row !== name))}
							>
								{name}
							</MenuItem>
						))}
					</MenuContent>
				</Menu>
			)
		}

		renderUI(<Rows />)

		const user = setupUser()

		act(() => screen.getByRole('menuitem', { name: 'Alpha' }).focus())

		await user.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus())

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('menuitem', { name: 'Beta' })).toHaveFocus()
	})

	it('names a static menu via the forwarded aria-label', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent aria-label="Actions">
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		// A static menu has no trigger to name it; the forwarded label is the
		// only path to an accessible name.
		expect(container.querySelector('[role="menu"]')).toHaveAttribute('aria-label', 'Actions')
	})

	it('does not steal focus when rendered as a static menu', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		// A static (always-open) menu is page furniture, not a transient
		// overlay, so it must not grab focus on mount the way a dropdown does.
		expect(container.querySelector('[role="menu"]')).not.toHaveFocus()

		expect(screen.getByText('Item')).not.toHaveFocus()
	})

	// A static menu is part of the page, so Tab must reach it (WCAG 2.1.1). The
	// rows rove with the arrow keys, so the menu is one Tab stop.
	it('makes a static menu one Tab stop', async () => {
		const user = setupUser()

		renderUI(
			<Menu defaultOpen>
				<MenuContent aria-label="Actions">
					<MenuItem>Edit</MenuItem>
					<MenuItem>Duplicate</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const edit = screen.getByRole('menuitem', { name: 'Edit' })

		const duplicate = screen.getByRole('menuitem', { name: 'Duplicate' })

		expect(edit).toHaveAttribute('tabindex', '0')

		expect(duplicate).toHaveAttribute('tabindex', '-1')

		await user.tab()

		expect(edit).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(duplicate).toHaveFocus()

		expect(duplicate).toHaveAttribute('tabindex', '0')

		expect(edit).toHaveAttribute('tabindex', '-1')
	})

	it('leaves Escape alone when rendered as a static menu', async () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<Menu defaultOpen onOpenChange={onOpenChange}>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		await setupUser().keyboard('{Escape}')

		// A static menu is page furniture: it has no dismissed state, so it must
		// not report a close, and must not claim the Escape press that an
		// enclosing Dialog is waiting for.
		expect(onOpenChange).not.toHaveBeenCalled()

		expect(container.querySelector('[role="menu"]')).toBeInTheDocument()
	})

	it('moves focus into the panel when a dropdown opens from a press', () => {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button type="button">Open</button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Edit</MenuItem>
					<MenuItem>Duplicate</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		trigger.focus()

		fireEvent.click(trigger, { detail: 1 })

		// Real focus moves into the `menu`, so a screen reader switches to focus mode
		// and the arrow keys reach the rows (APG menu button). A press opens the
		// menu with no active row.
		expect(screen.getByRole('menu')).toHaveFocus()

		expect(trigger).not.toHaveAttribute('aria-activedescendant')
	})

	it.each([
		[
			'a cloned child',
			<button key="child" type="button">
				Open
			</button>,
		],
		['the fallback button', 'Open'],
	])('names a dropdown by its trigger through %s', (_name, child) => {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>{child}</MenuTrigger>
				<MenuContent>
					<MenuItem>Edit</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(screen.getByRole('menu', { name: 'Open' })).toBeInTheDocument()
	})

	it('keeps the id of a cloned trigger child', () => {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button type="button" id="own-trigger">
						Open
					</button>
				</MenuTrigger>
				<MenuContent>
					<MenuItem>Edit</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		fireEvent.click(trigger)

		expect(trigger).toHaveAttribute('id', 'own-trigger')

		expect(screen.getByRole('menu')).toHaveAttribute('aria-labelledby', 'own-trigger')
	})

	it('names a dropdown by the aria-label of the content when one is given', () => {
		renderUI(dropdown({ content: { 'aria-label': 'Row actions' } }))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(screen.getByRole('menu', { name: 'Row actions' })).not.toHaveAttribute('aria-labelledby')
	})

	it('shows the title and the description of a dropdown above its rows', () => {
		renderUI(dropdown({ content: { title: 'Ada Lovelace', description: 'ada@example.com' } }))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		// The title replaces the trigger as the name of the menu.
		const menu = screen.getByRole('menu', { name: 'Ada Lovelace' })

		expect(menu).toHaveAccessibleDescription('ada@example.com')

		const header = getSlot(menu, 'menu-header')

		expect(menu.firstElementChild).toBe(header)

		expect(header).toHaveTextContent('Ada Lovelaceada@example.com')

		// The panel sets no text color, so the title carries its own for each theme.
		expect(present(header.firstElementChild, 'the header title')).toHaveClass(
			'text-zinc-950',
			'dark:text-white',
		)
	})

	it('shows no header and no description on a dropdown without a title', () => {
		renderUI(dropdown({ content: { description: 'ada@example.com' } }))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		const menu = screen.getByRole('menu', { name: 'Open' })

		expect(bySlot(menu, 'menu-header')).toBeNull()

		expect(menu).not.toHaveAttribute('aria-describedby')
	})

	it('keeps a name from the consumer over the title', () => {
		renderUI(dropdown({ content: { 'aria-label': 'Row actions', title: 'Ada Lovelace' } }))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(screen.getByRole('menu', { name: 'Row actions' })).toHaveTextContent('Ada Lovelace')
	})

	it('names a static menu by its title', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent title="Ada Lovelace" description="ada@example.com">
					<MenuItem>Edit</MenuItem>
				</MenuContent>
			</Menu>,
		)

		expect(screen.getByRole('menu', { name: 'Ada Lovelace' })).toHaveAccessibleDescription(
			'ada@example.com',
		)
	})

	it('closes the menu when Tab is pressed on the trigger', async () => {
		const user = setupUser()

		const trigger = closedMenu()

		await user.click(trigger)

		expect(screen.getByRole('menu')).toBeInTheDocument()

		// Tab off the trigger dismisses the menu rather than leaving it open behind
		// the moved focus.
		await user.tab()

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		// Focus proceeds past the trigger; it is not snapped back to it.
		expect(trigger).not.toHaveFocus()
	})

	// A key held when focus lands on the trigger (e.g. released from a HoldButton
	// that moved focus on completion) must not open the menu: the trigger swallows
	// the button's native activation until a discrete, fresh press re-arms it.
	// jsdom does not synthesize a button's keyboard click, so these assert the
	// `preventDefault` that suppresses it (fireEvent returns false when prevented).
	describe('requires a fresh activation key press to open (no bleed-through)', () => {
		it("suppresses a held Space's keyup when no fresh press armed the trigger", () => {
			const trigger = closedMenu()

			// Space activates a button on keyup; with no prior keydown here it is a
			// release from a press that began elsewhere.
			expect(fireEvent.keyUp(trigger, { key: ' ' })).toBe(false)
		})

		it("suppresses a held Enter's auto-repeat keydown", () => {
			const trigger = closedMenu()

			expect(fireEvent.keyDown(trigger, { key: 'Enter', repeat: true })).toBe(false)
		})

		it('lets a fresh, non-repeat press through so the menu still opens', () => {
			const trigger = closedMenu()

			// A discrete Space press: keydown arms, keyup is honored (the native click
			// it triggers opens the menu).
			expect(fireEvent.keyDown(trigger, { key: ' ' })).toBe(true)

			expect(fireEvent.keyUp(trigger, { key: ' ' })).toBe(true)

			// A discrete Enter press fires its click on keydown; not suppressed.
			expect(fireEvent.keyDown(trigger, { key: 'Enter' })).toBe(true)
		})

		it('re-arms only on a fresh keydown, not on a repeat after release', () => {
			const trigger = closedMenu()

			// Held press bleeds in and is swallowed…
			expect(fireEvent.keyDown(trigger, { key: 'Enter', repeat: true })).toBe(false)

			// …then a discrete press is honored.
			expect(fireEvent.keyDown(trigger, { key: 'Enter' })).toBe(true)
		})

		it('swallows auto-repeat after a fresh press so holding does not re-toggle', () => {
			const trigger = closedMenu()

			// A held Enter fires the button's native click on every repeat keydown;
			// swallowing the repeats keeps one press to one activation (no rapid
			// open/close), even though the fresh press itself is honored.
			expect(fireEvent.keyDown(trigger, { key: 'Enter' })).toBe(true)

			expect(fireEvent.keyDown(trigger, { key: 'Enter', repeat: true })).toBe(false)

			expect(fireEvent.keyDown(trigger, { key: 'Enter', repeat: true })).toBe(false)
		})
	})

	// A key that opens the menu moves the focus to the first row, so the repeats
	// of a held key come to that row.
	describe('ignores the auto-repeat of the key that opened the menu', () => {
		it.each([
			['Enter', 'Enter'],
			['Space', ' '],
		])('does not select a row on a repeat %s', (_name, key) => {
			const onAction = vi.fn()

			renderUI(
				<Menu defaultOpen>
					<MenuContent>
						<MenuItem onAction={onAction}>Edit</MenuItem>
					</MenuContent>
				</Menu>,
			)

			const row = screen.getByRole('menuitem', { name: 'Edit' })

			expect(fireEvent.keyDown(row, { key, repeat: true })).toBe(false)

			expect(onAction).not.toHaveBeenCalled()

			fireEvent.keyDown(row, { key })

			expect(onAction).toHaveBeenCalledOnce()
		})

		it('cancels a repeat Enter on a link row, so the anchor does not navigate', () => {
			const onAction = vi.fn()

			renderUI(
				<Menu defaultOpen>
					<MenuContent>
						<MenuItem href="#about" onAction={onAction}>
							About
						</MenuItem>
					</MenuContent>
				</Menu>,
			)

			const row = screen.getByRole('menuitem', { name: 'About' })

			expect(fireEvent.keyDown(row, { key: 'Enter', repeat: true })).toBe(false)

			expect(onAction).not.toHaveBeenCalled()
		})
	})

	it('pulls focus into the panel when a right-click context menu opens', () => {
		renderUI(
			<Menu>
				<div data-testid="surface">right-click me</div>
				<MenuContent>
					<MenuItem>Edit</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		// A pointer open moves the focus into the panel, as a pointer open of a
		// dropdown does, so the keys of the menu reach it.
		expect(screen.getByRole('menu')).toHaveFocus()
	})

	// Only a press in a panel that the menu portaled belongs to the open menu.
	it('opens on a right-click of a menu that the surface holds in its own DOM', () => {
		renderUI(
			<Menu>
				<div role="menu" aria-label="Toolbar" data-testid="inline" />
				<MenuContent>
					<MenuItem>Edit</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.contextMenu(screen.getByTestId('inline'))

		expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
	})

	it('wraps items in a scroll viewport carrying the edge fade', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const viewport = bySlot(container, 'menu-viewport')

		expect(viewport).toBeInTheDocument()

		expect(viewport).toContainElement(screen.getByText('Item'))

		// The fade is CSS, so the class is the whole wiring. Real pixels are in
		// `browser/menu-scroll-overflow.test.tsx`.
		expect(viewport).toHaveClass('scroll-fade-block')
	})

	describe('capped', () => {
		/** The menu's scroll viewport, opened `static` so no pointer work is needed. */
		const viewportFor = (capped?: boolean) => {
			const { container } = renderUI(
				<Menu defaultOpen capped={capped}>
					<MenuContent>
						<MenuItem>Item</MenuItem>
					</MenuContent>
				</Menu>,
			)

			return getSlot(container, 'menu-viewport')
		}

		it('emits no height cap by default, so the panel grows to its content', () => {
			// The recipe withholds the cap; it does not emit an overriding class.
			// Asserting the absence of *any* max-height pins that.
			expect(viewportFor().className).not.toMatch(/(^|\s)max-h-/)
		})

		it('caps at the density height when opted in', () => {
			expect(viewportFor(true)).toHaveClass('density-max-h-[44,48,52,56,60]')
		})

		it('keeps the scroll container either way, so a capped menu still reaches its end', () => {
			for (const viewport of [viewportFor(), viewportFor(true)]) {
				expect(viewport).toHaveClass('overflow-y-auto')
			}
		})

		it('carries the policy into a submenu panel, which portals out of the viewport', () => {
			renderUI(staticSubmenu({ capped: true }))

			fireEvent.click(screen.getByRole('menuitem', { name: /More/ }))

			// The submenu renders its own viewport in a portal, so it reads the
			// policy from context rather than inheriting the parent panel's classes.
			const panels = Array.from(document.querySelectorAll('[data-slot="menu-viewport"]'))

			expect(panels.length).toBeGreaterThan(1)

			for (const panel of panels) {
				expect(panel).toHaveClass('density-max-h-[44,48,52,56,60]')
			}
		})
	})

	it('closes the menu when Escape is pressed on the menu panel', () => {
		renderUI(dropdown())

		fireEvent.click(screen.getByText('Open'))

		fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })

		expect(screen.queryByText('Edit')).not.toBeInTheDocument()
	})
})

describe('Menu keepFocus', () => {
	function renderKeepFocus() {
		renderUI(
			<>
				<input aria-label="Field" />
				{dropdown({ keepFocus: true, sheet: false })}
			</>,
		)

		const field = screen.getByRole('textbox', { name: 'Field' })

		field.focus()

		return { field, trigger: screen.getByRole('button', { name: 'Open' }) }
	}

	it('leaves the focus where it is on a press of the pointer, and runs a row', async () => {
		const { field, trigger } = renderKeepFocus()

		fireEvent.click(trigger, { detail: 1 })

		await waitFor(() => expect(screen.getByRole('menu')).toBeInTheDocument())

		expect(field).toHaveFocus()

		const row = screen.getByRole('menuitem', { name: 'Edit' })

		// A press on a row does not take the focus from the field.
		expect(fireEvent.mouseDown(row)).toBe(false)

		// Nor does a press on the panel, which can take the focus by itself.
		expect(fireEvent.mouseDown(screen.getByRole('menu'))).toBe(false)

		fireEvent.click(row, { detail: 1 })

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(field).toHaveFocus()
	})

	it('gives the focus back to the field, not the trigger, when a row took it', async () => {
		const { field, trigger } = renderKeepFocus()

		fireEvent.click(trigger, { detail: 1 })

		const menu = await screen.findByRole('menu')

		// The hover of a mouse moves the focus to a row.
		act(() => screen.getByRole('menuitem', { name: 'Edit' }).focus())

		fireEvent.keyDown(menu, { key: 'Escape' })

		await waitFor(() => expect(field).toHaveFocus())
	})

	it('opens on its first row from a key', async () => {
		const { trigger } = renderKeepFocus()

		// A click with no detail is the click of Enter or Space on a button.
		fireEvent.click(trigger, { detail: 0 })

		await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus())
	})

	it('leaves the focus where it is on a press of a submenu row, and of a row in it', () => {
		renderUI(
			<>
				<input aria-label="Field" />
				<Menu placement="bottom-start" keepFocus sheet={false}>
					<MenuTrigger>
						<button type="button">Open</button>
					</MenuTrigger>
					<MenuContent>
						<MenuSub label="More">
							<MenuItem>Nested</MenuItem>
						</MenuSub>
					</MenuContent>
				</Menu>
			</>,
		)

		const field = screen.getByRole('textbox', { name: 'Field' })

		field.focus()

		fireEvent.click(screen.getByRole('button', { name: 'Open' }), { detail: 1 })

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.click(row, { detail: 1 })

		expect(row).toBeExpanded()

		expect(field).toHaveFocus()

		expect(fireEvent.mouseDown(screen.getByRole('menuitem', { name: 'Nested' }))).toBe(false)
	})
})

describe('MenuItem', () => {
	it('is a checked menuitemcheckbox with a check mark while `checked`', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem checked>On</MenuItem>
					<MenuItem checked={false}>Off</MenuItem>
					<MenuItem>Plain</MenuItem>
				</MenuContent>
			</Menu>,
		)

		expect(screen.getByRole('menuitemcheckbox', { name: 'On' })).toBeChecked()

		expect(screen.getByRole('menuitemcheckbox', { name: 'Off' })).toBeUnchecked()

		expect(screen.getByRole('menuitem', { name: 'Plain' })).not.toHaveAttribute('aria-checked')

		expect(container.querySelectorAll('[data-slot="menu-item-check"]')).toHaveLength(1)
	})

	it('sizes and colors the check mark as the check of an option', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem checked>On</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const check = container.querySelector('[data-slot="menu-item-check"]')

		// Lucide draws an icon with no size class at 24 px, larger than the glyphs
		// of the row.
		expect(check).toHaveClass(dan.size.check.box, ...zu.marker.green)
	})

	it('lets the `className` of the caller win over a base class of the row', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem className="w-auto">Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByRole('menuitem', { name: 'Item' })

		expect(item).toHaveClass('w-auto')

		expect(item).not.toHaveClass('w-full')
	})

	it('renders as a button by default with data-slot="menu-item"', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = bySlot(container, 'menu-item')

		expect(item?.tagName).toBe('BUTTON')

		expect(item).toHaveRole('menuitem')
	})

	it('keeps the menu open after onAction when closeOnAction is false', () => {
		const onAction = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem closeOnAction={false} onAction={onAction}>
						Item
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.click(screen.getByText('Item'))

		expect(onAction).toHaveBeenCalled()

		expect(screen.getByText('Item')).toBeInTheDocument()
	})

	it('does not call onAction when disabled', () => {
		const onAction = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem disabled onAction={onAction}>
						Item
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.click(screen.getByText('Item'))

		expect(onAction).not.toHaveBeenCalled()
	})

	it('does not call a consumer onClick or onKeyDown when disabled', () => {
		const onClick = vi.fn()

		const onKeyDown = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem disabled onClick={onClick} onKeyDown={onKeyDown}>
						Item
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('Item')

		fireEvent.click(item)

		fireEvent.keyDown(item, { key: 'Enter' })

		expect(onClick).not.toHaveBeenCalled()

		expect(onKeyDown).not.toHaveBeenCalled()
	})

	it.each(['Enter', ' '])('runs onClick, then onAction, one time each on %j', (key) => {
		const calls: string[] = []

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem onClick={() => calls.push('click')} onAction={() => calls.push('action')}>
						Item
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('Item')

		// A held key repeats, and a repeat selects nothing.
		fireEvent.keyDown(item, { key, repeat: true })

		expect(calls).toEqual([])

		fireEvent.keyDown(item, { key })

		expect(calls).toEqual(['click', 'action'])
	})

	it('sets data-disabled when disabled', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem disabled>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = bySlot(container, 'menu-item')

		expect(item).toHaveAttribute('data-disabled')

		expect(item).toHaveAttribute('aria-disabled', 'true')
	})

	it('keeps the disabled state over a consumer aria-disabled', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem disabled aria-disabled={false}>
						Disabled
					</MenuItem>
					<MenuItem aria-disabled>Enabled</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const [disabled, enabled] = container.querySelectorAll('[data-slot="menu-item"]')

		expect(disabled).toHaveAttribute('aria-disabled', 'true')

		expect(enabled).not.toHaveAttribute('aria-disabled')
	})

	// Keyboard activation is the activation the item exists to perform, as the
	// click and the link-row Space are, so a consumer `preventDefault()` does
	// not cancel it (CONVENTIONS §3.9).
	it.each(['Enter', ' '])('activates on %j after a consumer onKeyDown prevents default', (key) => {
		const calls: string[] = []

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem
						onAction={() => calls.push('action')}
						onKeyDown={(event) => {
							calls.push('consumer')

							event.preventDefault()
						}}
					>
						Item
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.keyDown(screen.getByText('Item'), { key })

		expect(calls).toEqual(['consumer', 'action'])
	})

	// jsdom measures no height, so a page moves the ten rows of the fallback.
	const PAGED_LABELS = Array.from({ length: 15 }, (_, index) => `Item ${index}`)

	it.each([
		['dropdown', false],
		['sheet', true],
	])('moves focus one page on PageDown and PageUp in a %s', (_name, sheet) => {
		if (sheet) stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		renderUI(
			<Menu placement="bottom-start" sheet={sheet} defaultOpen>
				<MenuTrigger>
					<button type="button">Open</button>
				</MenuTrigger>
				<MenuContent>
					{PAGED_LABELS.map((label) => (
						<MenuItem key={label}>{label}</MenuItem>
					))}
				</MenuContent>
			</Menu>,
		)

		const items = screen.getAllByRole('menuitem')

		act(() => items[0]?.focus())

		expect(fireEvent.keyDown(items[0] as HTMLElement, { key: 'PageDown' })).toBe(false)

		expect(items[10]).toHaveFocus()

		fireEvent.keyDown(items[10] as HTMLElement, { key: 'PageUp' })

		expect(items[0]).toHaveFocus()
	})

	it('ignores non-Enter/Space keys', () => {
		const onAction = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem onAction={onAction}>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.keyDown(screen.getByText('Item'), { key: 'ArrowDown' })

		expect(onAction).not.toHaveBeenCalled()
	})

	it('activates a link row on Space and cancels the page scroll', () => {
		const onAction = vi.fn()

		const onKeyDown = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem href="#about" onAction={onAction} onKeyDown={onKeyDown}>
						About
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('About').closest('a') as HTMLAnchorElement

		const onNativeClick = vi.fn()

		item.addEventListener('click', onNativeClick)

		// fireEvent returns false when the event's default was prevented.
		expect(fireEvent.keyDown(item, { key: ' ' })).toBe(false)

		// Space clicks the anchor, so the row navigates and selects.
		expect(onNativeClick).toHaveBeenCalledTimes(1)

		expect(onAction).toHaveBeenCalledTimes(1)

		expect(onKeyDown).toHaveBeenCalledTimes(1)
	})

	it('leaves Enter on a link row to the native anchor', () => {
		const onAction = vi.fn()

		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem href="#about" onAction={onAction}>
						About
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('About').closest('a') as HTMLAnchorElement

		// Enter must keep its default, or the anchor cannot navigate.
		expect(fireEvent.keyDown(item, { key: 'Enter' })).toBe(true)

		expect(onAction).not.toHaveBeenCalled()
	})

	it('gives a link row that opens a new tab noopener noreferrer', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem href="/about" target="_blank">
						About
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('About').closest('a') as HTMLElement

		expect(item).toHaveAttribute('rel', 'noopener noreferrer')
	})

	it('keeps the caller attributes on a disabled link row, but not the link ones', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem
						href="/about"
						target="_blank"
						disabled
						aria-label="About us"
						data-testid="about"
					>
						About
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByTestId('about')

		expect(item).toHaveAttribute('aria-label', 'About us')

		expect(item).not.toHaveAttribute('target')

		expect(item).not.toHaveAttribute('rel')
	})

	it('renders the disabled href variant as a non-navigable element', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem href="/about" disabled>
						About
					</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const item = screen.getByText('About').closest('[role="menuitem"]') as HTMLElement

		expect(item).toHaveAttribute('data-disabled')

		expect(item).toHaveAttribute('aria-disabled', 'true')

		expect(item).not.toHaveAttribute('href')

		expect(item.tagName).not.toBe('A')
	})
})

/**
 * The viewport both menu panels render. It owns the height policy, the stepped
 * height cap, and the edge fade, so each is pinned here once rather than at
 * each call site.
 */
describe('MenuViewport', () => {
	/**
	 * The viewport on its own. `useMenuCapped` reads `false` outside a `Menu`, so
	 * the capped arm supplies the context the flag travels on.
	 */
	const viewportFor = (capped: boolean, ref?: Ref<HTMLDivElement>) => {
		const { container, unmount } = renderUI(
			<MenuCappedContext value={capped}>
				<MenuPointerLevel>
					<MenuViewport ref={ref}>
						<span>Item</span>
					</MenuViewport>
				</MenuPointerLevel>
			</MenuCappedContext>,
		)

		return { viewport: getSlot(container, 'menu-viewport'), unmount }
	}

	it('fades its edges in CSS whether or not it is capped', () => {
		// A viewport whose rows fit has no mask, so the fade needs no gate.
		for (const capped of [false, true]) {
			expect(viewportFor(capped).viewport).toHaveClass('scroll-fade-block')
		}
	})

	it('passes an incoming ref to its node and clears it on detach', () => {
		const seen: (HTMLElement | null)[] = []

		const { viewport, unmount } = viewportFor(true, (node) => {
			seen.push(node)
		})

		expect(seen).toEqual([viewport])

		unmount()

		expect(seen).toEqual([viewport, null])
	})
})

describe('MenuSub', () => {
	// A key opens a submenu as it opens the root menu: on the first enabled row,
	// else on the panel. The panel then holds the keys, and ArrowLeft goes back.
	it('focuses the panel of a key-opened submenu with no enabled row', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuSub label="More">
						<MenuItem disabled>Nested</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const row = screen.getByRole('menuitem', { name: /More/ })

		row.focus()

		fireEvent.keyDown(row, { key: 'ArrowRight' })

		const panel = screen.getByRole('menu', { name: 'More' })

		expect(panel).toHaveFocus()

		fireEvent.keyDown(panel, { key: 'ArrowLeft' })

		expect(row).toHaveFocus()
	})

	it('reports both ends of the submenu open state', () => {
		const onOpenChange = vi.fn()

		renderUI(staticSubmenu({ onOpenChange }))

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('menuitem', { name: /More/ }))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)

		// Escape inside the panel collapses it through the enclosing level, which owns
		// which submenu is open: a route this row never calls itself.
		fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Nested' }), { key: 'Escape' })

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		expect(onOpenChange).toHaveBeenCalledTimes(2)
	})

	// A submenu panel takes the surface of its MenuContent, also at a deeper
	// level: the glass prop of the content wins over the ambient flag.
	it.each([
		['flat by default', {}, false],
		['glass when the content is glass', { glass: true }, true],
		['glass inside a GlassProvider', { inGlass: true }, true],
		[
			'flat when the content opts out inside a GlassProvider',
			{ inGlass: true, glass: false },
			false,
		],
	])(
		'shows the submenu panels %s',
		(_name, { glass, inGlass }: { glass?: boolean; inGlass?: boolean }, expected) => {
			const Scope = inGlass ? GlassProvider : Fragment

			renderUI(
				<Scope>
					<Menu defaultOpen>
						<MenuContent glass={glass}>
							<MenuSub label="More">
								<MenuSub label="Deeper">
									<MenuItem>Nested</MenuItem>
								</MenuSub>
							</MenuSub>
						</MenuContent>
					</Menu>
				</Scope>,
			)

			fireEvent.click(screen.getByRole('menuitem', { name: /More/ }))

			fireEvent.click(screen.getByRole('menuitem', { name: /Deeper/ }))

			const panels = screen.getAllByRole('menu')

			expect(panels).toHaveLength(3)

			for (const panel of panels) expect(panel.hasAttribute('data-glass')).toBe(expected)
		},
	)

	// The keyboard closes a submenu back to its parent row in the model of the menu
	// it hangs off: real focus on the row in a static menu, and focus on the trigger
	// with the row as its active descendant in a dropdown, whose trigger keeps focus
	// while it is open.
	it.each<['static' | 'dropdown', string]>([
		['static', 'Escape'],
		['static', 'ArrowLeft'],
		['dropdown', 'Escape'],
		['dropdown', 'ArrowLeft'],
	])('hands the cursor back in a %s menu on %s from the submenu', (model, key) => {
		renderUI(
			<Menu {...(model === 'dropdown' ? { placement: 'bottom-start' } : { defaultOpen: true })}>
				{model === 'dropdown' && (
					<MenuTrigger>
						<button type="button">Open</button>
					</MenuTrigger>
				)}
				<MenuContent>
					<MenuSub label="More">
						<MenuItem>Nested</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		if (model === 'dropdown') fireEvent.click(screen.getByText('Open'))

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.keyDown(row, { key: 'Enter' })

		const nested = screen.getByRole('menuitem', { name: 'Nested' })

		expect(nested).toHaveFocus()

		fireEvent.keyDown(nested, { key })

		expect(row).toBeCollapsed()

		expect(row).toHaveFocus()
	})

	// A hover or a click leaves the focus on the parent row, so the back arrow
	// comes to the row and not to the panel.
	it('closes one submenu on ArrowLeft from the parent row that a click opened', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuSub label="More">
						<MenuSub label="Deeper">
							<MenuItem>Nested</MenuItem>
						</MenuSub>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const more = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.click(more, { detail: 1 })

		const deeper = screen.getByRole('menuitem', { name: /Deeper/ })

		fireEvent.click(deeper, { detail: 1 })

		fireEvent.keyDown(deeper, { key: 'ArrowLeft' })

		expect(deeper).toBeCollapsed()

		expect(more).toBeExpanded()

		act(() => more.focus())

		fireEvent.keyDown(more, { key: 'ArrowLeft' })

		expect(more).toBeCollapsed()

		expect(more).toHaveFocus()
	})

	it.each<['panel' | 'sheet', boolean]>([
		['panel', false],
		['sheet', true],
	])(
		'closes a submenu in a %s when its row turns disabled, and keeps it closed',
		(_form, phone) => {
			if (phone) stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

			const menu = (disabled: boolean) => (
				<Menu placement="bottom-start" defaultOpen>
					<MenuTrigger>
						<button type="button">Open</button>
					</MenuTrigger>
					<MenuContent>
						<MenuSub label="More" disabled={disabled}>
							<MenuItem>Nested</MenuItem>
						</MenuSub>
					</MenuContent>
				</Menu>
			)

			const { rerender } = renderUI(menu(false))

			const row = screen.getByRole('menuitem', { name: /More/ })

			fireEvent.click(row, { detail: 1 })

			expect(row).toBeExpanded()

			act(() => screen.getByRole('menuitem', { name: 'Nested' }).focus())

			rerender(menu(true))

			expect(row).toBeCollapsed()

			// The keys go on from the row, not from `<body>`.
			expect(row).toHaveFocus()

			rerender(menu(false))

			expect(row).toBeCollapsed()
		},
	)

	it('closes each submenu around the row on a pick in a static menu', () => {
		renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuSub label="More">
						<MenuSub label="Deeper">
							<MenuItem>Nested</MenuItem>
						</MenuSub>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const more = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.click(more)

		fireEvent.click(screen.getByRole('menuitem', { name: /Deeper/ }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Nested' }))

		expect(more).toBeCollapsed()

		expect(more).toHaveFocus()
	})

	it('closes only the submenu on a pick in a static menu, and opens it again', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Menu defaultOpen onOpenChange={onOpenChange}>
				<MenuContent>
					<MenuSub label="More">
						<MenuItem>Nested</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.click(row)

		const nested = screen.getByRole('menuitem', { name: 'Nested' })

		expect(nested).toHaveFocus()

		fireEvent.click(nested)

		expect(row).toBeCollapsed()

		expect(row).toHaveFocus()

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.click(row)

		expect(row).toBeExpanded()
	})

	// A key that opens the menu moves the focus to the first row. When that row
	// is a submenu row, the repeats of a held key come to it.
	it('does not open a submenu on a repeat Enter or Space on its row', () => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		expect(fireEvent.keyDown(row, { key: 'Enter', repeat: true })).toBe(false)

		expect(fireEvent.keyDown(row, { key: ' ', repeat: true })).toBe(false)

		expect(row).toBeCollapsed()
	})

	it('does not toggle a submenu of a sheet on a repeat Enter or Space on its row', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		renderUI(
			<Menu placement="bottom-start" sheet>
				<MenuTrigger>
					<button type="button">Open</button>
				</MenuTrigger>
				<MenuContent>
					<MenuSub label="More">
						<MenuItem>Nested</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		await setupUser().click(screen.getByRole('button', { name: 'Open' }))

		const row = await screen.findByRole('menuitem', { name: /More/ })

		for (const key of ['Enter', ' ']) {
			expect(fireEvent.keyDown(row, { key, repeat: true })).toBe(false)

			expect(row).toBeCollapsed()
		}

		fireEvent.keyDown(row, { key: 'Enter' })

		expect(row).toBeExpanded()
	})

	// Alt+ArrowLeft and Cmd+ArrowLeft are the browser's Back. The panel lets the
	// chord through and keeps the submenu open.
	it.each<[string, { altKey?: boolean; metaKey?: boolean }]>([
		['Alt', { altKey: true }],
		['Meta', { metaKey: true }],
	])('keeps the submenu open on %s+ArrowLeft from the submenu', (_name, modifier) => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.keyDown(row, { key: 'Enter' })

		const nested = screen.getByRole('menuitem', { name: 'Nested' })

		const allowed = fireEvent.keyDown(nested, { key: 'ArrowLeft', ...modifier })

		expect(allowed).toBe(true)

		expect(row).toBeExpanded()
	})

	// Focus that leaves the parent row for anywhere in the open panel is the open
	// completing. The panel takes focus itself from a press on its padding, a
	// heading, a separator, or the gap between two rows.
	it.each<[string, (panel: HTMLElement) => HTMLElement]>([
		['a row of the panel', () => screen.getByRole('menuitem', { name: 'Nested' })],
		['the panel itself', (panel) => panel],
	])('keeps the submenu open when focus moves to %s', (_name, target) => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.click(row)

		const panel = present(
			screen.getByRole('menuitem', { name: 'Nested' }).closest<HTMLElement>('[role="menu"]'),
			'submenu panel',
		)

		fireEvent.blur(row, { relatedTarget: target(panel) })

		expect(row).toBeExpanded()
	})

	// A click only opens, as in a native menu, and the cursor stays on the row.
	// The press keeps focus where it is: Safari and Firefox on macOS move focus off
	// a pressed button, and the blur would close the submenu.
	it('opens a submenu on a click and keeps focus on the row', () => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		expect(fireEvent.mouseDown(row)).toBe(false)

		fireEvent.click(row, { detail: 1 })

		expect(row).toBeExpanded()

		expect(row).toHaveFocus()

		fireEvent.click(row, { detail: 1 })

		expect(row).toBeExpanded()

		expect(row).toHaveFocus()
	})

	it('keeps focus on the row of an open submenu on a repeat Enter or Space', () => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.mouseDown(row)

		fireEvent.click(row, { detail: 1 })

		for (const key of ['Enter', ' ']) {
			expect(fireEvent.keyDown(row, { key, repeat: true })).toBe(false)

			expect(row).toHaveFocus()
		}
	})

	it('keeps a submenu that hover opened open on a click, with focus on the row', () => {
		renderUI(staticSubmenu())

		const row = screen.getByRole('menuitem', { name: /More/ })

		fireEvent.pointerMove(row, { pointerType: 'mouse' })

		expect(row).toBeExpanded()

		fireEvent.click(row, { detail: 1 })

		expect(row).toBeExpanded()

		expect(row).toHaveFocus()
	})

	// A dropdown clicks its active row on Enter / Space, with no pointer behind the
	// click (`detail` 0). That is a key, so focus goes into the panel (APG).
	it('moves focus into the submenu on a click with no pointer', () => {
		renderUI(staticSubmenu())

		fireEvent.click(screen.getByRole('menuitem', { name: /More/ }))

		expect(screen.getByRole('menuitem', { name: 'Nested' })).toHaveFocus()
	})
})

// The pointer that leaves the rows of a menu takes the roving cursor with it. The next
// arrow key then starts again at the first row, as at a pointer open.
describe('Menu pointer leave', () => {
	const mouse = { pointerType: 'mouse' }

	/** The rows `First` and `Second`, and a submenu row `More` that holds `Nested`. */
	const rows = (
		<>
			<MenuItem>First</MenuItem>
			<MenuItem>Second</MenuItem>
			<MenuSub label="More">
				<MenuItem>Nested</MenuItem>
			</MenuSub>
		</>
	)

	const row = (name: string | RegExp) => screen.getByRole('menuitem', { name })

	/** Opens a dropdown with {@link rows} by a pointer click, and gives its trigger. */
	function openDropdown() {
		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button type="button">Open</button>
				</MenuTrigger>
				<MenuContent>{rows}</MenuContent>
			</Menu>,
		)

		const trigger = screen.getByRole('button', { name: 'Open' })

		fireEvent.click(trigger, { detail: 1 })

		return trigger
	}

	/** Opens a dropdown, a context menu, or a static menu with {@link rows}. */
	function openFocusMenu(model: 'dropdown' | 'context' | 'static') {
		if (model === 'dropdown') {
			openDropdown()

			return
		}

		const { container } = renderUI(
			<Menu defaultOpen={model === 'static'}>
				<MenuContent aria-label="Actions">{rows}</MenuContent>
			</Menu>,
		)

		if (model === 'context') fireEvent.contextMenu(getSlot(container, 'menu'))
	}

	/** The viewport that holds the rows of `panel`, whose leave the level reads. */
	const getRows = (panel: HTMLElement) => getSlot(panel, 'menu-viewport')

	/** The panel of the menu, before the panel of its submenu in the order of the document. */
	const rootPanel = () => screen.getAllByRole('menu')[0] as HTMLElement

	it.each(['dropdown', 'context', 'static'] as const)(
		'moves focus from the row to the panel of a %s menu, and the next ArrowDown starts at the first row',
		(model) => {
			openFocusMenu(model)

			fireEvent.pointerMove(row('Second'), mouse)

			expect(row('Second')).toHaveFocus()

			fireEvent.pointerLeave(getRows(rootPanel()), mouse)

			expect(rootPanel()).toHaveFocus()

			fireEvent.keyDown(rootPanel(), { key: 'ArrowDown' })

			expect(row('First')).toHaveFocus()
		},
	)

	// A tap fires `pointerleave` after it lifts. Touch has no hover to clear.
	it('keeps the cursor on a touch leave', () => {
		openFocusMenu('context')

		act(() => row('Second').focus())

		fireEvent.pointerLeave(getRows(rootPanel()), { pointerType: 'touch' })

		expect(row('Second')).toHaveFocus()
	})

	// The pointer crosses the gap between the two panels on its way into the
	// submenu. The parent row keeps the cursor, and its submenu stays open.
	it('keeps the cursor on the parent row of an open submenu', () => {
		openFocusMenu('context')

		fireEvent.pointerMove(row(/More/), mouse)

		expect(row(/More/)).toBeExpanded()

		fireEvent.pointerLeave(getRows(rootPanel()), mouse)

		expect(row(/More/)).toHaveFocus()

		expect(row(/More/)).toBeExpanded()
	})

	// The submenu panel is a level of its own, so its leave clears its own rows
	// and leaves the submenu open on its parent row.
	it('moves focus from a submenu row to the submenu panel, and the submenu stays open', () => {
		openFocusMenu('context')

		fireEvent.pointerMove(row(/More/), mouse)

		fireEvent.pointerMove(row('Nested'), mouse)

		expect(row('Nested')).toHaveFocus()

		const submenu = screen.getByRole('menu', { name: /More/ })

		fireEvent.pointerLeave(getRows(submenu), mouse)

		expect(submenu).toHaveFocus()

		expect(row(/More/)).toBeExpanded()

		fireEvent.keyDown(submenu, { key: 'ArrowDown' })

		expect(row('Nested')).toHaveFocus()
	})
})

describe('MenuLabel / MenuText / MenuDescription / MenuShortcut', () => {
	it('renders MenuLabel with data-slot="menu-label"', () => {
		const { container } = renderUI(<MenuLabel>Label</MenuLabel>)

		expect(bySlot(container, 'menu-label')).toHaveTextContent('Label')
	})

	it('renders MenuDescription with data-slot="menu-description"', () => {
		const { container } = renderUI(<MenuDescription>Info</MenuDescription>)

		expect(bySlot(container, 'menu-description')).toHaveTextContent('Info')
	})

	it('renders MenuText with data-slot="menu-text", which stacks the label over the description', () => {
		const { container } = renderUI(
			<MenuText>
				<MenuLabel>Label</MenuLabel>

				<MenuDescription>Info</MenuDescription>
			</MenuText>,
		)

		const text = bySlot(container, 'menu-text')

		expect(text).toContainElement(bySlot(container, 'menu-label'))

		expect(text).toContainElement(bySlot(container, 'menu-description'))

		expect(text).toHaveClass('flex-col')
	})
})

describe('MenuTrigger fallback button', () => {
	it('renders a plain button when children is not a React element', () => {
		const { container } = renderUI(
			<Menu>
				<MenuTrigger>Open</MenuTrigger>
			</Menu>,
		)

		const trigger = bySlot(container, 'menu-trigger')

		expect(trigger?.tagName).toBe('BUTTON')

		expect(trigger).toHaveTextContent('Open')

		expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
	})
})

describe('Menu context-menu mode', () => {
	it('opens the menu in response to a contextmenu event when no placement is set', () => {
		const { container } = renderUI(
			<Menu>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		const root = getSlot(container, 'menu')

		// Without a placement prop the root wrapper opts into context-menu mode.
		// The wrapper holds arbitrary page content and implements no keyboard
		// model; it must NOT carry role="application", which suppresses AT
		// browse-mode for everything inside it.
		expect(root).not.toHaveAttribute('role')

		fireEvent.contextMenu(root, { clientX: 50, clientY: 80 })

		// After a context-menu open, the menu surface is rendered with role="menu".
		expect(container.querySelector('[role="menu"]')).toBeInTheDocument()
	})

	// A context menu has no trigger to name it, so it takes its name from the
	// content, as a `static` menu does.
	it.each([
		['aria-label', { 'aria-label': 'Row actions' }],
		['aria-labelledby', { 'aria-labelledby': 'context-menu-name' }],
	])('names the context menu through %s', (_name, nameProps) => {
		const { container } = renderUI(
			<>
				<span id="context-menu-name">Row actions</span>
				<Menu>
					<MenuContent {...nameProps}>
						<MenuItem>Item</MenuItem>
					</MenuContent>
				</Menu>
			</>,
		)

		fireEvent.contextMenu(getSlot(container, 'menu'), { clientX: 50, clientY: 80 })

		expect(screen.getByRole('menu', { name: 'Row actions' })).toBeInTheDocument()
	})

	// A surface inside the menu, such as the grid, opens it through `openAt` and
	// not through the handlers of the wrapper, so the menu itself refuses it.
	it('reports no open from openAt while the menu is disabled', () => {
		const onOpenChange = vi.fn()

		function Opener() {
			const { openAt } = useMenuActions()

			return (
				<button type="button" onClick={(event) => openAt(event.currentTarget, 0, 0)}>
					Open
				</button>
			)
		}

		const menu = (disabled: boolean) => (
			<Menu disabled={disabled} onOpenChange={onOpenChange}>
				<Opener />
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>
		)

		const { rerender } = renderUI(menu(true))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		rerender(menu(false))

		fireEvent.click(screen.getByRole('button', { name: 'Open' }))

		expect(onOpenChange.mock.calls).toEqual([[true]])

		expect(screen.getByRole('menu')).toBeInTheDocument()
	})

	it('does not open from a contextmenu event when placement is provided (dropdown mode)', () => {
		const { container } = renderUI(dropdown())

		const root = getSlot(container, 'menu')

		fireEvent.contextMenu(root, { clientX: 50, clientY: 80 })

		// A dropdown menu opens through its trigger only; right-click stays the
		// browser's.
		expect(container.querySelector('[role="menu"]')).not.toBeInTheDocument()
	})
})

describe('Menu nested context surfaces', () => {
	function renderNested(onAncestorContextMenu = vi.fn()) {
		renderUI(
			// biome-ignore lint/a11y/noStaticElementInteractions: the test listens for the bubble only.
			<div onContextMenu={onAncestorContextMenu}>
				<Menu>
					<div data-testid="outer-surface">
						<Menu>
							<div data-testid="inner-surface">inner content</div>
							<MenuContent aria-label="Inner actions">
								<MenuItem>Inner item</MenuItem>
							</MenuContent>
						</Menu>
					</div>
					<MenuContent aria-label="Outer actions">
						<MenuItem>Outer item</MenuItem>
					</MenuContent>
				</Menu>
			</div>,
		)

		return onAncestorContextMenu
	}

	// The inner surface handles the right-click, so the event must not reach
	// the outer surface and open a second menu at the same cursor.
	it('opens only the inner menu on a right-click of inner content', () => {
		renderNested()

		fireEvent.contextMenu(screen.getByTestId('inner-surface'), { clientX: 50, clientY: 80 })

		expect(screen.getAllByRole('menu')).toHaveLength(1)

		expect(screen.getByRole('menu', { name: 'Inner actions' })).toBeInTheDocument()
	})

	// Ctrl + secondary click yields to the native menu of the browser; the
	// surface leaves that event free.
	it('leaves a Ctrl + secondary-button contextmenu free for an ancestor', () => {
		const onAncestorContextMenu = renderNested()

		fireEvent.contextMenu(screen.getByTestId('inner-surface'), { ctrlKey: true, button: 2 })

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		expect(onAncestorContextMenu).toHaveBeenCalledTimes(1)
	})
})

describe('MenuItem density', () => {
	// The row reads no context. Its padding, gap, and text are stepped classes,
	// and the nearest `data-density` scope selects the step in CSS.
	it('writes padding, gap, and text as stepped classes', () => {
		const { container } = renderUI(
			<Menu defaultOpen>
				<MenuContent>
					<MenuItem>Item</MenuItem>
				</MenuContent>
			</Menu>,
		)

		expect(bySlot(container, 'menu-item')).toHaveClass(
			'density-gap-[1.5,2.25,3,3.75,4.5]',
			'density-px-[1.5,2.25,3,3.75,4.5]',
			'density-py-[0.5,1,1.5,2,2.5]',
			'density-text-[xs,sm,base,lg,xl]',
		)
	})
})

/**
 * A dropdown on a phone opens as a bottom sheet. The phone is a stubbed media
 * query: no hover and a narrow viewport. The jsdom stub matches nothing, so the
 * other suites get the popover.
 */
describe('Menu on a phone', () => {
	function renderPhoneMenu({
		sheet,
		title,
		description,
		glass,
		inGlass = false,
		label,
		labelledby,
		trigger = <button type="button">Add tile</button>,
	}: {
		sheet?: boolean
		title?: string
		description?: string
		glass?: boolean
		/** Renders the menu inside a `<GlassProvider>`. */
		inGlass?: boolean
		label?: string
		labelledby?: string
		trigger?: ReactNode
	} = {}) {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const onAction = vi.fn()

		const user = setupUser()

		const Scope = inGlass ? GlassProvider : Fragment

		renderUI(
			<Scope>
				<h2 id="tile-menu-name">Dashboard tiles</h2>

				<span id="add-tile-name">Add tile</span>

				<Menu placement="bottom-start" sheet={sheet}>
					<MenuTrigger>{trigger}</MenuTrigger>

					<MenuContent
						title={title}
						description={description}
						glass={glass}
						aria-label={label}
						aria-labelledby={labelledby}
					>
						<MenuItem onAction={onAction}>Orders</MenuItem>
						<MenuItem>Revenue</MenuItem>
					</MenuContent>
				</Menu>
			</Scope>,
		)

		return { onAction, user }
	}

	it('opens a dropdown as a sheet that the trigger names', async () => {
		const { user } = renderPhoneMenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const sheet = screen.getByRole('dialog', { name: 'Add tile' })

		const menu = screen.getByRole('menu')

		expect(sheet).toContainElement(menu)

		expect(screen.getByRole('button', { name: 'Add tile' })).toControl(menu)
	})

	// The menu panel slides in. A focus on it at the start of the slide makes
	// iOS scroll the page, so a press leaves the focus to the dialog root.
	it('focuses the dialog of the sheet, not the menu, after a press', async () => {
		const { user } = renderPhoneMenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const sheet = screen.getByRole('dialog', { name: 'Add tile' })

		await waitFor(() => expect(sheet).toHaveFocus())

		expect(screen.getByRole('menu')).not.toHaveFocus()
	})

	// The keys of the menu go on the dialog, which has the focus after a press.
	it('moves to the first row on ArrowDown after a press', async () => {
		const { user } = renderPhoneMenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		await waitFor(() => expect(screen.getByRole('dialog', { name: 'Add tile' })).toHaveFocus())

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('menuitem', { name: 'Orders' })).toHaveFocus()
	})

	it('takes the title of the content as its heading', async () => {
		const { user } = renderPhoneMenu({ title: 'New tile' })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(screen.getByRole('dialog', { name: 'New tile' })).toBeInTheDocument()
	})

	it('shows the description of the content below its heading', async () => {
		const { user } = renderPhoneMenu({ title: 'New tile', description: 'Pick a chart' })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(screen.getByRole('dialog', { name: 'New tile' })).toHaveAccessibleDescription(
			'Pick a chart',
		)
	})

	it.each([
		['the trigger', undefined, 'Add tile'],
		['the title of the content', 'New tile', 'New tile'],
	])('names the menu in the sheet by the heading from %s', async (_name, title, name) => {
		const { user } = renderPhoneMenu({ title })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(screen.getByRole('menu', { name })).toBeInTheDocument()
	})

	// The name of the trigger comes from an aria-label that is not empty, else
	// from its aria-labelledby, else from its text. An icon has no text.
	it.each([
		[
			'an aria-labelledby',
			<button key="labelledby" type="button" aria-labelledby="add-tile-name">
				<svg aria-hidden="true" />
			</button>,
		],
		[
			'an empty aria-label and text',
			// biome-ignore lint/a11y/useValidAriaValues: the empty aria-label is the case under test
			<button key="empty" type="button" aria-label="">
				Add tile
			</button>,
		],
	])('names the sheet and the menu by a trigger with %s', async (_name, trigger) => {
		const { user } = renderPhoneMenu({ trigger })

		await user.click(screen.getByRole('button'))

		expect(screen.getByRole('dialog', { name: 'Add tile' })).toBeInTheDocument()

		expect(screen.getByRole('menu', { name: 'Add tile' })).toBeInTheDocument()
	})

	// A name from the consumer names the menu, as in the popover. The heading
	// and the name of the sheet stay the title or the trigger.
	it.each([
		['the aria-label of the content', { label: 'Tile types' }, 'Tile types'],
		['the aria-labelledby of the content', { labelledby: 'tile-menu-name' }, 'Dashboard tiles'],
	])('names the menu in the sheet by %s', async (_name, props, name) => {
		const { user } = renderPhoneMenu({ title: 'New tile', ...props })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(screen.getByRole('menu', { name })).toBeInTheDocument()

		expect(screen.getByRole('dialog', { name: 'New tile' })).toBeInTheDocument()
	})

	// The sheet replaces the popover, so it takes the surface that the
	// popover has. The Surfaces setting of the reader is solid by default.
	it.each([
		['flat by default', {}, false],
		['glass when the content is glass', { glass: true }, true],
		['glass inside a GlassProvider', { inGlass: true }, true],
		[
			'flat when the content opts out inside a GlassProvider',
			{ inGlass: true, glass: false },
			false,
		],
	])('shows the sheet %s', async (_name, props, glass) => {
		const { user } = renderPhoneMenu(props)

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(
			getSlot(screen.getByRole('dialog', { name: 'Add tile' }), 'drawer').hasAttribute(
				'data-glass',
			),
		).toBe(glass)
	})

	it('closes the sheet when a row is selected', async () => {
		const { onAction, user } = renderPhoneMenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		await user.click(screen.getByRole('menuitem', { name: 'Orders' }))

		expect(onAction).toHaveBeenCalledTimes(1)

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('closes the sheet with the X in its header', async () => {
		const { onAction, user } = renderPhoneMenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const close = screen.getByRole('button', { name: 'Close' })

		const sheet = screen.getByRole('dialog', { name: 'Add tile' })

		// The X is the one close of the sheet, so the sheet has no footer row.
		expect(getSlot(sheet, 'drawer-header')).toContainElement(close)

		expect(bySlot(sheet, 'drawer-footer')).toBeNull()

		await user.click(close)

		expect(onAction).not.toHaveBeenCalled()

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	// With no heading there is no header to hold the X.
	it('shows the Close button in a footer when the sheet has no heading', async () => {
		const { user } = renderPhoneMenu({ title: '' })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const sheet = screen.getByRole('dialog')

		expect(bySlot(sheet, 'drawer-header')).toBeNull()

		expect(getSlot(sheet, 'drawer-footer')).toContainElement(
			screen.getByRole('button', { name: 'Close' }),
		)
	})

	function renderPhoneSubmenu() {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const onAction = vi.fn()

		const user = setupUser()

		renderUI(
			<Menu placement="bottom-start">
				<MenuTrigger>
					<button type="button">Add tile</button>
				</MenuTrigger>

				<MenuContent>
					<MenuItem>Orders</MenuItem>
					<MenuSub label="Charts">
						<MenuItem onAction={onAction}>Line</MenuItem>
						<MenuItem>Bar</MenuItem>
					</MenuSub>
				</MenuContent>
			</Menu>,
		)

		return { onAction, user }
	}

	it('shows the rows of a submenu below its row in the sheet', async () => {
		const { onAction, user } = renderPhoneSubmenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const row = screen.getByRole('menuitem', { name: 'Charts' })

		expect(row).toBeCollapsed()

		expect(row).not.toHaveAttribute('aria-haspopup')

		expect(screen.queryByRole('menuitem', { name: 'Line' })).not.toBeInTheDocument()

		await user.click(row)

		const group = screen.getByRole('group', { name: 'Charts' })

		expect(row).toBeExpanded()

		expect(row).toControl(group)

		// In the sheet, not in a floating panel of its own.
		expect(screen.getByRole('menu')).toContainElement(group)

		await user.click(screen.getByRole('menuitem', { name: 'Line' }))

		expect(onAction).toHaveBeenCalledTimes(1)

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('hides the rows of a submenu on a second tap and on the arrow back', async () => {
		const { user } = renderPhoneSubmenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const row = screen.getByRole('menuitem', { name: 'Charts' })

		await user.click(row)

		await user.click(row)

		expect(screen.queryByRole('group')).not.toBeInTheDocument()

		row.focus()

		await user.keyboard('{ArrowRight}')

		const line = screen.getByRole('menuitem', { name: 'Line' })

		line.focus()

		await user.keyboard('{ArrowLeft}')

		expect(screen.queryByRole('group')).not.toBeInTheDocument()

		expect(row).toHaveFocus()
	})

	it('hides the rows of a submenu on the arrow back from its row', async () => {
		const { user } = renderPhoneSubmenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const row = screen.getByRole('menuitem', { name: 'Charts' })

		await user.click(row)

		row.focus()

		await user.keyboard('{ArrowLeft}')

		expect(row).toBeCollapsed()

		expect(row).toHaveFocus()
	})

	// Alt+ArrowRight and Alt+ArrowLeft are the browser's history. The row and the
	// group let the chord through and keep the rows as they are.
	it('lets a browser chord through on a submenu row and its group', async () => {
		const { user } = renderPhoneSubmenu()

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		const row = screen.getByRole('menuitem', { name: 'Charts' })

		expect(fireEvent.keyDown(row, { key: 'ArrowRight', altKey: true })).toBe(true)

		expect(row).toBeCollapsed()

		await user.click(row)

		expect(fireEvent.keyDown(row, { key: 'ArrowLeft', altKey: true })).toBe(true)

		expect(row).toBeExpanded()

		const line = screen.getByRole('menuitem', { name: 'Line' })

		expect(fireEvent.keyDown(line, { key: 'ArrowLeft', metaKey: true })).toBe(true)

		expect(screen.getByRole('group', { name: 'Charts' })).toBeInTheDocument()
	})

	it('opens a context menu as a popover', () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		renderUI(
			<Menu>
				<div data-testid="surface">Right-click</div>

				<MenuContent>
					<MenuItem>Orders</MenuItem>
				</MenuContent>
			</Menu>,
		)

		fireEvent.contextMenu(screen.getByTestId('surface'))

		expect(screen.getByRole('menu')).toBeInTheDocument()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('keeps the popover when the sheet is turned off', async () => {
		const { user } = renderPhoneMenu({ sheet: false })

		await user.click(screen.getByRole('button', { name: 'Add tile' }))

		expect(screen.getByRole('menu')).toBeInTheDocument()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})
})

describe('Menu controlled', () => {
	it('reflects a controlled open prop on the trigger', () => {
		renderUI(dropdown({ open: true }))

		expect(screen.getByText('Open')).toBeExpanded()
	})

	it('reports open requests through onOpenChange without self-opening while controlled', () => {
		const onOpenChange = vi.fn()

		renderUI(dropdown({ open: false, onOpenChange }))

		const trigger = screen.getByText('Open')

		fireEvent.click(trigger)

		// Controlled: the request is reported, but the parent owns the state, so
		// the menu stays closed until `open` flips.
		expect(onOpenChange).toHaveBeenCalledWith(true)

		expect(trigger).toBeCollapsed()
	})
})
