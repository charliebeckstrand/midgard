import type { ReactNode } from 'react'
import { Suspense, use, useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Sidebar, SidebarItem } from '../../components/sidebar'
import { Tab, TabList, Tabs } from '../../components/tabs'
import { SidebarLayout } from '../../layouts/sidebar/sidebar'
import { SIDEBAR } from '../../providers/appearance/appearance-storage'
import { dan } from '../../recipes/kiso/dan'
import { BREAKPOINT_WIDTHS, adaptive } from '../../utilities/responsive'
import { readChoice, writeChoice } from '../../utilities/stored-choice'
import {
	act,
	bySlot,
	fireEvent,
	getSlot,
	noop,
	present,
	readDensityStep,
	renderUI,
	screen,
	within,
} from '../helpers'
import { attach } from '../helpers/attach'
import { deferred } from '../helpers/deferred'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/** The inline desktop panel (`data-slot="sidebar-panel"`), which takes the width of the sidebar. */
const DESKTOP_PANEL = '[data-slot="sidebar-panel"]'

/** The hot zone at the start edge, which opens the floating sheet under a pointer. */
const HOT_ZONE = '[data-slot="sidebar-layout"] > [aria-hidden="true"]'

/** The start-edge buffer of the floating sheet. */
const BUFFER = `[class~="${dan.size.sidebar.edge}"]`

/** The copy of the sidebar in the floating sheet. The inline panel holds the other copy. */
const inSheet = (text: string) =>
	screen.queryAllByText(text).find((element) => element.closest('[data-slot="overlay"]')) ?? null

/**
 * Stubs `matchMedia` with a viewport `width` wide, and returns a function that
 * sets a new width and tells each listener.
 */
function stubViewport(width: string): (next: string) => void {
	let current = Number.parseFloat(width)

	const listeners = new Set<() => void>()

	vi.stubGlobal(
		'matchMedia',
		vi.fn((query: string) => {
			const min = /min-width: ([\d.]+)rem/.exec(query)?.[1]

			return {
				get matches() {
					return min !== undefined && Number(min) <= current
				},
				media: query,
				onchange: null,
				addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
				removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
				addListener: noop,
				removeListener: noop,
				dispatchEvent: () => false,
			} as unknown as MediaQueryList
		}),
	)

	return (next) => {
		current = Number.parseFloat(next)

		for (const listener of listeners) listener()
	}
}

