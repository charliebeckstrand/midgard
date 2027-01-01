import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { Lightbox } from '../../../components/lightbox'
import { GlassSurfacesContext } from '../../../primitives/glass/context'
import { createFixedStore } from '../../../utilities/emitter'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { holdRootClass } from '../helpers/root-state'
import { screenshotPixels } from '../helpers/screenshot-pixels'

/**
 * A glass Drawer and a Lightbox keep their blur under another overlay.
 *
 * The overlay above dims the one below with a `filter`. A filter on an ancestor
 * of an element with a blur takes the page from that blur, and the page then
 * shows sharp through the element.
 *
 * Real paint, because the computed blur does not change. The real floating
 * engine gives each overlay its own portal.
 */

/** The red channel of the darkest and the lightest pixel of the empty box in the lowest overlay. */
async function range() {
	const { data } = await screenshotPixels(getSlot(document, 'gap'))

	const reds = data.filter((_, index) => index % 4 === 0)

	return { min: Math.min(...reds), max: Math.max(...reds) }
}

/** Puts thin black and white lines on the page, which a blur makes one gray. */
function attachLines() {
	attach(document.createElement('main')).style.cssText =
		'position: absolute; inset: 0; background: repeating-linear-gradient(#000 0 3px, #fff 3px 6px)'
}

/** Puts the empty box over each overlay, at `inset`. */
function attachGap(inset: string) {
	const gap = attach(document.createElement('div'))

	gap.dataset.slot = 'gap'

	gap.className = 'size-20'

	gap.style.cssText = `position: fixed; z-index: 999; inset: ${inset}`

	return gap
}

const glass = (children: ReactNode) => (
	<GlassSurfacesContext value={createFixedStore(true)}>{children}</GlassSurfacesContext>
)

describe('glass Drawer under a second Drawer (real browser)', () => {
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
		attachLines()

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

describe('Lightbox under other overlays (real browser)', () => {
	const photo = {
		src: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
		alt: 'Dot',
		width: 1,
		height: 1,
	}

	// The dim of a glass overlay has no blur of its own, so only the blur of the
	// Lightbox hides the lines.
	const stack = (count: number) =>
		glass(
			<>
				<Lightbox photos={[photo]} index={0} />
				{['First', 'Second'].map((name, place) => (
					<Drawer key={name} open={place < count} onOpenChange={() => {}}>
						<DrawerPanel aria-label={name} footer={false}>
							{name}
						</DrawerPanel>
					</Drawer>
				))}
			</>,
		)

	it('keeps the page blurred under each overlay that opens above it', async () => {
		attachLines()

		attachGap('100px auto auto 100px')

		const { rerender } = renderUI(stack(0))

		const spread = () => range().then(({ min, max }) => max - min)

		await expect.poll(spread).toBeLessThan(3)

		for (const [place, name] of ['First', 'Second'].entries()) {
			rerender(stack(place + 1))

			await screen.findByRole('dialog', { name })

			await waitFor(() =>
				expect(getSlot(document, 'lightbox')).toHaveAttribute('data-page-dim', 'glass'),
			)

			expect(await spread()).toBeLessThan(3)
		}
	})

	// The blur of a flat dim makes the last pixels of each layer clear. The page is
	// one color, so the edge of the screen has the color of the part next to it.
	it('hides the page at the edge of the screen under an overlay', async () => {
		holdRootClass('dark')

		attach(document.createElement('main')).style.cssText =
			'position: absolute; inset: 0; background: #fff'

		attachGap('100px auto auto 0')

		const view = (open: boolean) => (
			<>
				<Lightbox photos={[photo]} index={0} />
				<Drawer open={open} onOpenChange={() => {}}>
					<DrawerPanel aria-label="First" footer={false}>
						First
					</DrawerPanel>
				</Drawer>
			</>
		)

		const { rerender } = renderUI(view(false))

		rerender(view(true))

		await screen.findByRole('dialog', { name: 'First' })

		await expect
			.poll(() => getComputedStyle(getSlot(document, 'lightbox')).filter)
			.toBe('blur(8px) brightness(0.5)')

		const { min, max } = await range()

		expect(max - min).toBeLessThan(8)
	})
})
