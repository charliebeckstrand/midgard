import { configure, getConfig } from '@testing-library/react'
import type { ComponentProps, ReactNode } from 'react'
import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, vi } from 'vitest'
import { Toast, ToastProvider, useToast } from '../../components/toast'
import { useToastViewport } from '../../components/toast/context'
import { Density } from '../../primitives/density/context'
import { Direction } from '../../primitives/direction/direction'
import {
	act,
	fireEvent,
	liveRegion,
	nonEmpty,
	present,
	renderUI,
	screen,
	stubMatchMedia,
	within,
} from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'

describe('Toast', () => {
	it('renders a toast viewport that does not force a single politeness', () => {
		renderUI(
			<ToastProvider>
				<Toast />
			</ToastProvider>,
		)

		const viewport = document.querySelector('[data-slot="toast-viewport"]')

		expect(viewport).toBeInTheDocument()

		// Politeness lives on each toast (status / alert), not the container, so a
		// wrapping live region can't double-announce or flatten severity.
		expect(viewport).not.toHaveAttribute('aria-live')
	})

	it('stacks the toasts as a list, with the live role inside each item', () => {
		function Fire() {
			const { toast } = useToast()

			const fired = useRef(false)

			// A strict-mode effect runs twice; the ref keeps the count at two.
			useEffect(() => {
				if (fired.current) return

				fired.current = true

				toast({ title: 'Saved', severity: 'success' })

				toast({ title: 'Failed', severity: 'error' })
			}, [toast])

			return null
		}

		renderUI(
			<ToastProvider>
				<Fire />
				<Toast />
			</ToastProvider>,
		)

		const list = screen.getByRole('list')

		const items = within(list).getAllByRole('listitem')

		expect(items).toHaveLength(2)

		for (const item of items) {
			expect(item.tagName).toBe('LI')

			expect(item.querySelector('[role="status"], [role="alert"]')).toBeInTheDocument()
		}
	})
	it('writes the density and the direction of its scope on the portal host', () => {
		function Fire() {
			const { toast } = useToast()

			const fired = useRef(false)

			useEffect(() => {
				if (fired.current) return

				fired.current = true

				toast({ title: 'Scoped' })
			}, [toast])

			return null
		}

		renderUI(
			<Density step="sm">
				<Direction dir="rtl">
					<ToastProvider>
						<Fire />
						<Toast />
					</ToastProvider>
				</Direction>
			</Density>,
		)

		const host = present(
			screen.getByText('Scoped').closest('[data-slot="portal"]'),
			'the portal host',
		)

		expect(host).toHaveAttribute('data-density', 'sm')

		expect(host).toHaveAttribute('dir', 'rtl')

		expect(host.querySelector('[data-slot="toast-viewport"]')).not.toHaveAttribute('dir')
	})
})