describe('SidebarLayout', () => {
	it('renders the sidebar content', () => {
		renderUI(<SidebarLayout sidebar={<div>sidebar content</div>}>body</SidebarLayout>)

		expect(screen.getAllByText('sidebar content').length).toBeGreaterThan(0)
	})

	it('renders the navbar when provided', () => {
		renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>} navbar={<div>navbar content</div>}>
				body
			</SidebarLayout>,
		)

		expect(screen.getByText('navbar content')).toBeInTheDocument()
	})

	it('renders the header first in the main landmark, with the actions beside it', () => {
		renderUI(
			<SidebarLayout
				sidebar={<div>sidebar</div>}
				actions={<button type="button">Save</button>}
				header={<h1>Title</h1>}
			>
				content
			</SidebarLayout>,
		)

		const header = getSlot(screen.getByRole('main'), 'header')

		expect(header.parentElement?.firstElementChild).toBe(header)

		expect(header).toHaveTextContent('Title')

		expect(header).toContainElement(screen.getAllByRole('button', { name: 'Save' }).at(-1) ?? null)
	})

	it('renders desktop header actions when actions are provided', () => {
		renderUI(
			<SidebarLayout
				sidebar={<div>sidebar</div>}
				actions={<button type="button">Save</button>}
				header="Title"
			/>,
		)

		expect(screen.getAllByRole('button', { name: 'Save' }).length).toBeGreaterThan(0)
	})

	it('opens the mobile drawer when the trigger is clicked', () => {
		renderUI(<SidebarLayout sidebar={<div>drawer-sidebar</div>}>body</SidebarLayout>)

		// The inline desktop panel renders the sidebar already, so the drawer adds a copy.
		const before = screen.getAllByText('drawer-sidebar').length

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		expect(screen.getAllByText('drawer-sidebar')).toHaveLength(before + 1)
	})

	// Each surface holds a copy of the sidebar. An uncontrolled Sidebar keeps its
	// value in the layout, so a copy that mounts after a change in another copy
	// marks the same item.
	it('keeps the value of an uncontrolled Sidebar the same in each copy', () => {
		renderUI(
			<SidebarLayout
				sidebar={
					<Sidebar defaultValue="home">
						<SidebarItem value="home">Home</SidebarItem>
						<SidebarItem value="inbox">Inbox</SidebarItem>
					</Sidebar>
				}
			>
				body
			</SidebarLayout>,
		)

		const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		open()

		// The drawer copy is the one that shows.
		fireEvent.click(screen.getByRole('button', { name: 'Inbox' }))

		// The click closes the drawer. A new drawer copy mounts on the next open.
		open()

		expect(screen.getByRole('button', { name: 'Inbox' })).toHaveAttribute('aria-current', 'true')

		expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
	})

	it('keeps the value of a Tabs beside the Sidebar apart from the value of the Sidebar', () => {
		renderUI(
			<SidebarLayout
				sidebar={
					<>
						<Tabs defaultValue="a">
							<TabList aria-label="Views">
								<Tab value="a">A</Tab>
								<Tab value="b">B</Tab>
							</TabList>
						</Tabs>
						<Sidebar defaultValue="home">
							<SidebarItem value="home">Home</SidebarItem>
							<SidebarItem value="inbox">Inbox</SidebarItem>
						</Sidebar>
					</>
				}
			>
				body
			</SidebarLayout>,
		)

		const open = () => fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		open()

		fireEvent.click(screen.getByRole('button', { name: 'Inbox' }))

		open()

		expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute('aria-selected', 'true')
	})

	it('runs the effects of the copy of the sidebar that shows, and not of the hidden copy', () => {
		const mounted = vi.fn()

		function Probe() {
			useEffect(() => {
				mounted()
			}, [])

			return <div>probe</div>
		}

		const { container } = renderUI(<SidebarLayout sidebar={<Probe />}>body</SidebarLayout>)

		// The drawer layout hides the inline panel, so its copy rests in a hidden
		// Activity: in the DOM, with no effect.
		expect(container.querySelector(DESKTOP_PANEL)).toHaveTextContent('probe')

		expect(mounted).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		expect(mounted).toHaveBeenCalledTimes(1)
	})

	it('runs the effects of the aside only in the inline layout', () => {
		const mounted = vi.fn()

		function Probe() {
			useEffect(() => {
				mounted()
			}, [])

			return <div>aside-probe</div>
		}

		const drawer = renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>} aside={<Probe />}>
				body
			</SidebarLayout>,
		)

		expect(screen.getByText('aside-probe')).toBeInTheDocument()

		expect(mounted).not.toHaveBeenCalled()

		drawer.unmount()

		renderUI(
			<SidebarLayout layout="inline" sidebar={<div>sidebar</div>} aside={<Probe />}>
				body
			</SidebarLayout>,
		)

		expect(mounted).toHaveBeenCalledTimes(1)
	})

	it('runs the effects of the inline panel in the inline layout while locked', () => {
		const mounted = vi.fn()

		function Probe() {
			useEffect(() => {
				mounted()
			}, [])

			return <div>probe</div>
		}

		renderUI(
			<SidebarLayout layout="inline" sidebar={<Probe />}>
				body
			</SidebarLayout>,
		)

		expect(mounted).toHaveBeenCalledTimes(1)
	})

	it('tells assistive technology that the navbar button opens a dialog, and its state', () => {
		renderUI(<SidebarLayout sidebar={<div>drawer-sidebar</div>}>body</SidebarLayout>)

		const trigger = screen.getByRole('button', { name: 'Open navigation' })

		expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')

		expect(trigger).toBeCollapsed()

		fireEvent.click(trigger)

		expect(trigger).toBeExpanded()
	})

	it('names the drawer that holds the navigation', () => {
		renderUI(<SidebarLayout sidebar={<div>drawer-sidebar</div>}>body</SidebarLayout>)

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		expect(screen.getByRole('dialog', { name: 'Navigation' })).toBeInTheDocument()
	})

	it('reports the mobile drawer opening, and not the floating peek', () => {
		const onOpenChange = vi.fn()

		const { container } = renderUI(
			<SidebarLayout sidebar={<div>drawer-sidebar</div>} onOpenChange={onOpenChange}>
				body
			</SidebarLayout>,
		)

		const hotZone = container.querySelector(HOT_ZONE)

		if (!hotZone) throw new Error('hot zone missing')

		// The desktop peek is a pointer affordance over a Sheet the layout holds
		// separately; it is not the disclosure this prop reports.
		fireEvent.pointerEnter(hotZone)

		expect(onOpenChange).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	it('gives the desktop panel a width for each density step', () => {
		const { container } = renderUI(<SidebarLayout sidebar={<div>sidebar</div>}>body</SidebarLayout>)

		expect(container.querySelector(DESKTOP_PANEL)).toHaveClass(dan.size.sidebar.width)
	})

	it('sizes the desktop panel at the step of the nearest scope', () => {
		const { container } = renderUI(
			<div data-density="sm">
				<SidebarLayout sidebar={<div>side</div>}>body</SidebarLayout>
			</div>,
		)

		const panel = container.querySelector(DESKTOP_PANEL)

		expect(panel).not.toBeNull()

		expect(readDensityStep(panel as Element)).toBe('sm')
	})

	it('shows the inline panel from the breakpoint that `layout` names', () => {
		const { container } = renderUI(
			<SidebarLayout
				sidebar={<div>sidebar</div>}
				layout={adaptive({ compact: 'drawer', medium: 'inline' })}
			>
				body
			</SidebarLayout>,
		)

		const panel = container.querySelector(DESKTOP_PANEL)

		expect(panel).toHaveClass('hidden', 'sm:block')

		expect(panel).not.toHaveClass('lg:block')

		expect(screen.getByRole('region', { name: 'Navigation bar' })).toHaveClass('block', 'sm:hidden')
	})

	it('keeps the drawer below the first breakpoint of a map that names no `initial`', () => {
		const { container } = renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>} layout={{ md: 'inline' }}>
				body
			</SidebarLayout>,
		)

		expect(container.querySelector(DESKTOP_PANEL)).toHaveClass('hidden', 'md:block')

		expect(screen.getByRole('region', { name: 'Navigation bar' })).toHaveClass('block', 'md:hidden')
	})

	it('keeps the drawer at each width when `layout` is a drawer', () => {
		const { container } = renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>} layout="drawer">
				body
			</SidebarLayout>,
		)

		expect(container.querySelector(DESKTOP_PANEL)?.className).not.toMatch(/\b(?:sm|md|lg|xl|2xl):/)
	})

	it('swaps the inline panel for the hot zone while the sidebar is offcanvas', () => {
		const { container } = renderUI(<SidebarLayout sidebar={<div>sidebar</div>}>body</SidebarLayout>)

		// The class of the root selects the sidebar, so the first paint is correct.
		expect(container.querySelector(DESKTOP_PANEL)).toHaveClass('sidebar-offcanvas:hidden')

		expect(container.querySelector(HOT_ZONE)).toHaveClass('hidden', 'lg:sidebar-offcanvas:block')
	})
})

