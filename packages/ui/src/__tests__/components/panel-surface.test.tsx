import type { ComponentType, KeyboardEvent, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerPanel } from '../../components/drawer'
import { Sheet, SheetPanel } from '../../components/sheet'
import { GlassSurfacesContext, PopoverGlassContext } from '../../primitives/glass/context'
import { k } from '../../recipes/kata/panel'
import { createFixedStore } from '../../utilities/emitter'
import { attach, fireEvent, getSlot, renderUI, screen } from '../helpers'

type Family = {
	name: string
	Root: ComponentType<{ open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }>
	Panel: ComponentType<{
		'aria-label'?: string
		'aria-labelledby'?: string
		'aria-describedby'?: string
		'aria-roledescription'?: string
		onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
		modal?: boolean
		container?: HTMLElement
		footer?: ReactNode
		children: ReactNode
	}>
}

const FAMILIES: Family[] = [
	{ name: 'dialog', Root: Dialog, Panel: DialogPanel },
	{ name: 'drawer', Root: Drawer, Panel: DrawerPanel },
	{ name: 'sheet', Root: Sheet, Panel: SheetPanel },
]

/**
 * The three panels share one surface (`PanelSurface`), so each one
 * follows the same rules for modality, the glass cascade, and clicks. The root
 * of the overlay is the dialog, and the panel slides in inside it.
 */
describe.each(FAMILIES)('$name panel surface', ({ name, Root, Panel }) => {
	/** Renders the panel. `glass` stands for the Surfaces setting of the reader. */
	function panel({
		glass = false,
		...props
	}: {
		glass?: boolean
		modal?: boolean
		container?: HTMLElement
	} = {}) {
		renderUI(
			<GlassSurfacesContext value={createFixedStore(glass)}>
				<Root open onOpenChange={() => {}}>
					<Panel aria-label="Panel" {...props}>
						Body
					</Panel>
				</Root>
			</GlassSurfacesContext>,
		)

		return screen.getByRole('dialog', { name: 'Panel' })
	}

	it('is a dialog at the root of the overlay, which does not move', () => {
		const dialog = panel()

		expect(dialog).toHaveAttribute('data-slot', 'overlay')

		expect(dialog).toHaveAttribute('tabindex', '-1')

		expect(getSlot(dialog, name)).not.toHaveAttribute('role')
	})

	it('puts the ARIA props of the consumer on the dialog, not on the panel', () => {
		renderUI(
			<Root open onOpenChange={() => {}}>
				<Panel aria-label="Panel" aria-roledescription="panel">
					Body
				</Panel>
			</Root>,
		)

		const dialog = screen.getByRole('dialog', { name: 'Panel' })

		expect(dialog).toHaveAttribute('aria-roledescription', 'panel')

		expect(getSlot(dialog, name)).not.toHaveAttribute('aria-roledescription')
	})

	it('is modal unless the consumer sets false', () => {
		expect(panel()).toHaveAttribute('aria-modal', 'true')
	})

	it('states no aria-modal when it seals only a container', () => {
		const container = attach(document.createElement('div'))

		expect(panel({ container })).not.toHaveAttribute('aria-modal')
	})

	it('takes its own pointer events, also when it is not modal', () => {
		const dialog = panel({ modal: false })

		expect(dialog).not.toHaveAttribute('aria-modal')

		expect(getSlot(dialog, name).className).toContain('pointer-events-auto')
	})

	it('opens the glass cascade to its contents when it is glass', () => {
		const surface = getSlot(panel({ glass: true }), name)

		expect(surface.className).toContain('group/glass')

		expect(surface).toHaveAttribute('data-glass', '')
	})

	// A Menu or a DatePicker on a phone writes the glass of its popover for the
	// drawer that replaces it. A panel that opens inside follows its own rule.
	it('takes the popover glass, and clears it for a panel inside it', () => {
		renderUI(
			<PopoverGlassContext value={true}>
				<Root open onOpenChange={() => {}}>
					<Panel aria-label="Outer">
						<Root open onOpenChange={() => {}}>
							<Panel aria-label="Inner">Body</Panel>
						</Root>
					</Panel>
				</Root>
			</PopoverGlassContext>,
		)

		expect(getSlot(screen.getByRole('dialog', { name: 'Outer' }), name)).toHaveAttribute(
			'data-glass',
			'',
		)

		expect(getSlot(screen.getByRole('dialog', { name: 'Inner' }), name)).not.toHaveAttribute(
			'data-glass',
		)
	})

	it('keeps the glass cascade closed when it is flat', () => {
		const surface = getSlot(panel(), name)

		expect(surface.className).not.toContain('group/glass')

		expect(surface).not.toHaveAttribute('data-glass')
	})

	it.each([
		{ glass: true, surface: 'glass' as const },
		{ glass: false, surface: 'flat' as const },
	])('paints the $surface backdrop of the panel group', ({ glass, surface }) => {
		panel({ glass })

		const backdrop = document.body.querySelector('[data-slot="overlay-backdrop"]')

		expect(backdrop).toHaveAttribute('class', k({ surface }).backdrop)
	})

	it('stops a click at the panel', () => {
		const onAncestorClick = vi.fn()

		renderUI(
			// The panel portals out of the button, but React carries a click up the
			// component tree.
			<button type="button" onClick={onAncestorClick}>
				<Root open onOpenChange={() => {}}>
					<Panel aria-label="Panel" footer={null}>
						Body
					</Panel>
				</Root>
			</button>,
		)

		fireEvent.click(getSlot(screen.getByRole('dialog', { name: 'Panel' }), name))

		expect(onAncestorClick).not.toHaveBeenCalled()
	})

	it('joins a consumer aria-labelledby and aria-describedby with no slot', () => {
		renderUI(
			<>
				<h2 id="outer-name">Outer</h2>
				<p id="outer-note">Note</p>
				<Root open onOpenChange={() => {}}>
					<Panel aria-labelledby="outer-name" aria-describedby="outer-note">
						Body
					</Panel>
				</Root>
			</>,
		)

		const dialog = screen.getByRole('dialog', { name: 'Outer' })

		expect(dialog).toHaveAccessibleDescription('Note')
	})

	it('gives the key handlers of the consumer to the dialog, which has the focus', () => {
		const onKeyDown = vi.fn()

		renderUI(
			<Root open onOpenChange={() => {}}>
				<Panel aria-label="Panel" onKeyDown={onKeyDown}>
					Body
				</Panel>
			</Root>,
		)

		fireEvent.keyDown(screen.getByRole('dialog', { name: 'Panel' }), { key: 'ArrowDown' })

		expect(onKeyDown).toHaveBeenCalledOnce()
	})
})
