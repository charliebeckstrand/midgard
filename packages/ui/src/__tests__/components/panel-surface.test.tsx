import type { ComponentType, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerPanel } from '../../components/drawer'
import { Sheet, SheetPanel } from '../../components/sheet'
import { GlassSurfacesContext, StandInGlassContext } from '../../primitives/glass/context'
import { k } from '../../recipes/kata/panel'
import { attach, fireEvent, renderUI, screen } from '../helpers'

type Family = {
	name: string
	Root: ComponentType<{ open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }>
	Panel: ComponentType<{
		'aria-label'?: string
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
 * follows the same rules for modality, the glass cascade, and clicks.
 */
describe.each(FAMILIES)('$name panel surface', ({ Root, Panel }) => {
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
			<GlassSurfacesContext value={glass}>
				<Root open onOpenChange={() => {}}>
					<Panel aria-label="Panel" {...props}>
						Body
					</Panel>
				</Root>
			</GlassSurfacesContext>,
		)

		return screen.getByRole('dialog', { name: 'Panel' })
	}

	it('is modal unless the consumer sets false', () => {
		expect(panel()).toHaveAttribute('aria-modal', 'true')
	})

	it('states no aria-modal when it seals only a container', () => {
		const container = attach(document.createElement('div'))

		expect(panel({ container })).not.toHaveAttribute('aria-modal')
	})

	it('takes its own pointer events, also when it is not modal', () => {
		const surface = panel({ modal: false })

		expect(surface).not.toHaveAttribute('aria-modal')

		expect(surface.className).toContain('pointer-events-auto')
	})

	it('opens the glass cascade to its contents when it is glass', () => {
		const surface = panel({ glass: true })

		expect(surface.className).toContain('group/glass')

		expect(surface).toHaveAttribute('data-glass', '')
	})

	// A Menu or a DatePicker on a phone writes the glass of its popover for the
	// drawer that stands in for it. A panel that opens inside follows its own rule.
	it('takes the stand-in glass, and clears it for a panel inside it', () => {
		renderUI(
			<StandInGlassContext value={true}>
				<Root open onOpenChange={() => {}}>
					<Panel aria-label="Outer">
						<Root open onOpenChange={() => {}}>
							<Panel aria-label="Inner">Body</Panel>
						</Root>
					</Panel>
				</Root>
			</StandInGlassContext>,
		)

		expect(screen.getByRole('dialog', { name: 'Outer' })).toHaveAttribute('data-glass', '')

		expect(screen.getByRole('dialog', { name: 'Inner' })).not.toHaveAttribute('data-glass')
	})

	it('keeps the glass cascade closed when it is flat', () => {
		const surface = panel()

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

		fireEvent.click(screen.getByRole('dialog', { name: 'Panel' }))

		expect(onAncestorClick).not.toHaveBeenCalled()
	})
})