describe('SidebarLayout regions', () => {
	it('puts the children in the body, and the footer after the body in the main landmark', () => {
		const { container } = renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>} footer="Legal">
				content
			</SidebarLayout>,
		)

		const main = screen.getByRole('main')

		const body = getSlot(main, 'body')

		const footer = getSlot(main, 'footer')

		expect(body).toHaveTextContent('content')

		expect(footer.tagName).toBe('FOOTER')

		expect(footer).toHaveTextContent('Legal')

		expect(body.nextElementSibling).toBe(footer)

		// The body grows, so the footer sits at the bottom of a short page.
		expect(body).toHaveClass('flex-1')

		expect(bySlot(container, 'footer')).toBe(footer)
	})

	it('renders no footer without a footer', () => {
		const { container } = renderUI(
			<SidebarLayout sidebar={<div>sidebar</div>}>content</SidebarLayout>,
		)

		expect(bySlot(container, 'footer')).toBeNull()
	})
})

describe('SidebarLayout skip link', () => {
	const page = (body: ReactNode = 'content') =>
		renderUI(
			<SidebarLayout sidebar={<a href="/home">Home</a>} navbar="Navbar" header={<h1>Title</h1>}>
				{body}
			</SidebarLayout>,
		)

	const skipLink = () => screen.getByRole('link', { name: 'Skip to content' })

	it('puts the link first in the tab order, and points it at the main landmark', () => {
		const { container } = page()

		const main = screen.getByRole('main')

		const tabbable = container.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')

		expect(tabbable[0]).toBe(skipLink())

		expect(skipLink()).toHaveAttribute('href', `#${main.id}`)

		expect(main.id).not.toBe('')
	})

	it('puts the header with the title of the page and the body in the main landmark', () => {
		const { container } = page()

		const main = screen.getByRole('main')

		expect(main).toContainElement(screen.getByRole('heading', { name: 'Title' }))

		const body = present(bySlot(container, 'body'), 'body')

		expect(main).toContainElement(body)

		expect(body.tagName).toBe('DIV')
	})

	it('makes the main landmark focusable only from the skip link until it loses the focus', () => {
		page()

		const main = screen.getByRole('main')

		// A click on the text of the landmark does not focus it.
		expect(main).not.toHaveAttribute('tabindex')

		act(() => {
			fireEvent.click(skipLink())
		})

		expect(main).toHaveAttribute('tabindex', '-1')

		act(() => {
			main.blur()
		})

		expect(main).not.toHaveAttribute('tabindex')
	})

	it('moves the focus to the main landmark, and leaves the hash', () => {
		page()

		// The window is shared across the files of the project, so the case
		// compares the hash with its own value before the click.
		const hash = window.location.hash

		const click = new MouseEvent('click', { bubbles: true, cancelable: true })

		act(() => {
			skipLink().dispatchEvent(click)
		})

		expect(click.defaultPrevented).toBe(true)

		expect(document.activeElement).toBe(screen.getByRole('main'))

		expect(window.location.hash).toBe(hash)
	})

	it('keeps the id of the main landmark when the content has an id of its own', () => {
		page(<div id="content">content</div>)

		expect(skipLink()).toHaveAttribute('href', `#${screen.getByRole('main').id}`)
	})

	it('renders one link and one main landmark when a page nests a layout', () => {
		renderUI(
			<SidebarLayout sidebar={<div>outer</div>}>
				<SidebarLayout sidebar={<div>inner</div>}>inner content</SidebarLayout>
			</SidebarLayout>,
		)

		expect(screen.getAllByRole('link', { name: 'Skip to content' })).toHaveLength(1)

		expect(screen.getAllByRole('main')).toHaveLength(1)
	})
})

