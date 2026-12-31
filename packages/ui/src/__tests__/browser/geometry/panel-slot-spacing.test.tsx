import type { ReactElement } from 'react'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from '../../../components/breadcrumb'
import { Button } from '../../../components/button'
import {
	Dialog,
	DialogBody,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from '../../../components/dialog'
import {
	Drawer,
	DrawerBody,
	DrawerClose,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from '../../../components/drawer'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import {
	Sheet,
	SheetBody,
	SheetClose,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetPanel,
	SheetTitle,
} from '../../../components/sheet'
import { Form } from '../../../modules/form'
import { DensityProvider } from '../../../providers/density'
import { Flex } from '../../../structure/flex'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { getSlot, renderUI, screen, stubMatchMedia } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { settledRect } from '../helpers/sample'

/**
 * The inset of a panel is the same on the four sides. It is larger than the gap
 * between two slots, and each gap between two slots is the same. The heading of
 * each panel stands the inset from the top edge: a dialog, a drawer, a sheet, and
 * the sheet of a menu on a phone. The body is
 * the part that scrolls, so the header and the footer stay in place while it
 * scrolls. The visible space must stay even then too: an inset that is padding
 * inside the scrolling body moves out of view with the content. The inset and
 * the gap take the step of the nearest density scope. A header with a breadcrumb
 * is the exception: it has the slot gap above it.
 */

/** Text that is taller than each panel, so the body scrolls. */
const LONG = Array.from({ length: 60 }, (_, index) => `Line ${index + 1}`).map((line) => (
	<p key={line}>{line}</p>
))

type Panel = {
	name: string
	slot: string
	/** A header that holds a row of the title and a close button, then a body that scrolls. */
	row?: ReactElement
	/** The panel with each slot, and a body that scrolls. */
	full: ReactElement
	/** The panel with a body that scrolls and no other slot. */
	bare: ReactElement
	/**
	 * The panel with a title, then a form that holds the body and the footer. The
	 * form is `display: contents`, so the body is the first child of its parent
	 * but not the first slot of the panel.
	 */
	formed: ReactElement
	/** The panel with a title, a form that holds the body, and a footer after the form. */
	split: ReactElement
	/** The panel with a form that holds a body that scrolls, and no other slot. */
	bareFormed: ReactElement
}

const PANELS: Panel[] = [
	{
		name: 'Sheet',
		slot: 'sheet',
		row: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel footer={false}>
					<SheetHeader>
						<Flex justify="between" align="center" gap="md">
							<SheetTitle>Settings</SheetTitle>
							<SheetClose />
						</Flex>
					</SheetHeader>
					<SheetBody>{LONG}</SheetBody>
				</SheetPanel>
			</Sheet>
		),
		full: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel>
					<SheetHeader>
						<SheetTitle>Settings</SheetTitle>
						<SheetDescription>Change the settings.</SheetDescription>
					</SheetHeader>
					<SheetBody>{LONG}</SheetBody>
					<SheetFooter>
						<button type="button">Save</button>
					</SheetFooter>
				</SheetPanel>
			</Sheet>
		),
		bare: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Bare" footer={false}>
					<SheetBody>{LONG}</SheetBody>
				</SheetPanel>
			</Sheet>
		),
		formed: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel>
					<SheetTitle>Settings</SheetTitle>
					<Form defaultValues={{}}>
						<SheetBody>{LONG}</SheetBody>
						<SheetFooter>
							<button type="button">Save</button>
						</SheetFooter>
					</Form>
				</SheetPanel>
			</Sheet>
		),
		split: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel>
					<SheetTitle>Settings</SheetTitle>
					<Form defaultValues={{}}>
						<SheetBody>{LONG}</SheetBody>
					</Form>
					<SheetFooter>
						<button type="button">Save</button>
					</SheetFooter>
				</SheetPanel>
			</Sheet>
		),
		bareFormed: (
			<Sheet open onOpenChange={() => {}}>
				<SheetPanel aria-label="Bare" footer={false}>
					<Form defaultValues={{}}>
						<SheetBody>{LONG}</SheetBody>
					</Form>
				</SheetPanel>
			</Sheet>
		),
	},
	{
		name: 'Dialog',
		slot: 'dialog',
		full: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogHeader>
						<DialogTitle>Settings</DialogTitle>
						<DialogDescription>Change the settings.</DialogDescription>
					</DialogHeader>
					<DialogBody>{LONG}</DialogBody>
					<DialogFooter>
						<button type="button">Save</button>
					</DialogFooter>
				</DialogPanel>
			</Dialog>
		),
		bare: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Bare" footer={false}>
					<DialogBody>{LONG}</DialogBody>
				</DialogPanel>
			</Dialog>
		),
		formed: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogTitle>Settings</DialogTitle>
					<Form defaultValues={{}}>
						<DialogBody>{LONG}</DialogBody>
						<DialogFooter>
							<button type="button">Save</button>
						</DialogFooter>
					</Form>
				</DialogPanel>
			</Dialog>
		),
		split: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogTitle>Settings</DialogTitle>
					<Form defaultValues={{}}>
						<DialogBody>{LONG}</DialogBody>
					</Form>
					<DialogFooter>
						<button type="button">Save</button>
					</DialogFooter>
				</DialogPanel>
			</Dialog>
		),
		bareFormed: (
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Bare" footer={false}>
					<Form defaultValues={{}}>
						<DialogBody>{LONG}</DialogBody>
					</Form>
				</DialogPanel>
			</Dialog>
		),
	},
	{
		name: 'Drawer',
		slot: 'drawer',
		row: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel footer={false}>
					<DrawerHeader>
						<Flex justify="between" align="center" gap="md">
							<DrawerTitle>Settings</DrawerTitle>
							<DrawerClose />
						</Flex>
					</DrawerHeader>
					<DrawerBody>{LONG}</DrawerBody>
				</DrawerPanel>
			</Drawer>
		),
		full: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel>
					<DrawerHeader>
						<DrawerTitle>Settings</DrawerTitle>
						<DrawerDescription>Change the settings.</DrawerDescription>
					</DrawerHeader>
					<DrawerBody>{LONG}</DrawerBody>
					<DrawerFooter>
						<button type="button">Save</button>
					</DrawerFooter>
				</DrawerPanel>
			</Drawer>
		),
		bare: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Bare" footer={false}>
					<DrawerBody>{LONG}</DrawerBody>
				</DrawerPanel>
			</Drawer>
		),
		formed: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel>
					<DrawerTitle>Settings</DrawerTitle>
					<Form defaultValues={{}}>
						<DrawerBody>{LONG}</DrawerBody>
						<DrawerFooter>
							<button type="button">Save</button>
						</DrawerFooter>
					</Form>
				</DrawerPanel>
			</Drawer>
		),
		split: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel>
					<DrawerTitle>Settings</DrawerTitle>
					<Form defaultValues={{}}>
						<DrawerBody>{LONG}</DrawerBody>
					</Form>
					<DrawerFooter>
						<button type="button">Save</button>
					</DrawerFooter>
				</DrawerPanel>
			</Drawer>
		),
		bareFormed: (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Bare" footer={false}>
					<Form defaultValues={{}}>
						<DrawerBody>{LONG}</DrawerBody>
					</Form>
				</DrawerPanel>
			</Drawer>
		),
	},
]

