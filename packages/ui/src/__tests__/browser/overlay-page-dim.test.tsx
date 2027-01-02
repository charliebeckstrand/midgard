import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../components/dialog'
import { k } from '../../recipes/kata/overlay'
import { sou } from '../../recipes/kiso/sou'
import { attach, renderUI, screen, waitFor } from '../helpers'

/**
 * An overlay fixed to the viewport dims the page with a `filter` on the
 * elements of the page, not with a scrim over it. As the on-screen keyboard of
 * iOS Chrome moves, the band that it uncovers shows the page alone, with no
 * fixed layer. A filter on the page is in that band too.
 *
 * Each case reads the filter from the stylesheet of ui, so the values of each
 * mode and each surface are the values that the browser paints.
 */

/** Sets a class on the root for the case. */
function rootClass(name: string) {
	document.documentElement.classList.add(name)

	return () => document.documentElement.classList.remove(name)
}

function openDialog() {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel aria-label="Search">Body</DialogPanel>
		</Dialog>,
	)

	return screen.getByRole('dialog', { name: 'Search' })
}

/** The filter of `element` at the end of its fade. */
async function settledFilter(element: Element, filter: string) {
	await waitFor(() => expect(getComputedStyle(element).filter).toBe(filter))
}

describe('scrim of an overlay in a container', () => {
	it.for([
		{ surface: 'flat', dark: false, alpha: 0.5 },
		{ surface: 'glass', dark: false, alpha: 0.75 },
		{ surface: 'flat', dark: true, alpha: 0.5 },
		{ surface: 'glass', dark: true, alpha: 0.75 },
	] as const)(
		'fills at $alpha for $surface with dark $dark',
		({ surface, dark, alpha }, { onTestFinished }) => {
			if (dark) onTestFinished(rootClass('dark'))

			const scrim = attach(document.createElement('div'))

			scrim.className = k({ scoped: true, surface }).backdrop

			expect(getComputedStyle(scrim).backgroundColor).toMatch(new RegExp(`/ ${alpha}\\)$`))

			// The page mixes with the color that the filter mixes it with.
			const pen = document.createElement('canvas').getContext('2d')

			if (!pen) throw new Error('The canvas has no context.')

			pen.fillStyle = getComputedStyle(scrim).backgroundColor

			pen.fillRect(0, 0, 1, 1)

			expect([...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)]).toEqual(
				Array(3).fill(dark ? 0 : 255),
			)
		},
	)
})