describe('SidebarLayout offcanvas mode', () => {
	/** Renders an inline layout with a floating sidebar. */
	const renderFloating = () =>
		renderUI(
			<SidebarLayout layout="inline" sidebar={<div>floating-sidebar</div>}>
				body
			</SidebarLayout>,
		)

	/** Moves the pointer into the hot zone of `container`, which opens the peek. */
	function openPeek(container: HTMLElement, init?: PointerEventInit) {
		fireEvent.pointerEnter(present(container.querySelector(HOT_ZONE), HOT_ZONE), init)
	}

	it('opens the floating sheet on pointer enter of the hot zone', () => {
		const { container } = renderFloating()

		openPeek(container)

		expect(inSheet('floating-sidebar')).toBeInTheDocument()
	})

	it('keeps the sheet open while the pointer moves across the sheet and the start-edge buffer', () => {
		const { container } = renderFloating()

		openPeek(container)

		const inner = present(inSheet('floating-sidebar'), 'sheet sidebar').parentElement as HTMLElement

		// Hovering the sheet body itself keeps it open.
		fireEvent.pointerEnter(inner)

		const buffer = present(document.body.querySelector(BUFFER), BUFFER)

		expect(buffer).toBeInTheDocument()

		// Crossing into the buffer keeps it open; leaving the sheet entirely closes it.
		fireEvent.pointerEnter(buffer)

		fireEvent.pointerLeave(inner)

		expect(inSheet('floating-sidebar')).toBeNull()

		expect(document.body.querySelector(BUFFER)).not.toBeInTheDocument()
	})

	// A pointer that leaves the buffer closes the peek, and it must not close the
	// modal sheet that the button opens.
	it('renders no buffer beside the modal sheet of the "Open navigation" button', () => {
		writeChoice(SIDEBAR, 'offcanvas')

		renderFloating()

		// jsdom applies no CSS, so the menu button of the drawer layout shows too.
		const region = screen.getByRole('region', { name: 'Navigation' })

		fireEvent.click(within(region).getByRole('button', { name: 'Open navigation' }))

		expect(inSheet('floating-sidebar')).toBeInTheDocument()

		expect(document.body.querySelector(BUFFER)).not.toBeInTheDocument()
	})

	// A finger, or a pen that has no hover, fires `pointerleave` as it lifts. A leave
	// that closed the peek would close it after each tap inside it. A tap outside
	// closes it.
	it.each([
		['touch', 'sheet body'],
		['touch', 'buffer'],
		['pen', 'sheet body'],
		['pen', 'buffer'],
	])(
		'keeps the peek open when a %s leaves the %s, and closes it on a tap outside',
		(pointerType, from) => {
			const { container } = renderFloating()

			openPeek(container, { pointerType })

			const target =
				from === 'buffer'
					? present(document.body.querySelector(BUFFER), BUFFER)
					: (present(inSheet('floating-sidebar'), 'sheet sidebar').parentElement as HTMLElement)

			fireEvent.pointerLeave(target, { pointerType })

			expect(inSheet('floating-sidebar')).toBeInTheDocument()

			fireEvent.pointerDown(container, { pointerType })

			fireEvent.mouseDown(container)

			fireEvent.click(container)

			expect(inSheet('floating-sidebar')).toBeNull()
		},
	)

	it('closes when a pen that hovers moves from the sheet onto the page', () => {
		const { container } = renderFloating()

		openPeek(container, { pointerType: 'pen' })

		const body = present(inSheet('floating-sidebar'), 'sheet sidebar').parentElement as HTMLElement

		fireEvent.pointerLeave(body, { pointerType: 'pen', relatedTarget: container })

		expect(inSheet('floating-sidebar')).toBeNull()
	})

	it('closes when the pointer leaves the start-edge buffer', () => {
		const { container } = renderFloating()

		openPeek(container)

		const buffer = present(document.body.querySelector(BUFFER), BUFFER)

		expect(buffer).toBeInTheDocument()

		fireEvent.pointerLeave(buffer)

		expect(document.body.querySelector(BUFFER)).not.toBeInTheDocument()
	})

	it('blurs the page behind the floating peek once it opens', () => {
		const { container } = renderFloating()

		// No backdrop until the peek opens.
		expect(document.querySelector('[data-slot="overlay-backdrop"]')).toBeNull()

		openPeek(container)

		// The sheet dims and blurs the page itself: no hand-rolled scrim.
		expect(document.querySelector('[data-slot="overlay-backdrop"]')).toBeInTheDocument()

		expect(document.querySelector('[data-page-dim="flat"]')).not.toBeNull()

		// The wrapper stays non-interactive so the blurred page is still usable.
		const overlay = getSlot(document, 'overlay')

		expect(overlay.className).toContain('pointer-events-none')
	})

	it('does not trap focus or lock scroll when the hover-peek opens', () => {
		const { container } = renderUI(
			<SidebarLayout layout="inline" sidebar={<a href="/a">nav-link</a>}>
				<button type="button">page button</button>
			</SidebarLayout>,
		)

		const pageButton = screen.getByRole('button', { name: 'page button' })

		pageButton.focus()

		openPeek(container)

		// Mere hover must not steal focus from the page nor lock its scroll.
		expect(document.activeElement).toBe(pageButton)

		expect(document.body.style.overflow).toBe('')
	})

	it('pads the mobile navbar with a stepped class, which follows the nearest scope', () => {
		const { container } = renderUI(<SidebarLayout sidebar={<div>side</div>}>body</SidebarLayout>)

		expect(container.querySelector('[class~="lg:hidden"]')).toHaveClass('density-p-[2,4,6,8,10]')
	})

	it('resets the floating sheet to closed when the sidebar mode changes', () => {
		writeChoice(SIDEBAR, 'offcanvas')

		const { container } = renderUI(
			<SidebarLayout layout="inline" sidebar={<div>side</div>}>
				body
			</SidebarLayout>,
		)

		openPeek(container)

		// Opening paints the start-edge buffer: the open-state signal.
		expect(document.body.querySelector(BUFFER)).toBeInTheDocument()

		// Locking the sidebar closes the sheet; going back to offcanvas keeps it
		// closed, so the buffer stays absent.
		act(() => writeChoice(SIDEBAR, 'locked'))

		act(() => writeChoice(SIDEBAR, 'offcanvas'))

		expect(document.body.querySelector(BUFFER)).not.toBeInTheDocument()
	})

	// A touch peek stays open until a tap outside it. The sheet is a part of the
	// inline layout, so it closes when the viewport narrows to the drawer layout.
	it('closes a touch peek when the viewport narrows to the drawer layout', () => {
		const narrow = stubViewport(BREAKPOINT_WIDTHS.lg)

		const { container } = renderUI(
			<SidebarLayout sidebar={<div>floating-sidebar</div>}>body</SidebarLayout>,
		)

		openPeek(container, { pointerType: 'touch' })

		expect(inSheet('floating-sidebar')).toBeInTheDocument()

		act(() => narrow(BREAKPOINT_WIDTHS.md))

		expect(inSheet('floating-sidebar')).toBeNull()

		expect(document.body.querySelector(BUFFER)).not.toBeInTheDocument()
	})

	it('looks for the current item once while the drawer stays open', () => {
		const lookup = vi.spyOn(HTMLElement.prototype, 'querySelector')

		const layout = (navbar: string) => (
			<SidebarLayout
				sidebar={
					<>
						<button type="button" role="tab" data-current="">
							Files
						</button>
						<a href="/" data-current="">
							Home
						</a>
					</>
				}
				navbar={navbar}
			>
				body
			</SidebarLayout>
		)

		const { rerender } = renderUI(layout('One'))

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		rerender(layout('Two'))

		rerender(layout('Three'))

		const found = lookup.mock.results.flatMap(({ value }, index) =>
			lookup.mock.calls[index]?.[0].startsWith('[data-current]') ? [value] : [],
		)

		// One lookup, which passes over the current tab.
		expect(found.map((element) => element?.textContent)).toEqual(['Home'])
	})
})