const VIEWPORTS = [
	{ name: 'phone', width: 375, height: 812 },
	{ name: 'desktop', width: 1280, height: 800 },
] as const

/** The inset and the slot gap at each density, in pixels. */
const DENSITIES = [
	{ density: 'compact', inset: 18, gap: 12 },
	{ density: 'snug', inset: 24, gap: 16 },
	{ density: 'loose', inset: 30, gap: 20 },
] as const

/** The content box of `el`: the edges that its text starts and stops at. */
function contentBox(el: Element) {
	const box = el.getBoundingClientRect()
	const style = getComputedStyle(el)
	const px = (value: string) => Number.parseFloat(value)

	return {
		top: box.top + px(style.paddingTop),
		right: box.right - px(style.paddingRight),
		bottom: box.bottom - px(style.paddingBottom),
		left: box.left + px(style.paddingLeft),
	}
}

/** The place of a title in the panel: its lines without the space that the leading adds over and under them. */
function titleBox(el: Element) {
	const { top, bottom, left } = contentBox(el)
	const style = getComputedStyle(el)

	return {
		top: top - Number.parseFloat(style.marginTop),
		bottom: bottom + Number.parseFloat(style.marginBottom),
		left,
	}
}

/**
 * The room of a body for the focus rings of its content, in pixels. The content can show in it
 * while the body scrolls, so the space around the body is less by this room then.
 */
const ROOM = 4

/** The top of the visible content of a scrolling `el`: a padding past {@link ROOM} moves out of view with a scroll. */
function visibleTop(el: HTMLElement) {
	const padding = Number.parseFloat(getComputedStyle(el).paddingTop)

	return el.getBoundingClientRect().top + Math.max(ROOM, padding - el.scrollTop)
}