describe('page dim under an overlay', () => {
	it('mixes the page with white in light mode, with a blur', async () => {
		const page = attach(document.createElement('main'))

		openDialog()

		await settledFilter(page, 'blur(8px) invert(1) brightness(0.5) invert(1)')
	})

	it('mixes the page with black in dark mode, with a blur', async ({ onTestFinished }) => {
		onTestFinished(rootClass('dark'))

		const page = attach(document.createElement('main'))

		openDialog()

		await settledFilter(page, 'blur(8px) brightness(0.5)')
	})

	// The server paints a panel flat, and the root class of the glass setting
	// gives the scrim of a glass panel before hydration.
	it('dims at the glass strength while the root has the glass class', async ({
		onTestFinished,
	}) => {
		onTestFinished(rootClass('surfaces-glass'))

		const page = attach(document.createElement('main'))

		openDialog()

		await settledFilter(page, 'blur(0px) invert(1) brightness(0.25) invert(1)')
	})

	// The fill of the body is behind each element of the page. With no dim on it, an
	// element that paints the same fill, such as a sticky header, is darker than the page.
	it.for([
		{ surface: 'flat', dark: false, layer: 'rgba(255, 255, 255, 0.5)' },
		{ surface: 'glass', dark: false, layer: 'rgba(255, 255, 255, 0.75)' },
		{ surface: 'flat', dark: true, layer: 'rgba(0, 0, 0, 0.5)' },
		{ surface: 'glass', dark: true, layer: 'rgba(0, 0, 0, 0.75)' },
	] as const)(
		'dims the ground of the page for $surface with dark $dark',
		async ({ surface, dark, layer }, { onTestFinished }) => {
			if (dark) onTestFinished(rootClass('dark'))

			if (surface === 'glass') onTestFinished(rootClass('surfaces-glass'))

			openDialog()

			await waitFor(() =>
				expect(getComputedStyle(document.body).backgroundImage).toBe(
					`linear-gradient(${layer}, ${layer})`,
				),
			)

			// A filter on the body would dim the overlay in it.
			expect(getComputedStyle(document.body).filter).toBe('none')
		},
	)

	it('takes the filter off the page after the close', async () => {
		const page = attach(document.createElement('main'))

		const { rerender } = renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">Body</DialogPanel>
			</Dialog>,
		)

		rerender(
			<Dialog open={false} onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">Body</DialogPanel>
			</Dialog>,
		)

		await waitFor(() => expect(page).not.toHaveAttribute('data-page-dim'))

		expect(getComputedStyle(page).filter).toBe('none')

		expect(getComputedStyle(document.body).backgroundImage).toBe('none')
	})

	// A filter makes an element the containing block of a fixed element in it.
	// On a page that scrolls, a fixed bar in a dimmed wrapper would move with
	// the wrapper.
	it('keeps a fixed bar of a scrolled page in its place', async ({ onTestFinished }) => {
		const page = attach(document.createElement('div'))

		page.style.height = '3000px'

		const bar = page.appendChild(document.createElement('nav'))

		bar.style.cssText = 'position: fixed; top: 0; inset-inline: 0; height: 40px'

		window.scrollTo(0, 500)

		onTestFinished(() => window.scrollTo(0, 0))

		openDialog()

		await waitFor(() => expect(bar.closest('[data-page-dim]')).not.toBeNull())

		expect(bar.getBoundingClientRect().top).toBe(0)
	})
	// A frame with `contain: layout` is the containing block of a fixed element
	// in it already, so a filter moves nothing, and the frame takes the mark.
	it('dims a frame that holds its own fixed element', async () => {
		const page = attach(document.createElement('div'))

		page.style.contain = 'layout'

		page.appendChild(document.createElement('nav')).style.position = 'fixed'

		openDialog()

		await waitFor(() => expect(page).toHaveAttribute('data-page-dim', 'flat'))
	})
	// A filter on an element with no box paints nothing, as on the portal host
	// of an app, so its children take the mark.
	it('dims the children of an element with no box', async () => {
		const host = attach(document.createElement('div'))

		host.style.display = 'contents'

		const page = host.appendChild(document.createElement('main'))

		openDialog()

		await waitFor(() => expect(page).toHaveAttribute('data-page-dim', 'flat'))

		expect(host).not.toHaveAttribute('data-page-dim')
	})

	// A toast stacks above each surface, so it is not under the overlay.
	it('does not dim an element that stacks above the overlay', async () => {
		const toast = attach(document.createElement('section'))

		toast.style.cssText = 'position: fixed; z-index: 104'

		const page = attach(document.createElement('main'))

		openDialog()

		await waitFor(() => expect(page).toHaveAttribute('data-page-dim', 'flat'))

		expect(toast).not.toHaveAttribute('data-page-dim')
	})

	// An overlay that opened before the Dialog is on the same layer, and the
	// portal of the Dialog comes after it in the document, so it is under the Dialog.
	it('dims an element on the layer of the overlay', async () => {
		const earlier = attach(document.createElement('section'))

		earlier.className = `fixed ${sou.overlay}`

		openDialog()

		await waitFor(() => expect(earlier).toHaveAttribute('data-page-dim', 'flat'))
	})

	// The portal of a float holds no overlay. The float is above the layer of the
	// overlay, so only the mark on its portal dims it, as when a menu fades out
	// under the Dialog that it opened.
	it('dims the portal of a float', async () => {
		const portal = attach(document.createElement('div'))

		portal.setAttribute('data-floating-ui-portal', '')

		portal.appendChild(document.createElement('section')).className = `absolute ${sou.float}`

		openDialog()

		await waitFor(() => expect(portal).toHaveAttribute('data-page-dim', 'flat'))
	})
})