// React hydrates a Suspense boundary that still waits when a context above it
// changes. When the boundary cannot hydrate yet, React drops its server markup.
describe('SidebarLayout hydration', () => {
	/** Content that waits for `code`, as a part that loads its code does. The server has the code. */
	function Content({ code }: { code?: Promise<void> }) {
		if (code) use(code)

		return <p>content</p>
	}

	const page = (code?: Promise<void>) => (
		<SidebarLayout sidebar={<div>side</div>}>
			<Suspense fallback="waits">
				<Content code={code} />
			</Suspense>
		</SidebarLayout>
	)

	it.for([
		{ change: 'the viewport is narrow', width: BREAKPOINT_WIDTHS.md, run: noop },
		{
			change: 'the sidebar is offcanvas',
			width: BREAKPOINT_WIDTHS.lg,
			run: () => writeChoice(SIDEBAR, 'offcanvas'),
		},
		{
			change: 'the drawer opens',
			width: BREAKPOINT_WIDTHS.md,
			run: () => fireEvent.click(screen.getByRole('button', { name: 'Open navigation' })),
		},
	])('keeps the server markup of content that still waits when $change', async ({ width, run }) => {
		stubViewport(width)

		const container = attach(serverMarkup(page()))

		const content = within(container).getByText('content')

		await act(async () => {
			hydrate(container, page(deferred().promise))
		})

		await act(async () => run())

		expect(within(container).getByText('content')).toBe(content)
	})
})