/** The bottom of the visible content of a scrolling `el`. */
function visibleBottom(el: HTMLElement) {
	const padding = Number.parseFloat(getComputedStyle(el).paddingBottom)

	const hidden = el.scrollHeight - el.clientHeight - el.scrollTop

	return el.getBoundingClientRect().bottom - Math.max(ROOM, padding - hidden)
}

/** Scrolls `el` to the middle of its range, so a padding inside it is out of view. */
function scrollMiddle(el: HTMLElement) {
	el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
}

describe.each(VIEWPORTS)('panel slot spacing at the $name width', ({ width, height }) => {
	beforeAll(() => page.viewport(width, height))

	describe.each(DENSITIES)('at the $density density', ({ density, inset, gap }) => {
		describe.each(PANELS)('$name', ({ slot, row, full, bare, formed, split, bareFormed }) => {
			it('keeps the edge insets even and larger than the slot gap, before and after a scroll', async () => {
				renderUI(<DensityProvider density={density}>{full}</DensityProvider>)

				const panel = await settledRect(getSlot(document.body, slot))
				const header = getSlot(panel, `${slot}-header`)
				const body = getSlot(panel, `${slot}-body`)
				const footer = getSlot(panel, `${slot}-footer`)

				// The body is the scroller, so the header and the footer stay in place.
				expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)

				expect(panel.scrollHeight).toBeLessThanOrEqual(panel.clientHeight)

				const measure = () => {
					const panelBox = panel.getBoundingClientRect()
					const title = titleBox(getSlot(panel, `${slot}-title`))
					const footerBox = contentBox(footer)

					return {
						top: title.top - panelBox.top,
						left: title.left - panelBox.left,
						right: panelBox.right - footerBox.right,
						bottom: panelBox.bottom - footerBox.bottom,
						above: visibleTop(body) - contentBox(header).bottom,
						below: footerBox.top - visibleBottom(body),
					}
				}

				const rest = measure()

				expect(rest).toEqual({
					top: inset,
					left: inset,
					right: inset,
					bottom: inset,
					above: gap,
					below: gap,
				})

				scrollMiddle(body)

				expect(measure()).toEqual(rest)
			})

			it.runIf(row !== undefined)(
				'puts the inset above a header that holds a row, and the slot gap under it',
				async () => {
					renderUI(<DensityProvider density={density}>{row}</DensityProvider>)

					const panel = await settledRect(getSlot(document.body, slot))
					const header = contentBox(getSlot(panel, `${slot}-header`))
					const panelBox = panel.getBoundingClientRect()

					expect({
						top: header.top - panelBox.top,
						left: header.left - panelBox.left,
						right: panelBox.right - header.right,
						under: visibleTop(getSlot(panel, `${slot}-body`)) - header.bottom,
					}).toEqual({ top: inset, left: inset, right: inset, under: gap })
				},
			)

			it('keeps space between the lines of a long title, and none over or under them', async () => {
				renderUI(<DensityProvider density={density}>{full}</DensityProvider>)

				const panel = await settledRect(getSlot(document.body, slot))
				const title = getSlot(panel, `${slot}-title`)
				const fontSize = Number.parseFloat(getComputedStyle(title).fontSize)

				const place = () => titleBox(title).bottom - titleBox(title).top

				expect(place()).toBeNear(fontSize, HALF_PIXEL)

				title.innerHTML = 'Settings<br>of the page'

				expect(place()).toBeNear(fontSize * 2.375, HALF_PIXEL)
			})

			it('puts the inset above a title that is the first slot', async () => {
				renderUI(<DensityProvider density={density}>{formed}</DensityProvider>)

				const panel = await settledRect(getSlot(document.body, slot))

				expect(
					titleBox(getSlot(panel, `${slot}-title`)).top - panel.getBoundingClientRect().top,
				).toBe(inset)
			})

			it.each([
				['that holds the footer', () => formed],
				['before the footer', () => split],
			])('puts only the slot gap around a body in a form %s', async (_, element) => {
				renderUI(<DensityProvider density={density}>{element()}</DensityProvider>)

				const panel = await settledRect(getSlot(document.body, slot))
				const body = getSlot(panel, `${slot}-body`)

				expect({
					above: visibleTop(body) - titleBox(getSlot(panel, `${slot}-title`)).bottom,
					below: contentBox(getSlot(panel, `${slot}-footer`)).top - visibleBottom(body),
				}).toEqual({ above: gap, below: gap })
			})

			it.each([
				['with no header or footer', () => bare],
				['in a form, with no header or footer', () => bareFormed],
			])('keeps the edge insets of a body %s while it scrolls', async (_, element) => {
				renderUI(<DensityProvider density={density}>{element()}</DensityProvider>)

				const panel = await settledRect(getSlot(document.body, slot))
				const body = getSlot(panel, `${slot}-body`)

				expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)

				expect(contentBox(body).left - panel.getBoundingClientRect().left).toBe(inset)

				const measure = () => {
					const panelBox = panel.getBoundingClientRect()

					return {
						top: visibleTop(body) - panelBox.top,
						bottom: panelBox.bottom - visibleBottom(body),
					}
				}

				expect(measure()).toEqual({ top: inset, bottom: inset })

				scrollMiddle(body)

				expect(measure()).toEqual({ top: inset, bottom: inset })
			})
		})
	})
})

