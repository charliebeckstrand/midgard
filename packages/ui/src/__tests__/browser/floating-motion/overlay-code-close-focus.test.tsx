import type { ReactNode } from 'react'
import { useState } from 'react'
import { describe, expect, it, onTestFinished } from 'vitest'
import { Button } from '../../../components/button'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../../components/menu'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * A surface that code closes, such as at the end of a request, gives the focus
 * back in the task that takes the focus out of the panel. No frame thus shows
 * the focus on `<body>` (WCAG 2.4.3).
 *
 * A close from code commits in the default lane, and React can run the
 * passive effects of that commit in a later task. The focus return is a
 * passive effect (`useFocusReturn`, `useFloatingFocusReturn`). Floating UI
 * also sets state in a layout effect of the close commit. An example is the
 * focus manager, which clears its state in its portal. That is a sync update,
 * and React runs the passive effects before it, in the same task. A version of
 * Floating UI or React that changes this makes the case fail.
 *
 * The close runs in a timer, not in `act`, so React schedules the commit as
 * it does for the end of a request. Each case reads the focus in a microtask
 * that the focus leave queues, at the end of that task.
 *
 * The real engine and real Motion are necessary. The focus manager and the
 * exit seal of the panel move the focus at the close.
 */

type Surface = 'Dialog' | 'Drawer' | 'Popover' | 'Menu'

/** The `close` of the harness that rendered last. */
let close = () => {}

function Harness({ surface }: { surface: Surface }) {
	const [open, setOpen] = useState(false)

	close = () => setOpen(false)

	const trigger = <Button onClick={() => setOpen(true)}>Open</Button>

	const panel: Record<Surface, ReactNode> = {
		Dialog: (
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogPanel aria-label="Panel">
					<Button>Inside</Button>
				</DialogPanel>
			</Dialog>
		),
		Drawer: (
			<Drawer open={open} onOpenChange={setOpen}>
				<DrawerPanel>
					<DrawerTitle>Panel</DrawerTitle>

					<DrawerBody>
						<Button>Inside</Button>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
		),
		Popover: (
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger>
					<Button>Open</Button>
				</PopoverTrigger>

				<PopoverContent aria-label="Panel">
					<Button>Inside</Button>
				</PopoverContent>
			</Popover>
		),
		Menu: (
			<Menu placement="bottom-start" open={open} onOpenChange={setOpen}>
				<MenuTrigger>
					<Button>Open</Button>
				</MenuTrigger>

				<MenuContent aria-label="Panel">
					<MenuItem>Inside</MenuItem>
				</MenuContent>
			</Menu>
		),
	}

	return surface === 'Dialog' || surface === 'Drawer' ? (
		<>
			{trigger}

			{panel[surface]}
		</>
	) : (
		panel[surface]
	)
}

describe('focus return at a close from code (real engine, real Motion)', () => {
	it.for<Surface>(['Dialog', 'Drawer', 'Popover', 'Menu'])(
		'%s gives the focus back in the task of the close',
		async (surface) => {
			renderUI(<Harness surface={surface} />)

			const trigger = screen.getByRole('button', { name: 'Open' })

			trigger.focus()

			trigger.click()

			const inside = await screen.findByRole(surface === 'Menu' ? 'menuitem' : 'button', {
				name: 'Inside',
			})

			// The arrival focus of a panel that slides in waits for the slide.
			await waitFor(() => {
				inside.focus()

				expect(document.activeElement).toBe(inside)
			})

			// The focus at the end of the task of each focus leave.
			const atTaskEnd: (Element | null)[] = []

			const onFocusOut = () => {
				queueMicrotask(() => atTaskEnd.push(document.activeElement))
			}

			document.addEventListener('focusout', onFocusOut, true)

			onTestFinished(() => document.removeEventListener('focusout', onFocusOut, true))

			setTimeout(close, 0)

			await waitFor(() => expect(document.activeElement).toBe(trigger))

			expect(atTaskEnd).not.toHaveLength(0)

			expect(atTaskEnd).not.toContain(document.body)
		},
	)
})