describe('SidebarLayout shortcut', () => {
	const press = (target: Element | Window, init: KeyboardEventInit = {}) =>
		fireEvent.keyDown(target, { key: 'b', code: 'KeyB', ctrlKey: true, ...init })

	it('toggles the sidebar setting one time for each press of Ctrl+B', () => {
		renderUI(<SidebarLayout sidebar={<div>side</div>}>body</SidebarLayout>)

		act(() => {
			press(window)
		})

		expect(readChoice(SIDEBAR)).toBe('offcanvas')

		act(() => {
			press(window)
		})

		expect(readChoice(SIDEBAR)).toBe('locked')
	})

	it('moves the focus from the inline panel to the main landmark when the sidebar goes offcanvas', () => {
		const { container } = renderUI(
			<SidebarLayout layout="inline" sidebar={<a href="/item">item</a>}>
				body
			</SidebarLayout>,
		)

		const item = present(getSlot(container, 'sidebar-panel').querySelector('a'), 'the sidebar item')

		item.focus()

		act(() => {
			press(item)
		})

		expect(readChoice(SIDEBAR)).toBe('offcanvas')

		expect(screen.getByRole('main')).toHaveFocus()
	})

	it.each([
		{ part: 'the inline panel', slot: 'sidebar-panel' },
		{ part: 'the aside', slot: 'sidebar-aside' },
	])(
		'moves the focus from $part to the main landmark when the layout becomes the drawer',
		({ slot }) => {
			const narrow = stubViewport(BREAKPOINT_WIDTHS.xl)

			const { container } = renderUI(
				<SidebarLayout sidebar={<a href="/item">item</a>} aside={<a href="/note">note</a>}>
					body
				</SidebarLayout>,
			)

			present(getSlot(container, slot).querySelector('a'), 'the link of the part').focus()

			act(() => narrow(BREAKPOINT_WIDTHS.md))

			expect(screen.getByRole('main')).toHaveFocus()
		},
	)

	it('leaves a focus outside the inline panel where it is when the sidebar goes offcanvas', () => {
		renderUI(
			<SidebarLayout sidebar={<a href="/item">item</a>}>
				<button type="button">action</button>
			</SidebarLayout>,
		)

		const action = screen.getByRole('button', { name: 'action' })

		action.focus()

		act(() => {
			press(action)
		})

		expect(action).toHaveFocus()
	})

	it('ignores the auto-repeat of a held chord', () => {
		renderUI(<SidebarLayout sidebar={<div>side</div>}>body</SidebarLayout>)

		act(() => {
			press(window)

			press(window, { repeat: true })

			press(window, { repeat: true })
		})

		expect(readChoice(SIDEBAR)).toBe('offcanvas')
	})

	it('toggles one time when a page nests a layout', () => {
		renderUI(
			<SidebarLayout sidebar={<div>outer</div>}>
				<SidebarLayout sidebar={<div>inner</div>}>body</SidebarLayout>
			</SidebarLayout>,
		)

		act(() => {
			press(window)
		})

		expect(readChoice(SIDEBAR)).toBe('offcanvas')
	})

	it('leaves the chord to a form field', () => {
		renderUI(
			<SidebarLayout sidebar={<div>side</div>}>
				<input aria-label="Name" />
			</SidebarLayout>,
		)

		act(() => {
			press(screen.getByRole('textbox', { name: 'Name' }))
		})

		expect(readChoice(SIDEBAR)).toBe('locked')
	})
})
