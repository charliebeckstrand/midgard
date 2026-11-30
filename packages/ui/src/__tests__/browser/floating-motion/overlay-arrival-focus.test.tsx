import { useRef, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { act, renderUI, screen, waitFor } from '../../helpers'

/**
 * A panel that slides in starts outside the view. On iOS, a focus on an
 * element that is outside the view scrolls the nearest scroll container, also
 * with `preventScroll`. Thus the panel gives the focus to its `initialFocus`
 * when the slide lands, and the target is in the view at the focus. Until
 * then, the dialog root, which does not move, has the focus.
 *
 * Real Motion is necessary: the Motion mock lands the slide on the next frame.
 */
describe('sliding panel initial focus', () => {
	const rects: DOMRect[] = []

	const record = (event: FocusEvent) => {
		if (event.target instanceof HTMLInputElement) rects.push(event.target.getBoundingClientRect())
	}

	afterEach(() => {
		document.removeEventListener('focusin', record)

		rects.length = 0
	})

	it('focuses the initialFocus of a drawer when it lands in the view', async () => {
		document.addEventListener('focusin', record)

		function WithInitialFocus() {
			const ref = useRef<HTMLInputElement>(null)

			return (
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel aria-label="Search" initialFocus={ref}>
						<DrawerTitle>Search</DrawerTitle>
						<DrawerBody>
							<Input ref={ref} aria-label="Query" />
						</DrawerBody>
					</DrawerPanel>
				</Drawer>
			)
		}

		renderUI(<WithInitialFocus />)

		// The root holds the focus while the drawer slides.
		await waitFor(() => expect(screen.getByRole('dialog', { name: 'Search' })).toHaveFocus())

		const field = screen.getByRole('textbox', { name: 'Query' })

		await waitFor(() => expect(field).toHaveFocus())

		expect(rects).toHaveLength(1)

		expect(rects[0]?.bottom).toBeLessThanOrEqual(window.innerHeight)
	})

	// A non-modal panel leaves the focus alone. The arrival does not take a
	// focus that is on the page. Nor does it take a focus on the body: Safari
	// does not focus a button that a click presses, so the focus is on the
	// body after a click there.
	it.each([
		['on the page', true],
		['on the body', false],
	])('keeps a focus %s when a non-modal drawer lands', async (_, onPage) => {
		let landed = false

		let open: (() => void) | undefined

		function NonModal() {
			const ref = useRef<HTMLInputElement>(null)

			const [isOpen, setOpen] = useState(false)

			open = () => setOpen(true)

			return (
				<>
					<button type="button">Page</button>
					<Drawer open={isOpen} onOpenChange={setOpen}>
						<DrawerPanel
							aria-label="Peek"
							modal={false}
							initialFocus={ref}
							onOpenComplete={() => {
								landed = true
							}}
						>
							<DrawerTitle>Peek</DrawerTitle>
							<DrawerBody>
								<Input ref={ref} aria-label="Query" />
							</DrawerBody>
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		renderUI(<NonModal />)

		const page = screen.getByRole('button', { name: 'Page' })

		if (onPage) page.focus()

		const before = document.activeElement

		act(() => open?.())

		await waitFor(() => expect(landed).toBe(true))

		expect(document.activeElement).toBe(before)

		expect(screen.getByRole('textbox', { name: 'Query' })).not.toHaveFocus()
	})
})