/** A trail of two crumbs on one line. */
const TRAIL = (
	<Breadcrumb collapse>
		<BreadcrumbList>
			<BreadcrumbItem>
				<BreadcrumbLink href="/montana">Montana</BreadcrumbLink>
			</BreadcrumbItem>
			<BreadcrumbSeparator />
			<BreadcrumbItem>
				<BreadcrumbLink current>Senate</BreadcrumbLink>
			</BreadcrumbItem>
		</BreadcrumbList>
	</Breadcrumb>
)

/**
 * A header with a breadcrumb has the slot gap above it and under it. A line under
 * the header thus shows the trail in the middle of its row.
 */
describe.each(VIEWPORTS)('panel breadcrumb header at the $name width', ({ width, height }) => {
	beforeAll(() => page.viewport(width, height))

	const panels = [
		{
			slot: 'dialog',
			panel: (
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Senate" footer={false}>
						<DialogHeader closable>
							<DialogTitle className="sr-only">Senate</DialogTitle>
							{TRAIL}
						</DialogHeader>
						<DialogBody>{LONG}</DialogBody>
					</DialogPanel>
				</Dialog>
			),
		},
		{
			slot: 'drawer',
			panel: (
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel aria-label="Senate" footer={false}>
						<DrawerHeader closable>
							<DrawerTitle className="sr-only">Senate</DrawerTitle>
							{TRAIL}
						</DrawerHeader>
						<DrawerBody>{LONG}</DrawerBody>
					</DrawerPanel>
				</Drawer>
			),
		},
	]

	describe.each(panels)('$slot', ({ slot, panel }) => {
		it.each(DENSITIES)(
			'puts equal space above and under the trail at the $density density',
			async ({ density, gap }) => {
				renderUI(<DensityProvider density={density}>{panel}</DensityProvider>)

				const box = await settledRect(getSlot(document.body, slot))
				const header = contentBox(getSlot(box, `${slot}-header`))

				expect({
					above: header.top - box.getBoundingClientRect().top,
					under: visibleTop(getSlot(box, `${slot}-body`)) - header.bottom,
				}).toEqual({ above: gap, under: gap })

				const middle = (header.top + header.bottom) / 2

				expect(getCenter(getSlot(box, 'breadcrumb-list')).y).toBeNear(middle, HALF_PIXEL)

				expect(getCenter(getSlot(box, `${slot}-close`)).y).toBeNear(middle, HALF_PIXEL)
			},
		)
	})

	it('keeps the trail clear of the grip of a drawer', async () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Senate" height="half" handle footer={false}>
					<DrawerHeader closable>{TRAIL}</DrawerHeader>
					<DrawerBody>{LONG}</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		const panel = await settledRect(getSlot(document.body, 'drawer'))

		expect(contentBox(getSlot(panel, 'drawer-header')).top).toBe(
			getSlot(panel, 'drawer-handle').getBoundingClientRect().bottom,
		)
	})
})

/**
 * On a phone, a dropdown menu opens as a sheet. Its heading stands the panel
 * inset from the top edge, as the heading of each other panel does.
 */
describe('menu sheet heading', () => {
	beforeAll(() => page.viewport(375, 812))

	// A phone: no hover and a narrow viewport.
	beforeEach(() => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)
	})

	it.each(DENSITIES)(
		'puts the inset above the heading at the $density density',
		async ({ density, inset }) => {
			renderUI(
				<DensityProvider density={density}>
					<Menu placement="bottom-start">
						<MenuTrigger>
							<Button>Menu</Button>
						</MenuTrigger>
						<MenuContent>
							<MenuItem>Solo</MenuItem>
							<MenuItem>Stats</MenuItem>
						</MenuContent>
					</Menu>
				</DensityProvider>,
			)

			await userEvent.click(screen.getByRole('button', { name: 'Menu' }))

			await screen.findByRole('dialog', { name: 'Menu' })

			const panel = await settledRect(getSlot(document.body, 'drawer'))

			expect(
				contentBox(getSlot(panel, 'drawer-header')).top - panel.getBoundingClientRect().top,
			).toBe(inset)
		},
	)
})