describe('Toast: useToast behavior', () => {
	const { defaultIgnore } = getConfig()

	onFakeClock()

	beforeEach(() => {
		// The clock runs the first write of the announcer, so its region holds a copy of the
		// toast text. A text query here finds the toast, and the announcement case reads the
		// region.
		configure({ defaultIgnore: `${defaultIgnore}, [data-slot="live-region"]` })
	})

	afterEach(() => {
		configure({ defaultIgnore })
	})

	type TriggerProps = {
		onReady?: (context: ReturnType<typeof useToast>) => void
		children?: ReactNode
	}

	function Trigger({ onReady, children }: TriggerProps) {
		const context = useToast()

		const calledRef = useRef(false)

		useEffect(() => {
			if (calledRef.current) return

			calledRef.current = true

			onReady?.(context)
		}, [context, onReady])

		return <>{children}</>
	}

	/**
	 * Renders a `ToastProvider` with `providerProps`, a {@link Trigger}, and
	 * `children`. The default child is the viewport.
	 *
	 * @returns The context that the trigger reads.
	 */
	function renderToasts(
		providerProps: Omit<ComponentProps<typeof ToastProvider>, 'children'> = {},
		children: ReactNode = <Toast />,
	) {
		const seen: ReturnType<typeof useToast>[] = []

		renderUI(
			<ToastProvider {...providerProps}>
				<Trigger onReady={(context) => seen.push(context)} />
				{children}
			</ToastProvider>,
		)

		const [api] = nonEmpty(seen, 'toast context')

		return api
	}

	/**
	 * A viewport whose exits end only when the test ends them. It shows each toast
	 * from its first render, commits each `dismissed` mark, and holds each toast
	 * until `exits` ends it. The mock `AnimatePresence` ends each exit at once.
	 */
	function HeldViewport({ exits }: { exits: Map<string, () => void> }) {
		const { toasts, show, marked, reset } = useToastViewport()

		useLayoutEffect(() => {
			for (const toast of toasts) {
				if (!exits.has(toast.id)) exits.set(toast.id, show(toast.id))

				if (toast.dismissed) marked(toast.id)
			}
		})

		return toasts.map((toast) => (
			<button key={toast.item} type="button" onClick={() => reset(toast.id)}>
				{toast.title}
			</button>
		))
	}

	/** Ends the held exit of the toast `id` of a {@link HeldViewport}. */
	function endExit(exits: Map<string, () => void>, id: string) {
		act(() => {
			exits.get(id)?.()

			exits.delete(id)
		})
	}

	it('gives each toast its own id on an origin with no crypto.randomUUID', () => {
		// A plain-HTTP origin, such as a LAN address, is not a secure context, and
		// `crypto.randomUUID` is not there. `crypto.getRandomValues` is.
		vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })

		const api = renderToasts()

		const ids: (string | undefined)[] = []

		act(() => {
			ids.push(api.toast({ title: 'First' }))

			ids.push(api.toast({ title: 'Second' }))
		})

		expect(ids).not.toContain(undefined)

		expect(new Set(ids).size).toBe(2)

		expect(screen.getByText('First')).toBeInTheDocument()

		expect(screen.getByText('Second')).toBeInTheDocument()
	})

	it('routes severity to a polite or assertive live role', () => {
		const api = renderToasts()

		act(() => {
			api.toast({ title: 'Saved' })

			api.toast({ title: 'Failed', severity: 'error' })
		})

		// Default toasts queue politely; errors interrupt. (The shared announcer
		// also carries role="status", so scope to toasts.)
		const statuses = screen.getAllByRole('status')

		expect(statuses.some((el) => el.textContent?.includes('Saved'))).toBe(true)

		expect(screen.getByRole('alert')).toHaveTextContent('Failed')
	})

	it('mirrors polite toasts through the announcer (role=status alone is unreliable)', async () => {
		const api = renderToasts()

		act(() => {
			api.toast({ title: 'Saved', description: 'All changes stored' })
		})

		// The announcer writes asynchronously (after the next paint once it creates its region),
		// so insertion and text land in separate frames. `vi.waitFor`, not
		// `expectAnnouncement`: this suite runs fake timers, which deadlock RTL's
		// waitFor polling.
		// The title and the description are two blocks, so the spoken text keeps a space
		// between them, as the accessible name of the toast does.
		await vi.waitFor(() => {
			expect(liveRegion()).toHaveTextContent('Saved All changes stored')
		})
	})

	it('dismisses a toast when dismiss() is called', () => {
		const api = renderToasts()

		let id = ''

		act(() => {
			id = api.toast({ title: 'Dismissable' })
		})

		expect(screen.getByText('Dismissable')).toBeInTheDocument()

		// First dismiss marks the toast as dismissed; a follow-up dismiss runs the
		// "already dismissed" filter-removal branch.
		act(() => {
			api.dismiss(id)
		})

		expect(screen.queryByText('Dismissable')).not.toBeInTheDocument()
	})

	// The toast goes when the viewport commits its mark, not on a frame. A
	// background tab runs no frames, and the toast stayed there until the reader
	// came back.
	it('removes a dismissed toast with no animation frame', () => {
		vi.stubGlobal('requestAnimationFrame', () => 0)

		const api = renderToasts()

		let id = ''

		act(() => {
			id = api.toast({ title: 'Dismissable' })
		})

		act(() => {
			api.dismiss(id)
		})

		expect(screen.queryByText('Dismissable')).not.toBeInTheDocument()
	})

	it('caps active toasts at max by dismissing the oldest', async ({ clock }) => {
		const api = renderToasts({ max: 2 })

		act(() => {
			api.toast({ title: 'A' })

			api.toast({ title: 'B' })

			api.toast({ title: 'C' })
		})

		// The clock runs the exit of the dismissed toast.
		await clock.advance(100)

		expect(screen.queryByText('A')).not.toBeInTheDocument()

		expect(screen.getByText('B')).toBeInTheDocument()

		expect(screen.getByText('C')).toBeInTheDocument()
	})

	it('drains toasts after the duration elapses', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Temporary' })
		})

		expect(screen.getByText('Temporary')).toBeInTheDocument()

		await clock.advance(1500)

		expect(screen.queryByText('Temporary')).not.toBeInTheDocument()
	})

	it('replaces a live toast in place when a call repeats its id', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		const first = vi.fn()

		const second = vi.fn()

		act(() => {
			api.toast({ id: 'copy', title: 'Copying', onDismiss: first })
		})

		await clock.advance(800)

		act(() => {
			api.toast({ id: 'copy', title: 'Link copied', onDismiss: second })
		})

		expect(screen.queryByText('Copying')).not.toBeInTheDocument()

		expect(screen.getAllByText('Link copied')).toHaveLength(1)

		// The countdown starts again at the second call.
		await clock.advance(800)

		expect(screen.getByText('Link copied')).toBeInTheDocument()

		await clock.advance(1000)

		expect(screen.queryByText('Link copied')).not.toBeInTheDocument()

		expect(first).not.toHaveBeenCalled()

		expect(second).toHaveBeenCalledWith('timeout')
	})

	it('speaks a replaced toast again, at the politeness of its new severity', async () => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'save', title: 'Saving' })
		})

		act(() => {
			api.toast({ id: 'save', title: 'Save failed', severity: 'error' })
		})

		await vi.waitFor(() => {
			expect(liveRegion('assertive')?.textContent).toContain('Save failed')
		})
	})

	it('leaves a replaced toast with new text at the same politeness to its own region', async ({
		clock,
	}) => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'save', title: 'Saving' })
		})

		await vi.waitFor(() => {
			expect(liveRegion()?.textContent).toContain('Saving')
		})

		act(() => {
			api.toast({ id: 'save', title: 'Saved', severity: 'success' })
		})

		await clock.advance(500)

		// The status region of the toast speaks the new text, so the announcer keeps the old one.
		expect(liveRegion()?.textContent).not.toContain('Saved')
	})

	it('speaks a replaced toast again when its text repeats', async ({ clock }) => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'copy', title: 'Link copied', description: 'Paste it anywhere' })
		})

		await clock.advance(500)

		const first = liveRegion()?.textContent

		act(() => {
			api.toast({ id: 'copy', title: 'Link copied', description: 'Paste it anywhere' })
		})

		await vi.waitFor(() => {
			expect(liveRegion()?.textContent).not.toBe(first)
		})

		expect(liveRegion()).toHaveTextContent('Link copied Paste it anywhere')
	})

	it('speaks a toast that takes the id of one dismissed in the same task', async ({ clock }) => {
		const api = renderToasts()

		act(() => {
			api.toast({ id: 'copy', title: 'Link copied' })
		})

		await clock.advance(500)

		const first = liveRegion()?.textContent

		act(() => {
			api.dismiss('copy')

			api.toast({ id: 'copy', title: 'Link copied' })
		})

		await vi.waitFor(() => {
			expect(liveRegion()?.textContent).not.toBe(first)
		})

		expect(liveRegion()).toHaveTextContent('Link copied')

		expect(screen.getAllByRole('listitem')).toHaveLength(1)
	})

	it('counts the other toasts down after an onDismiss that throws', async ({ clock }) => {
		const failure = new Error('From the consumer')

		const thrown: unknown[] = []

		vi.stubGlobal('queueMicrotask', (task: () => void) => {
			Promise.resolve()
				.then(task)
				.catch((error: unknown) => thrown.push(error))
		})

		const api = renderToasts()

		act(() => {
			api.toast({
				title: 'Short',
				duration: 1000,
				onDismiss: () => {
					throw failure
				},
			})

			api.toast({ title: 'Long', duration: 3000 })
		})

		await clock.advance(1000)

		expect(thrown).toEqual([failure])

		expect(screen.getByText('Long')).toBeInTheDocument()

		await clock.advance(2000)

		expect(screen.queryByText('Long')).not.toBeInTheDocument()
	})

	it('shows a new toast, and counts it down, after an onDismiss of an evicted toast that throws', async ({
		clock,
	}) => {
		const failure = new Error('From the consumer')

		const thrown: unknown[] = []

		vi.stubGlobal('queueMicrotask', (task: () => void) => {
			Promise.resolve()
				.then(task)
				.catch((error: unknown) => thrown.push(error))
		})

		const api = renderToasts({ max: 1 })

		act(() => {
			api.toast({
				title: 'Old',
				onDismiss: () => {
					throw failure
				},
			})
		})

		act(() => {
			api.toast({ title: 'New', duration: 1000 })
		})

		expect(screen.queryByText('Old')).not.toBeInTheDocument()

		expect(screen.getByText('New')).toBeInTheDocument()

		await clock.advance(1000)

		expect(thrown).toEqual([failure])

		expect(screen.queryByText('New')).not.toBeInTheDocument()
	})

	it('keeps a live toast that a call replaces after the cap went down', () => {
		const seen: ReturnType<typeof useToast>[] = []

		// The call of a provider is new after each change of `max`.
		function Api() {
			const context = useToast()

			useEffect(() => {
				seen.push(context)
			}, [context])

			return null
		}

		const view = (max: number) => (
			<ToastProvider max={max}>
				<Api />
				<Toast />
			</ToastProvider>
		)

		const { rerender } = renderUI(view(2))

		act(() => {
			seen.at(-1)?.toast({ id: 'a', title: 'Alpha' })

			seen.at(-1)?.toast({ id: 'b', title: 'Beta' })
		})

		rerender(view(1))

		act(() => {
			seen.at(-1)?.toast({ id: 'a', title: 'Alpha again' })
		})

		expect(screen.getByText('Alpha again')).toBeInTheDocument()
	})

	it('counts a toast that takes the id of an evicted toast as the newest one', () => {
		const onDismiss = vi.fn()

		const api = renderToasts({ max: 1 })

		act(() => {
			api.toast({ id: 'a', title: 'First' })
		})

		act(() => {
			api.toast({ id: 'b', title: 'Second' })

			api.toast({ id: 'a', title: 'Third', onDismiss })
		})

		expect(screen.getByText('Third')).toBeInTheDocument()

		expect(screen.queryByText('Second')).not.toBeInTheDocument()

		expect(onDismiss).not.toHaveBeenCalled()
	})

	it('keeps or counts down a replaced toast by the duration of the new call', async ({ clock }) => {
		const api = renderToasts({ duration: 500 })

		act(() => {
			api.toast({ id: 'sync', title: 'Saving' })
		})

		act(() => {
			api.toast({ id: 'sync', title: 'Still saving', duration: Infinity })
		})

		await clock.advance(1500)

		expect(screen.getByText('Still saving')).toBeInTheDocument()

		act(() => {
			api.toast({ id: 'sync', title: 'Saved' })
		})

		await clock.advance(1500)

		expect(screen.queryByText('Saved')).not.toBeInTheDocument()
	})

	it('shows a toast again under the id of a toast that has left', async ({ clock }) => {
		const api = renderToasts({ duration: 500 })

		act(() => {
			api.toast({ id: 'again', title: 'First' })
		})

		act(() => {
			api.dismiss('again')
		})

		act(() => {
			api.toast({ id: 'again', title: 'Second' })
		})

		await clock.advance(100)

		expect(screen.queryByText('First')).not.toBeInTheDocument()

		expect(screen.getAllByText('Second')).toHaveLength(1)
	})

	it('keeps a toast with an Infinity duration', async ({ clock }) => {
		const api = renderToasts({ duration: 500 })

		act(() => {
			api.toast({ title: 'Sticky', duration: Infinity })
		})

		await clock.advance(1500)

		expect(screen.getByText('Sticky')).toBeInTheDocument()
	})

	it('keeps a toast with actions past the duration when it sets no time', async ({ clock }) => {
		const api = renderToasts({ duration: 500 })

		act(() => {
			api.toast({ title: 'Deleted', actions: <button type="button">Undo</button> })
		})

		await clock.advance(1500)

		expect(screen.getByText('Deleted')).toBeInTheDocument()
	})

	it.for([
		['false', false],
		['an empty string', ''],
		['an empty array', []],
	] as const)(
		'counts down a toast whose actions are %s, as it shows no actions',
		async ([, actions], { clock }) => {
			const api = renderToasts({ duration: 500 })

			act(() => {
				api.toast({ title: 'No actions', actions })
			})

			await clock.advance(1500)

			expect(screen.queryByText('No actions')).not.toBeInTheDocument()
		},
	)

	it('counts down a toast with actions that sets a duration', async ({ clock }) => {
		const api = renderToasts({ duration: 500 })

		act(() => {
			api.toast({ title: 'Timed', duration: 200, actions: <button type="button">Undo</button> })
		})

		await clock.advance(1500)

		expect(screen.queryByText('Timed')).not.toBeInTheDocument()
	})

	it('uses a per-toast duration override', async ({ clock }) => {
		const api = renderToasts({ duration: 100000 })

		act(() => {
			api.toast({ title: 'Fast', duration: 200 })
		})

		await clock.advance(300)

		expect(screen.queryByText('Fast')).not.toBeInTheDocument()
	})

	it('resets the dismiss timer when the toast is clicked', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Clickable' })
		})

		const title = screen.getByText('Clickable')

		await clock.advance(800)

		fireEvent.click(title)

		await clock.advance(800)

		expect(screen.getByText('Clickable')).toBeInTheDocument()

		await clock.advance(500)

		expect(screen.queryByText('Clickable')).not.toBeInTheDocument()
	})

	it('pauses the timer on hover and resumes on leave', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Hoverable' })
		})

		const title = screen.getByText('Hoverable')

		await clock.advance(500)

		fireEvent.pointerEnter(title, { pointerType: 'mouse' })

		await clock.advance(1000)

		expect(screen.getByText('Hoverable')).toBeInTheDocument()

		fireEvent.pointerLeave(title, { pointerType: 'mouse' })

		await clock.advance(1000)

		expect(screen.queryByText('Hoverable')).not.toBeInTheDocument()
	})

	it('keeps the countdown running after a tap on the toast', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Tapped' })
		})

		const title = screen.getByText('Tapped')

		// A phone tap sends a touch pointerenter, then compatibility mouse events.
		// No leave comes until a later tap lands elsewhere, so a tap must not hold
		// the timer.
		fireEvent.pointerEnter(title, { pointerType: 'touch' })

		fireEvent.mouseEnter(title)

		fireEvent.click(title)

		await clock.advance(2000)

		expect(screen.queryByText('Tapped')).not.toBeInTheDocument()
	})

	it('pauses the timer while focus is inside and resumes on focus leave', async ({ clock }) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Focusable' })
		})

		const title = screen.getByText('Focusable')

		await clock.advance(500)

		// Keyboard parity with hover: focus inside the toast holds the timer.
		fireEvent.focusIn(title)

		await clock.advance(1000)

		expect(screen.getByText('Focusable')).toBeInTheDocument()

		fireEvent.focusOut(title)

		await clock.advance(1000)

		expect(screen.queryByText('Focusable')).not.toBeInTheDocument()
	})

	it('auto-dismisses later toasts after one is closed under a hovering pointer', async ({
		clock,
	}) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'First' })
		})

		// The pointer parks on the toast (pausing auto-dismiss) and never leaves;
		// closing it removes the node, so its pointerleave never fires. The unmount
		// must release the hold: a stuck pause would freeze every later toast.
		fireEvent.pointerEnter(screen.getByText('First'), { pointerType: 'mouse' })

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Close' }))
		})

		// Drain the dismissed toast's removal (rAF) through the mocked exit.
		await clock.advance(100)

		expect(screen.queryByText('First')).not.toBeInTheDocument()

		act(() => {
			api.toast({ title: 'Second' })
		})

		await clock.advance(2000)

		expect(screen.queryByText('Second')).not.toBeInTheDocument()
	})

	it('auto-dismisses later toasts after one is closed while keyboard-focused', async ({
		clock,
	}) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'First' })
		})

		// Focus lands inside the toast (keyboard user), pausing auto-dismiss; the
		// Enter/click that closes it removes the node, so no blur fires. The unmount
		// must release the focus hold or the stuck pause freezes every later toast.
		fireEvent.focusIn(screen.getByText('First'))

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: 'Close' }))
		})

		await clock.advance(100)

		expect(screen.queryByText('First')).not.toBeInTheDocument()

		act(() => {
			api.toast({ title: 'Second' })
		})

		await clock.advance(2000)

		expect(screen.queryByText('Second')).not.toBeInTheDocument()
	})

	// The cleanup of the provider runs before the cleanup of the toast, which
	// releases its hold. That release must not start a countdown that nothing
	// clears: it would fire after the test, in the file that runs next.
	it('starts no countdown when the provider unmounts while a toast holds focus', async ({
		clock,
	}) => {
		const onDismiss = vi.fn()

		let api: ReturnType<typeof useToast> | null = null

		const { unmount } = renderUI(
			<ToastProvider duration={1000}>
				<Trigger onReady={(context) => (api = context)} />
				<Toast />
			</ToastProvider>,
		)

		act(() => {
			api?.toast({ title: 'Held', onDismiss })
		})

		fireEvent.focusIn(screen.getByText('Held'))

		unmount()

		await clock.advance(10_000)

		expect(onDismiss).not.toHaveBeenCalled()
	})

	it('keeps the timer paused when focus leaves while the pointer still hovers', async ({
		clock,
	}) => {
		const api = renderToasts({ duration: 1000 })

		act(() => {
			api.toast({ title: 'Held' })
		})

		const title = screen.getByText('Held')

		// Both sources hold: the pointer rests on the toast, focus tabs into it.
		fireEvent.pointerEnter(title, { pointerType: 'mouse' })

		fireEvent.focusIn(title)

		// Focus leaves; the hover hold alone must keep auto-dismiss paused
		// (WCAG 2.2.1: no live timer under the user's pointer).
		fireEvent.focusOut(title)

		await clock.advance(2000)

		expect(screen.getByText('Held')).toBeInTheDocument()

		fireEvent.pointerLeave(title, { pointerType: 'mouse' })

		await clock.advance(1000)

		expect(screen.queryByText('Held')).not.toBeInTheDocument()
	})

	it('throws when useToast is called outside of a ToastProvider', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		function Bad() {
			useToast()

			return null
		}

		expect(() => renderUI(<Bad />)).toThrow()
	})

	it.each([
		['top-left', '-100%'],
		['top-right', '-100%'],
		['bottom-left', '100%'],
		['bottom-right', '100%'],
	] as const)('slides the %s toast in from its vertical edge', (position, expectedY) => {
		// At `sm` and up, each position keeps its own edge.
		stubMatchMedia(() => true)

		const api = renderToasts({}, <Toast position={position} />)

		act(() => {
			api.toast({ title: `Slide-${position}` })
		})

		const animated = screen.getByText(`Slide-${position}`).closest('[data-initial-transform]')

		expect(animated).not.toBeNull()

		expect(animated).toHaveAttribute('data-initial-transform', `translateY(${expectedY})`)
	})

	it('puts a position that names no `initial` on the bottom edge below its first breakpoint', () => {
		stubMatchMedia(() => false)

		const api = renderToasts({}, <Toast position={{ sm: 'top-right' }} />)

		act(() => {
			api.toast({ title: 'No initial' })
		})

		const viewport = present(
			screen.getByText('No initial').closest('[data-slot="toast-viewport"]'),
			'the viewport',
		)

		// The CSS and the order both take the bottom edge.
		expect(viewport).toHaveClass(
			'justify-end',
			'left-0',
			'right-0',
			'sm:justify-start',
			'sm:right-0',
		)

		expect(viewport.querySelector('ol')).toHaveClass('flex-col-reverse')
	})

	it.each(['ltr', 'rtl'] as const)(
		'places a logical corner in CSS, with no read of the direction (%s)',
		(dir) => {
			stubMatchMedia(() => false)

			const api = renderToasts(
				{},
				<Direction dir={dir}>
					<Toast position="bottom-end" />
				</Direction>,
			)

			act(() => {
				api.toast({ title: `End-${dir}` })
			})

			const viewport = present(
				screen.getByText(`End-${dir}`).closest('[data-slot="toast-viewport"]'),
				'the viewport',
			)

			// The same classes in each direction: the stack aligns to the end edge.
			expect(viewport).toHaveClass('justify-end', 'items-end', 'left-0', 'right-0')
		},
	)

	it('keeps a single top position on its edge below `sm`', () => {
		// A single value holds at each width.
		stubMatchMedia(() => false)

		const api = renderToasts({}, <Toast position="top-left" />)

		act(() => {
			api.toast({ title: 'Narrow-top' })
		})

		const animated = present(
			screen.getByText('Narrow-top').closest('[data-initial-transform]'),
			'the animated toast',
		)

		expect(animated).toHaveAttribute('data-initial-transform', 'translateY(-100%)')
	})

	it.each(['top-left', 'top-right'] as const)(
		'stacks a toast that is at %s from `sm` from the bottom edge below `sm`',
		(position) => {
			// Below `sm`, the position in force is the bottom edge. The order, the
			// motion, and the gap must follow that edge.
			stubMatchMedia(() => false)

			const api = renderToasts({}, <Toast position={{ initial: 'bottom', sm: position }} />)

			act(() => {
				api.toast({ title: `Narrow-${position}` })
			})

			const animated = present(
				screen.getByText(`Narrow-${position}`).closest('[data-initial-transform]'),
				'the animated toast',
			)

			expect(animated).toHaveAttribute('data-initial-transform', 'translateY(100%)')

			const item = present(animated.parentElement, 'the toast item')

			expect(item).toHaveClass('pt-(--toast-gap)')

			expect(item).not.toHaveClass('pb-(--toast-gap)')

			expect(item.parentElement).toHaveClass('flex-col-reverse')
		},
	)

	// A warning or an error interrupts, and each other severity waits its turn.
	it.each([
		['info', 'status'],
		['neutral', 'status'],
		['success', 'status'],
		['warning', 'alert'],
		['error', 'alert'],
	] as const)('renders a %s-severity toast', (severity, role) => {
		const api = renderToasts()

		act(() => {
			api.toast({ title: `T-${severity}`, severity })
		})

		// The announcer region also takes `role="status"`, so the query reads the stack only.
		expect(within(screen.getByRole('list')).getByRole(role)).toHaveTextContent(`T-${severity}`)
	})

	it('renders a toast without a close button when closable is false', () => {
		const api = renderToasts()

		act(() => {
			api.toast({ title: 'Quiet', duration: Infinity, closable: false })
		})

		expect(screen.getByText('Quiet')).toBeInTheDocument()

		expect(document.querySelector('[data-slot="alert-close"]')).toBeNull()
	})

	it('dismisses the toast when the Alert close button is clicked', async ({ clock }) => {
		const api = renderToasts({ duration: 5000 })

		act(() => {
			api.toast({ title: 'Closable', duration: Infinity })
		})

		expect(screen.getByText('Closable')).toBeInTheDocument()

		const dismissButton = screen.getByRole('button', { name: 'Close' })

		act(() => {
			fireEvent.click(dismissButton)
		})

		// First click marks it dismissed (still in the queue for exit animation),
		// drain it with a follow-up dispatch through the (mocked) AnimatePresence.
		await clock.advance(1000)

		expect(screen.queryByText('Closable')).not.toBeInTheDocument()
	})

	it('ignores a dismiss call for an unknown toast id', () => {
		const api = renderToasts()

		// A silent no-op rather than a throw.
		expect(() => {
			act(() => {
				api.dismiss('does-not-exist')
			})
		}).not.toThrow()
	})

	it('disables the max cap when set to 0', () => {
		const api = renderToasts({ max: 0 })

		act(() => {
			api.toast({ title: 'One', duration: Infinity })

			api.toast({ title: 'Two', duration: Infinity })

			api.toast({ title: 'Three', duration: Infinity })
		})

		// With max=0 the excess-cap branch is skipped; everything stays.
		expect(screen.getByText('One')).toBeInTheDocument()

		expect(screen.getByText('Two')).toBeInTheDocument()

		expect(screen.getByText('Three')).toBeInTheDocument()
	})

	it('renders a toast with rich actions', () => {
		const api = renderToasts()

		act(() => {
			api.toast({
				title: 'With description',
				description: 'Body text',
				actions: <button type="button">Undo</button>,
			})
		})

		expect(screen.getByText('With description')).toBeInTheDocument()

		expect(screen.getByText('Body text')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
	})

	/*
	 * `toast()` hands back an id and nothing else, so `onDismiss` is the only way the
	 * caller learns its own toast is gone. Four routes remove one, and the reason
	 * separates the ones a caller would act on (a reader closing it) from the ones it
	 * would not (the cap making room).
	 */
	describe('onDismiss', () => {
		it('names a dismiss() call, once, across the mark-then-remove pair', () => {
			const onDismiss = vi.fn()

			const api = renderToasts()

			let id = ''

			act(() => {
				id = api.toast({ title: 'Dismissable', onDismiss })
			})

			expect(onDismiss).not.toHaveBeenCalled()

			// The first call marks it and the second runs the removal branch; one departure,
			// so one report.
			act(() => {
				api.dismiss(id)
			})

			act(() => {
				api.dismiss(id)
			})

			expect(onDismiss).toHaveBeenCalledExactlyOnceWith('dismissed')
		})

		it('names the reader closing it', () => {
			const onDismiss = vi.fn()

			const api = renderToasts({ duration: 5000 })

			act(() => {
				api.toast({ title: 'Closable', duration: Infinity, onDismiss })
			})

			act(() => {
				fireEvent.click(screen.getByRole('button', { name: 'Close' }))
			})

			expect(onDismiss).toHaveBeenCalledExactlyOnceWith('close')
		})

		it('names the cap pushing the oldest out', () => {
			const onDismiss = vi.fn()

			const api = renderToasts({ max: 1 })

			act(() => {
				api.toast({ title: 'First', duration: Infinity, onDismiss })

				api.toast({ title: 'Second', duration: Infinity })
			})

			// Evicted to make room, not dismissed by anyone: a caller that retries on
			// dismissal would loop forever if these read alike.
			expect(onDismiss).toHaveBeenCalledExactlyOnceWith('evicted')
		})

		it('names the lifetime running out', async ({ clock }) => {
			const onDismiss = vi.fn()

			const api = renderToasts({ duration: 1000 })

			act(() => {
				api.toast({ title: 'Fleeting', onDismiss })
			})

			await clock.advance(1000)

			expect(onDismiss).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('rides its own toast rather than the stack', async ({ clock }) => {
			const onFirst = vi.fn()
			const onSecond = vi.fn()

			const api = renderToasts({ duration: 1000 })

			act(() => {
				api.toast({ title: 'First', onDismiss: onFirst })

				api.toast({ title: 'Second', duration: 5000, onDismiss: onSecond })
			})

			await clock.advance(1000)

			// Only the first has left. Each callback hears about its own toast and no other.
			expect(onFirst).toHaveBeenCalledExactlyOnceWith('timeout')

			expect(onSecond).not.toHaveBeenCalled()
		})

		it('times out a toast whose id is an empty string', async ({ clock }) => {
			const onDismiss = vi.fn()

			const api = renderToasts()

			act(() => {
				api.toast({ id: '', title: 'Blank', duration: 100, onDismiss })
			})

			await clock.advance(100)

			// An empty id is a valid id. The queue must not read it as the end of the queue.
			expect(onDismiss).toHaveBeenCalledExactlyOnceWith('timeout')

			expect(screen.queryByText('Blank')).not.toBeInTheDocument()
		})

		it('times each toast out on its own duration, not the newest', async ({ clock }) => {
			const onLong = vi.fn()
			const onShort = vi.fn()

			const api = renderToasts()

			act(() => {
				api.toast({ title: 'Long', duration: 10000, onDismiss: onLong })
			})

			await clock.advance(1000)

			act(() => {
				api.toast({ title: 'Short', duration: 1000, onDismiss: onShort })
			})

			// The short toast's time is up. The long toast has 8000 ms left.
			await clock.advance(1000)

			expect(onShort).toHaveBeenCalledExactlyOnceWith('timeout')

			expect(onLong).not.toHaveBeenCalled()

			expect(screen.getByText('Long')).toBeInTheDocument()
		})

		it('keeps the reason when dismiss is passed by reference', () => {
			const onFirst = vi.fn()
			const onSecond = vi.fn()

			const api = renderToasts()

			let ids: string[] = []

			act(() => {
				ids = [
					api.toast({ title: 'First', onDismiss: onFirst }),
					api.toast({ title: 'Second', onDismiss: onSecond }),
				]
			})

			// `forEach` gives the index as a second argument. It must not become the reason.
			act(() => {
				ids.forEach(api.dismiss)
			})

			expect(onFirst).toHaveBeenCalledExactlyOnceWith('dismissed')

			expect(onSecond).toHaveBeenCalledExactlyOnceWith('dismissed')
		})

		// The viewport loads late or not at all, so no exit animation runs. The queue
		// must not wait for an exit callback that never comes.
		it('names each timeout in turn with no viewport mounted', async ({ clock }) => {
			const onA = vi.fn()

			const onB = vi.fn()

			const onC = vi.fn()

			const api = renderToasts({}, null)

			act(() => {
				api.toast({ title: 'A', duration: 100, onDismiss: onA })
				api.toast({ title: 'B', duration: 200, onDismiss: onB })
				api.toast({ title: 'C', duration: 300, onDismiss: onC })
			})

			await clock.advance(5000)

			for (const onDismiss of [onA, onB, onC]) {
				expect(onDismiss).toHaveBeenCalledExactlyOnceWith('timeout')
			}
		})

		// Before, the queue went on after two dismiss motions when no exit came, so
		// a toast with no viewport left two motions after the one in front of it.
		it('times out the toasts that no viewport shows at their time', async ({ clock }) => {
			const onA = vi.fn()

			const onB = vi.fn()

			const api = renderToasts({}, null)

			act(() => {
				api.toast({ title: 'A', duration: 100, onDismiss: onA })
				api.toast({ title: 'B', duration: 100, onDismiss: onB })
			})

			await clock.advance(100)

			expect(onA).toHaveBeenCalledExactlyOnceWith('timeout')

			expect(onB).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('takes a toast that a click resets out of the exit queue', async ({ clock }) => {
			const onB = vi.fn()

			const exits = new Map<string, () => void>()

			const api = renderToasts({}, <HeldViewport exits={exits} />)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100 })
				api.toast({ id: 'b', title: 'B', duration: 100, onDismiss: onB })
			})

			// `A` leaves, and `B` waits in the queue for the exit of `A`.
			await clock.advance(100)

			fireEvent.click(screen.getByText('B'))

			endExit(exits, 'a')

			await clock.advance(99)

			expect(onB).not.toHaveBeenCalled()

			await clock.advance(1)

			expect(onB).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('takes a replaced toast out of the exit queue', async ({ clock }) => {
			const onA = vi.fn()

			const onB = vi.fn()

			const onNext = vi.fn()

			const exits = new Map<string, () => void>()

			const api = renderToasts({}, <HeldViewport exits={exits} />)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100, onDismiss: onA })
				api.toast({ id: 'b', title: 'B', duration: 100, onDismiss: onB })
			})

			// `A` leaves, and `B` waits in the queue for the exit of `A`.
			await clock.advance(100)

			expect(onA).toHaveBeenCalledExactlyOnceWith('timeout')

			act(() => {
				api.toast({ id: 'b', title: 'B again', duration: 10_000, onDismiss: onNext })
			})

			endExit(exits, 'a')

			// The queue no longer holds `b`, so the new toast counts its own time.
			await clock.advance(5000)

			expect(onB).not.toHaveBeenCalled()

			expect(onNext).not.toHaveBeenCalled()

			await clock.advance(5000)

			expect(onNext).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('keeps a new toast under the id of a dismissed toast that waited in the exit queue', async ({
			clock,
		}) => {
			const onNext = vi.fn()

			const exits = new Map<string, () => void>()

			const api = renderToasts({}, <HeldViewport exits={exits} />)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100 })
				api.toast({ id: 'b', title: 'B', duration: 100 })
			})

			// `A` leaves, and `b` waits in the queue for the exit of `A`.
			await clock.advance(100)

			act(() => {
				api.dismiss('b')
			})

			act(() => {
				api.toast({ id: 'b', title: 'Result', duration: 10_000, onDismiss: onNext })
			})

			endExit(exits, 'a')

			await clock.advance(5000)

			expect(onNext).not.toHaveBeenCalled()

			await clock.advance(5000)

			expect(onNext).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('names a dismissal once when the queue reaches the toast before its mark commits', async ({
			clock,
		}) => {
			const onB = vi.fn()

			const exits = new Map<string, () => void>()

			const api = renderToasts({}, <HeldViewport exits={exits} />)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100 })
				api.toast({ id: 'b', title: 'B', duration: 100, onDismiss: onB })
			})

			// `A` leaves, and `b` waits in the queue for the exit of `A`.
			await clock.advance(100)

			// The exit of `A` ends before the viewport commits the mark of `b`, so the
			// queue reaches a marked toast.
			act(() => {
				api.dismiss('b')

				exits.get('a')?.()

				exits.delete('a')
			})

			expect(onB).toHaveBeenCalledExactlyOnceWith('dismissed')
		})

		it('dismisses the new toast, and not the marked one, when they share an id', () => {
			const onFirst = vi.fn()

			const onSecond = vi.fn()

			const api = renderToasts()

			act(() => {
				api.toast({ id: 'a', title: 'First', onDismiss: onFirst })
			})

			act(() => {
				api.dismiss('a')

				api.toast({ id: 'a', title: 'Second', onDismiss: onSecond })

				api.dismiss('a')
			})

			expect(onFirst).toHaveBeenCalledExactlyOnceWith('dismissed')

			expect(onSecond).toHaveBeenCalledExactlyOnceWith('dismissed')

			expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
		})

		it('waits for the exit in each viewport that shows the toast', async ({ clock }) => {
			const onB = vi.fn()

			const first = new Map<string, () => void>()

			const second = new Map<string, () => void>()

			const api = renderToasts(
				{},
				<>
					<HeldViewport exits={first} />
					<HeldViewport exits={second} />
				</>,
			)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100 })
				api.toast({ id: 'b', title: 'B', duration: 100, onDismiss: onB })
			})

			await clock.advance(100)

			endExit(first, 'a')

			// The second viewport still shows `A`, so `B` waits.
			expect(onB).not.toHaveBeenCalled()

			endExit(second, 'a')

			expect(onB).toHaveBeenCalledExactlyOnceWith('timeout')
		})

		it('staggers the timeouts on the exit of each toast, however long it takes', async ({
			clock,
		}) => {
			const onA = vi.fn()

			const onB = vi.fn()

			const exits = new Map<string, () => void>()

			const api = renderToasts({}, <HeldViewport exits={exits} />)

			act(() => {
				api.toast({ id: 'a', title: 'A', duration: 100, onDismiss: onA })
				api.toast({ id: 'b', title: 'B', duration: 100, onDismiss: onB })
			})

			await clock.advance(100)

			// The stagger holds: `B` waits for the exit of `A`, and no timer ends the wait.
			expect(onA).toHaveBeenCalledExactlyOnceWith('timeout')

			await clock.advance(60_000)

			expect(onB).not.toHaveBeenCalled()

			endExit(exits, 'a')

			expect(onB).toHaveBeenCalledExactlyOnceWith('timeout')
		})
	})

	describe('focus on close', () => {
		it('moves focus to the next toast when a focused toast closes', () => {
			const api = renderToasts()

			act(() => {
				api.toast({ title: 'First', duration: Infinity })

				api.toast({ title: 'Second', duration: Infinity })
			})

			const close = within(screen.getByText('Second').closest('li') as HTMLElement).getByRole(
				'button',
				{ name: 'Close' },
			)

			act(() => close.focus())

			act(() => {
				fireEvent.click(close)
			})

			const first = screen.getByText('First').closest('li') as HTMLElement

			expect(first).toContainElement(document.activeElement as HTMLElement)
		})

		it('moves focus to the next toast in the list before the previous one', () => {
			const api = renderToasts()

			act(() => {
				for (const title of ['Oldest', 'Middle', 'Newest']) api.toast({ title, duration: Infinity })
			})

			const item = (title: string) => screen.getByText(title).closest('li') as HTMLElement

			const close = within(item('Middle')).getByRole('button', { name: 'Close' })

			act(() => close.focus())

			// The press before the key is not the input that closes the toast.
			fireEvent.pointerDown(document.body, { pointerType: 'mouse' })

			fireEvent.keyDown(close, { key: 'Enter' })

			fireEvent.click(close)

			// The newest toast is first in the list.
			expect(item('Oldest')).toContainElement(document.activeElement as HTMLElement)
		})

		it('moves focus out when an action in the focused toast calls dismiss', () => {
			const api = renderToasts(
				{},
				<>
					<button type="button">Delete</button>
					<Toast />
				</>,
			)

			const trigger = screen.getByRole('button', { name: 'Delete' })

			act(() => trigger.focus())

			act(() => {
				const id = api.toast({
					title: 'Deleted',
					duration: Infinity,
					actions: (
						<button type="button" onClick={() => api.dismiss(id as string)}>
							Undo
						</button>
					),
				})
			})

			const undo = screen.getByRole('button', { name: 'Undo' })

			act(() => undo.focus())

			act(() => {
				fireEvent.click(undo)
			})

			expect(trigger).toHaveFocus()
		})

		it.each(['after dismiss()', 'in onDismiss'] as const)(
			'moves focus to a toast that takes the id of a focused toast %s',
			(route) => {
				const api = renderToasts()

				const next = () => {
					api.toast({ id: 'copy', title: 'Copied again', duration: Infinity })
				}

				const undo = () => {
					api.dismiss('copy')

					if (route === 'after dismiss()') next()
				}

				act(() => {
					api.toast({
						id: 'copy',
						title: 'Copied',
						actions: (
							<button type="button" onClick={undo}>
								Undo
							</button>
						),
						onDismiss: route === 'in onDismiss' ? next : undefined,
					})
				})

				const button = screen.getByRole('button', { name: 'Undo' })

				act(() => button.focus())

				fireEvent.click(button)

				expect(screen.queryByText('Copied')).not.toBeInTheDocument()

				const item = screen.getByText('Copied again').closest('li')

				expect(item).toContainElement(document.activeElement as HTMLElement)
			},
		)

		it('holds the countdown of a toast that gets focus in the commit that mounts it', async ({
			clock,
		}) => {
			let api: ReturnType<typeof useToast> | null = null

			// Strict Mode runs the mount effect a second time after its cleanup, as a
			// re-show under <Activity> does.
			renderUI(
				<StrictMode>
					<ToastProvider>
						<Trigger onReady={(context) => (api = context)} />
						<Toast />
					</ToastProvider>
				</StrictMode>,
			)

			act(() => {
				const id = api?.toast({
					title: 'Deleted',
					duration: Infinity,
					actions: (
						<button
							type="button"
							onClick={() => {
								api?.dismiss(id as string)

								api?.toast({ title: 'Restored', duration: 1000 })
							}}
						>
							Undo
						</button>
					),
				})
			})

			const undo = screen.getByRole('button', { name: 'Undo' })

			act(() => undo.focus())

			act(() => {
				fireEvent.click(undo)
			})

			const restored = screen.getByText('Restored').closest('li') as HTMLElement

			expect(restored).toContainElement(document.activeElement as HTMLElement)

			await clock.advance(5000)

			expect(screen.getByText('Restored')).toBeInTheDocument()
		})

		it('returns focus to the page control when the last focused toast closes', async ({
			clock,
		}) => {
			const api = renderToasts(
				{},
				<>
					<button type="button">Save</button>
					<Toast />
				</>,
			)

			const save = screen.getByRole('button', { name: 'Save' })

			act(() => save.focus())

			act(() => {
				api.toast({ title: 'Saved', duration: Infinity })
			})

			const close = screen.getByRole('button', { name: 'Close' })

			act(() => close.focus())

			act(() => {
				fireEvent.click(close)
			})

			await clock.advance(100)

			expect(screen.queryByText('Saved')).not.toBeInTheDocument()

			expect(save).toHaveFocus()
		})

		it('returns focus to the page control after the focus moved between toasts', () => {
			const api = renderToasts(
				{},
				<>
					<button type="button">Save</button>
					<Toast />
				</>,
			)

			const save = screen.getByRole('button', { name: 'Save' })

			act(() => save.focus())

			act(() => {
				api.toast({ title: 'First', duration: Infinity })

				api.toast({ title: 'Second', duration: Infinity })
			})

			for (const button of screen.getAllByRole('button', { name: 'Close' })) {
				act(() => button.focus())
			}

			fireEvent.click(document.activeElement as HTMLElement)

			fireEvent.click(document.activeElement as HTMLElement)

			expect(screen.queryByRole('listitem')).not.toBeInTheDocument()

			expect(save).toHaveFocus()
		})

		it('skips a neighbor with no control when a focused toast closes', () => {
			const api = renderToasts()

			act(() => {
				api.toast({ title: 'Far', duration: Infinity })

				api.toast({ title: 'Quiet', duration: Infinity, closable: false })

				api.toast({ title: 'Near', duration: Infinity })
			})

			const close = within(screen.getByText('Near').closest('li') as HTMLElement).getByRole(
				'button',
				{ name: 'Close' },
			)

			act(() => close.focus())

			act(() => {
				fireEvent.click(close)
			})

			const far = screen.getByText('Far').closest('li') as HTMLElement

			expect(far).toContainElement(document.activeElement as HTMLElement)
		})

		it('returns focus to the page control when no other toast has a control', () => {
			const api = renderToasts(
				{},
				<>
					<button type="button">Save</button>
					<Toast />
				</>,
			)

			const save = screen.getByRole('button', { name: 'Save' })

			act(() => save.focus())

			act(() => {
				api.toast({ title: 'Uploading', duration: Infinity, closable: false })

				api.toast({ title: 'Saved', duration: Infinity })
			})

			const close = screen.getByRole('button', { name: 'Close' })

			act(() => close.focus())

			act(() => {
				fireEvent.click(close)
			})

			expect(save).toHaveFocus()
		})

		// A press on a button focuses it in Chromium, and focus in the next toast
		// would hold its countdown after the pointer left.
		it.for([
			['the close button', 'Close'],
			['an action that calls dismiss', 'Undo'],
			['an action that clicks a link of the page and calls dismiss', 'Download'],
			['an action that clicks a link of its toast and calls dismiss', 'Export'],
		])(
			'returns focus to the page control when a press on %s closes a toast',
			async ([, name], { clock }) => {
				const api = renderToasts(
					{ duration: 1000 },
					<>
						<button type="button">Save</button>
						<span data-testid="download" />
						<Toast />
					</>,
				)

				const save = screen.getByRole('button', { name: 'Save' })

				act(() => save.focus())

				act(() => {
					api.toast({ title: 'First' })

					api.toast({
						id: 'second',
						title: 'Second',
						duration: Infinity,
						actions: (
							<>
								<button type="button" onClick={() => api.dismiss('second')}>
									Undo
								</button>
								<button
									type="button"
									onClick={() => {
										screen.getByTestId('download').click()

										api.dismiss('second')
									}}
								>
									Download
								</button>
								<span data-testid="export" />
								<button
									type="button"
									onClick={() => {
										screen.getByTestId('export').click()

										api.dismiss('second')
									}}
								>
									Export
								</button>
							</>
						),
					})
				})

				const button = within(screen.getByText('Second').closest('li') as HTMLElement).getByRole(
					'button',
					{ name },
				)

				fireEvent.pointerDown(button, { pointerType: 'mouse' })

				act(() => button.focus())

				const focus = vi.spyOn(save, 'focus')

				fireEvent.click(button, { detail: 1 })

				expect(save).toHaveFocus()

				// The reader can have scrolled away from the control, so the page stays
				// still. A press shows no ring.
				expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false })

				await clock.advance(2000)

				expect(screen.queryByText('First')).not.toBeInTheDocument()
			},
		)

		it('moves focus to the next toast when a screen reader clicks after an earlier press', () => {
			const api = renderToasts()

			act(() => {
				api.toast({ title: 'First', duration: Infinity })

				api.toast({ title: 'Second', duration: Infinity })
			})

			const item = (title: string) => screen.getByText(title).closest('li') as HTMLElement

			const close = within(item('Second')).getByRole('button', { name: 'Close' })

			fireEvent.pointerDown(document.body, { pointerType: 'mouse' })

			act(() => close.focus())

			// A click with no pointer behind it has no count.
			fireEvent.click(close, { detail: 0 })

			expect(item('First')).toContainElement(document.activeElement as HTMLElement)
		})

		it('moves focus into no toast when a press closes one and no control had focus', () => {
			const api = renderToasts()

			act(() => {
				api.toast({ title: 'First', duration: Infinity })

				api.toast({ title: 'Second', duration: Infinity })
			})

			const second = screen.getByText('Second').closest('li') as HTMLElement

			const close = within(second).getByRole('button', { name: 'Close' })

			fireEvent.pointerDown(close, { pointerType: 'mouse' })

			act(() => close.focus())

			fireEvent.click(close, { detail: 1 })

			expect(screen.getByText('First').closest('li')).not.toContainElement(
				document.activeElement as HTMLElement,
			)
		})

		describe('when the focused control leaves a toast that stays', () => {
			/** Shows a toast whose Undo replaces it in place, over an older toast, with the focus on Undo. */
			function renderUndo(result: { closable?: boolean } = {}) {
				const api = renderToasts(
					{ duration: 1000 },
					<>
						<button type="button">Delete</button>
						<Toast />
					</>,
				)

				const origin = screen.getByRole('button', { name: 'Delete' })

				act(() => origin.focus())

				act(() => {
					api.toast({ title: 'Other' })

					api.toast({
						id: 'copy',
						title: 'Deleted',
						actions: (
							<button
								type="button"
								onClick={() => api.toast({ id: 'copy', title: 'Restored', ...result })}
							>
								Undo
							</button>
						),
					})
				})

				const undo = screen.getByRole('button', { name: 'Undo' })

				act(() => undo.focus())

				return { origin, undo }
			}

			const item = (title: string) => screen.getByText(title).closest('li') as HTMLElement

			it('returns focus to the page control after a press, and counts each toast down', async ({
				clock,
			}) => {
				const { origin, undo } = renderUndo()

				fireEvent.pointerDown(undo, { pointerType: 'mouse' })

				fireEvent.click(undo, { detail: 1 })

				expect(screen.getByText('Restored')).toBeInTheDocument()

				expect(origin).toHaveFocus()

				await clock.advance(3000)

				expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
			})

			it('keeps focus in the toast after a key, and holds the countdowns until focus leaves', async ({
				clock,
			}) => {
				const { origin, undo } = renderUndo()

				fireEvent.keyDown(undo, { key: 'Enter' })

				fireEvent.click(undo)

				expect(within(item('Restored')).getByRole('button', { name: 'Close' })).toHaveFocus()

				await clock.advance(3000)

				expect(screen.getAllByRole('listitem')).toHaveLength(2)

				act(() => origin.focus())

				await clock.advance(3000)

				expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
			})

			it('keeps focus in the toast when a screen reader clicks after an earlier press', () => {
				const { undo } = renderUndo()

				fireEvent.pointerDown(document.body, { pointerType: 'mouse' })

				// A click with no pointer behind it has no count.
				fireEvent.click(undo, { detail: 0 })

				expect(item('Restored')).toContainElement(document.activeElement as HTMLElement)
			})

			it('moves focus to the next toast when the toast has no control left', () => {
				const { undo } = renderUndo({ closable: false })

				fireEvent.keyDown(undo, { key: 'Enter' })

				fireEvent.click(undo)

				expect(item('Other')).toContainElement(document.activeElement as HTMLElement)
			})

			it('holds the countdowns of a replaced toast while focus stays on a second control', async ({
				clock,
			}) => {
				const api = renderToasts({ duration: 1000 })

				const show = (title: string) =>
					act(() => {
						api.toast({
							id: 'copy',
							title,
							duration: 1000,
							actions: <button type="button">Undo</button>,
						})
					})

				show('Deleted')

				act(() => screen.getByRole('button', { name: 'Close' }).focus())

				act(() => screen.getByRole('button', { name: 'Undo' }).focus())

				show('Deleted again')

				await clock.advance(3000)

				expect(screen.getByText('Deleted again')).toBeInTheDocument()

				expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus()
			})

			it('leaves focus on an element that took it in the same commit', async ({ clock }) => {
				function Page() {
					const { toast } = useToast()

					const [editing, setEditing] = useState(false)

					const edit = () => {
						toast({ id: 'copy', title: 'Restored' })

						setEditing(true)
					}

					const show = () => {
						toast({
							id: 'copy',
							title: 'Deleted',
							actions: (
								<button type="button" onClick={edit}>
									Edit
								</button>
							),
						})
					}

					return (
						<>
							<button type="button" onClick={show}>
								Delete
							</button>
							{editing && <Field />}
						</>
					)
				}

				// Takes the focus in the commit that mounts it.
				function Field() {
					const ref = useRef<HTMLInputElement>(null)

					useLayoutEffect(() => ref.current?.focus(), [])

					return <input ref={ref} aria-label="Name" />
				}

				renderToasts(
					{ duration: 1000 },
					<>
						<Page />
						<Toast />
					</>,
				)

				fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

				const edit = screen.getByRole('button', { name: 'Edit' })

				act(() => edit.focus())

				fireEvent.click(edit)

				expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()

				await clock.advance(3000)

				expect(screen.queryByText('Restored')).not.toBeInTheDocument()
			})
		})

		it('does not move focus when a toast times out while focus is elsewhere', async ({ clock }) => {
			const api = renderToasts(
				{ duration: 1000 },
				<>
					<button type="button">Save</button>
					<Toast />
				</>,
			)

			act(() => {
				api.toast({ title: 'First', duration: Infinity })

				api.toast({ title: 'Second' })
			})

			const save = screen.getByRole('button', { name: 'Save' })

			act(() => save.focus())

			await clock.advance(2000)

			expect(screen.queryByText('Second')).not.toBeInTheDocument()

			expect(save).toHaveFocus()
		})
	})
})

