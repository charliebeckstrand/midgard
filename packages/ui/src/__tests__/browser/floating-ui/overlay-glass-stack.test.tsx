import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { GlassSurfacesContext } from '../../../primitives/glass/context'
import { createFixedStore } from '../../../utilities/emitter'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { screenshotPixels } from '../helpers/screenshot-pixels'

/**
 * A glass Drawer under a second Drawer keeps its blur.
 *
 * The second Drawer dims the first one with a `filter`. A filter on an ancestor
 * of the glass panel takes the page from the blur of the panel, and the page
 * then shows sharp through the panel.
 *
 * Real paint, because the computed blur of the panel does not change. The real
 * floating engine gives each Drawer its own portal.
 */
describe('glass Drawer under a second Drawer (real browser)', () => {
	/** The red channel of the darkest and the lightest pixel of the empty box in the first Drawer. */
	async function range() {
		const { data } = await screenshotPixels(getSlot(document, 'gap'))

		const reds = data.filter((_, index) => index % 4 === 0)

		return { min: Math.min(...reds), max: Math.max(...reds) }
	}

	const first = (children?: ReactNode) => (
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel aria-label="First" height="full" footer={false}>
				<div data-slot="gap" className="size-20 shrink-0" />
				{children}
			</DrawerPanel>
		</Drawer>
	)

	const second = (open: boolean) => (
		<Drawer open={open} onOpenChange={() => {}}>
			<DrawerPanel aria-label="Second" footer={false}>
				Second
			</DrawerPanel>
		</Drawer>
	)

	const glass = (children: ReactNode) => (
		<GlassSurfacesContext value={createFixedStore(true)}>{children}</GlassSurfacesContext>
	)

	// The page is out of the flow, so the portal of a Drawer is at the top of the
	// page. A filter on the portal then moves no fixed element in it.
	it.each([
		['in the first Drawer', (open: boolean) => glass(first(second(open)))],
		[
			'next to the first Drawer',
			(open: boolean) =>
				glass(
					<>
						{first()}
						{second(open)}
					</>,
				),
		],
	])('keeps the page blurred under a second Drawer %s', async (_, stack) => {
		const page = attach(document.createElement('main'))

		page.style.cssText =
			'position: absolute; inset: 0; background: repeating-linear-gradient(#000 0 3px, #fff 3px 6px)'

		const { rerender } = renderUI(stack(false))

		await screen.findByRole('dialog', { name: 'First' })

		const alone = await range()

		expect(alone.max - alone.min).toBeLessThan(8)

		rerender(stack(true))

		await screen.findByRole('dialog', { name: 'Second' })

		await waitFor(() =>
			expect(getSlot(document, 'gap').closest('[data-page-dim]')).toHaveAttribute(
				'data-page-dim',
				'glass',
			),
		)

		const under = await range()

		expect(under.max - under.min).toBeLessThan(8)

		// Light mode dims toward white.
		expect(under.min).toBeGreaterThan(alone.max)
	})
})