describe('Toast: keyboard reach', () => {
	function Fire({ titles }: { titles: string[] }) {
		const { toast } = useToast()

		const fired = useRef(false)

		useEffect(() => {
			if (fired.current) return

			fired.current = true

			for (const title of titles) {
				toast({ title, actions: <button type="button">Undo {title}</button> })
			}
		}, [toast, titles])

		return null
	}

	it('makes the viewport a labelled region landmark while it holds a toast', () => {
		renderUI(
			<ToastProvider>
				<Fire titles={['First']} />
				<Toast />
			</ToastProvider>,
		)

		expect(screen.getByRole('region', { name: 'Notifications' })).toHaveAttribute(
			'data-slot',
			'toast-viewport',
		)
	})

	it('gives an empty viewport no landmark', () => {
		renderUI(
			<ToastProvider>
				<Toast />
			</ToastProvider>,
		)

		expect(screen.queryByRole('region')).not.toBeInTheDocument()
	})

	it('moves focus into the newest toast on F8', () => {
		renderUI(
			<ToastProvider>
				<button type="button">Outside</button>
				<Fire titles={['First', 'Second']} />
				<Toast />
			</ToastProvider>,
		)

		screen.getByRole('button', { name: 'Outside' }).focus()

		fireEvent.keyDown(document.body, { key: 'F8' })

		expect(screen.getByRole('button', { name: 'Undo Second' })).toHaveFocus()
	})

	it('returns focus to the control that F8 left when the last toast closes', () => {
		renderUI(
			<ToastProvider>
				<button type="button">Outside</button>
				<Fire titles={['First']} />
				<Toast />
			</ToastProvider>,
		)

		const outside = screen.getByRole('button', { name: 'Outside' })

		outside.focus()

		fireEvent.keyDown(document.body, { key: 'F8' })

		expect(screen.getByRole('button', { name: 'Undo First' })).toHaveFocus()

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(outside).toHaveFocus()
	})

	// The second F8 comes from the body, so no element had focus before it. The
	// close does not go back to the control that the first F8 left.
	it('does not return focus to a stale control after an F8 from the body', () => {
		renderUI(
			<ToastProvider>
				<button type="button">Outside</button>
				<Fire titles={['First']} />
				<Toast />
			</ToastProvider>,
		)

		const outside = screen.getByRole('button', { name: 'Outside' })

		outside.focus()

		fireEvent.keyDown(document.body, { key: 'F8' })

		const undo = screen.getByRole('button', { name: 'Undo First' })

		expect(undo).toHaveFocus()

		undo.blur()

		expect(document.body).toHaveFocus()

		fireEvent.keyDown(document.body, { key: 'F8' })

		expect(undo).toHaveFocus()

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(outside).not.toHaveFocus()
	})

	it('does nothing on F8 when the stack is empty', () => {
		renderUI(
			<ToastProvider>
				<button type="button">Outside</button>
				<Toast />
			</ToastProvider>,
		)

		const outside = screen.getByRole('button', { name: 'Outside' })

		outside.focus()

		const event = new KeyboardEvent('keydown', { key: 'F8', bubbles: true, cancelable: true })

		document.body.dispatchEvent(event)

		expect(outside).toHaveFocus()

		expect(event.defaultPrevented).toBe(false)
	})

	it('ignores an F8 that a handler before it already took', () => {
		renderUI(
			<ToastProvider>
				<button type="button">Outside</button>
				<Fire titles={['First']} />
				<Toast />
			</ToastProvider>,
		)

		const outside = screen.getByRole('button', { name: 'Outside' })

		outside.focus()

		const event = new KeyboardEvent('keydown', { key: 'F8', bubbles: true, cancelable: true })

		event.preventDefault()

		outside.dispatchEvent(event)

		expect(outside).toHaveFocus()
	})
})
