import { act, useEffect, useRef, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { MotionHeightContext } from '../../primitives/motion/context'
import type { Mount } from '../../primitives/mount'
import { MountHold, useInactiveMounted, useMountHold } from '../../primitives/mount'
import { mountsInactive } from '../../primitives/mount/mount'
import type { MountPresenceMotion } from '../../primitives/mount/mount-presence'
import { MountPresence } from '../../primitives/mount/mount-presence'
import { panelMotion } from '../../primitives/mount/mount-presence-motion'
import type { MountHoldState } from '../../primitives/mount/use-mount'
import { noop } from '../../utilities/noop'
import { attach, renderUI, screen, setupUser } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/**
 * The shared mount hold behind the current cascade, the disclosure panels, and
 * the grid's collapsible rows: which panels exist, which are wrapped in an
 * `<Activity>`, and when a wrapped one is hidden.
 */
describe('useMountHold', () => {
	/** A panel whose active state the test drives, reporting its own effect lifecycle. */
	function Panel({
		mount,
		defer = false,
		onSetup,
	}: {
		mount: Mount
		defer?: boolean
		onSetup?: (phase: 'setup' | 'cleanup') => void
	}) {
		const [active, setActive] = useState(false)

		const hold = useMountHold(active, mount, { defer })

		return (
			<>
				<button type="button" onClick={() => setActive((value) => !value)}>
					toggle
				</button>

				{/* Landing the deferred transition is the consumer's job; expose it. */}
				<button type="button" onClick={hold.rest}>
					land
				</button>

				{hold.present && (
					<MountHold hold={hold}>
						<Body onSetup={onSetup} />
					</MountHold>
				)}
			</>
		)
	}

	/** Reports its effect lifecycle, so a hide can be seen tearing effects down. */
	function Body({ onSetup }: { onSetup?: (phase: 'setup' | 'cleanup') => void }) {
		const report = useRef(onSetup)

		report.current = onSetup

		useEffect(() => {
			report.current?.('setup')

			return () => report.current?.('cleanup')
		}, [])

		return (
			<div data-testid="body">
				<input data-testid="field" defaultValue="" />
			</div>
		)
	}

	it('mount="active" unmounts the inactive panel', async () => {
		const user = setupUser()

		renderUI(<Panel mount="active" />)

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		await user.click(screen.getByText('toggle'))

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()
	})

	it('mount="always" holds the inactive panel hidden but mounted', async () => {
		const user = setupUser()

		renderUI(<Panel mount="always" />)

		// Present from the start, and hidden because it mounts inactive.
		expect(screen.getByTestId('body')).toBeInTheDocument()

		expect(screen.getByTestId('body')).not.toBeVisible()

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()
	})

	it('mount="always" preserves DOM state across a hide', async () => {
		const user = setupUser()

		renderUI(<Panel mount="always" />)

		await user.click(screen.getByText('toggle'))

		await user.type(screen.getByTestId('field'), 'typed')

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).not.toBeVisible()

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId<HTMLInputElement>('field').value).toBe('typed')
	})

	it('mount="lazy" defers the panel until first activation, then holds it', async () => {
		const user = setupUser()

		renderUI(<Panel mount="lazy" />)

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		await user.click(screen.getByText('toggle'))

		// Held from here on, not unmounted.
		expect(screen.getByTestId('body')).toBeInTheDocument()

		expect(screen.getByTestId('body')).not.toBeVisible()
	})

	it('tears effects down on hide and re-runs them on show', async () => {
		const user = setupUser()

		const onSetup = vi.fn()

		renderUI(<Panel mount="lazy" onSetup={onSetup} />)

		await user.click(screen.getByText('toggle'))

		expect(onSetup).toHaveBeenCalledWith('setup')

		onSetup.mockClear()

		await user.click(screen.getByText('toggle'))

		expect(onSetup).toHaveBeenCalledWith('cleanup')

		onSetup.mockClear()

		await user.click(screen.getByText('toggle'))

		expect(onSetup).toHaveBeenCalledWith('setup')
	})

	it('defers the hide until the caller lands the transition', async () => {
		const user = setupUser()

		renderUI(<Panel mount="always" defer />)

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		// Going inactive leaves the panel live: `display: none` can't animate, so
		// the hold waits for the transition it would otherwise cut short.
		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		await user.click(screen.getByText('land'))

		expect(screen.getByTestId('body')).not.toBeVisible()
	})

	it('wakes a rested panel in the same pass that reactivates it', async () => {
		const user = setupUser()

		renderUI(<Panel mount="always" defer />)

		await user.click(screen.getByText('toggle'))

		await user.click(screen.getByText('toggle'))

		await user.click(screen.getByText('land'))

		expect(screen.getByTestId('body')).not.toBeVisible()

		// No second landing is needed to undo the rest.
		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()
	})

	it('mount="active" defers the unmount until the caller lands the transition', async () => {
		const user = setupUser()

		renderUI(<Panel mount="active" defer />)

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()

		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		// The close must play, so the panel stays until its landing.
		await user.click(screen.getByText('toggle'))

		expect(screen.getByTestId('body')).toBeVisible()

		await user.click(screen.getByText('land'))

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()
	})

	it('mount="active" unmounts a closing panel when the hold stops deferring', () => {
		function Switch({ defer }: { defer: boolean }) {
			const hold = useMountHold(false, 'active', { defer })

			return hold.present ? <p>closing</p> : null
		}

		// A panel that mounts inactive under a deferred hold starts at rest.
		const { rerender } = renderUI(<Switch defer />)

		expect(screen.queryByText('closing')).not.toBeInTheDocument()

		rerender(<Switch defer={false} />)

		expect(screen.queryByText('closing')).not.toBeInTheDocument()
	})

	it.each([
		['active', false],
		['lazy', true],
		['always', true],
	] as const)(
		'under mount="%s", a panel that mounted active reads mountedActive=%s after a close',
		async (mount, expected) => {
			function Probe() {
				const [active, setActive] = useState(true)

				const hold = useMountHold(active, mount, { defer: true })

				return (
					<>
						<button type="button" onClick={() => setActive((value) => !value)}>
							toggle
						</button>

						<button type="button" onClick={hold.rest}>
							land
						</button>

						<p>{hold.mountedActive ? 'mounted active' : 'mounted inactive'}</p>
					</>
				)
			}

			const user = setupUser()

			renderUI(<Probe />)

			expect(screen.getByText('mounted active')).toBeInTheDocument()

			await user.click(screen.getByText('toggle'))

			// Still the same mount while the close plays.
			expect(screen.getByText('mounted active')).toBeInTheDocument()

			await user.click(screen.getByText('land'))

			await user.click(screen.getByText('toggle'))

			// The `active` panel left the tree, so its next mount plays its entrance.
			expect(screen.getByText(expected ? 'mounted active' : 'mounted inactive')).toBeInTheDocument()
		},
	)

	it('rests an inactive panel when the policy starts to hold it', () => {
		const { rerender } = renderUI(<Panel mount="active" defer />)

		expect(screen.queryByTestId('body')).not.toBeInTheDocument()

		// The policy now holds the inactive panel, and no fade is in flight. The
		// panel must mount at rest, not visible.
		rerender(<Panel mount="always" defer />)

		expect(screen.getByTestId('body')).not.toBeVisible()
	})

	it('keeps an inactive held panel at rest when the hold starts to defer', () => {
		const { rerender } = renderUI(<Panel mount="always" />)

		expect(screen.getByTestId('body')).not.toBeVisible()

		// No close transition is in flight, so no landing arrives to rest it.
		rerender(<Panel mount="always" defer />)

		expect(screen.getByTestId('body')).not.toBeVisible()
	})
})

/**
 * The reading that a trigger takes before it points `aria-controls` at a panel
 * that it does not render. The server renders no hidden Activity, so the reading
 * waits for hydration.
 */
describe('useInactiveMounted', () => {
	/** Renders the reading as text, and records each value that a render reads. */
	function Probe({ mount, seen }: { mount: Mount; seen?: boolean[] }) {
		const inactiveMounted = useInactiveMounted(mount)

		seen?.push(inactiveMounted)

		return <p>{inactiveMounted ? 'inactive mounted' : 'active only'}</p>
	}

	it.each([
		['always', true],
		['lazy', false],
		['active', false],
	] as const)(
		'agrees with mountsInactive for %s in a render that does not hydrate',
		(mount, expected) => {
			const seen: boolean[] = []

			renderUI(<Probe mount={mount} seen={seen} />)

			expect(seen[0]).toBe(expected)

			expect(mountsInactive(mount)).toBe(expected)
		},
	)

	it('is false on the server under always', () => {
		expect(renderToString(<Probe mount="always" />)).toContain('active only')
	})

	it('is false in the hydration render under always, and true after it, with no mismatch', () => {
		const container = attach(serverMarkup(<Probe mount="always" />))

		const seen: boolean[] = []

		const { onRecoverableError } = hydrate(container, <Probe mount="always" seen={seen} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(seen[0]).toBe(false)

		expect(seen.at(-1)).toBe(true)

		expect(container).toHaveTextContent('inactive mounted')
	})
})

/**
 * The motion props of a panel. The panel animates in place, outside
 * `AnimatePresence`, so the `m` element does not go `inert` as it closes.
 */
describe('panelMotion', () => {
	const preset = {
		initial: { height: 0 },
		animate: { height: 1 },
		exit: { height: 0 },
		transition: {},
	}

	const hold = { rest: () => {}, mountedActive: false }

	it('makes the panel inert while it closes', () => {
		expect(panelMotion(preset, false, hold, noop).inert).toBe(true)
	})

	it('keeps an open panel, and a panel that reopens during its close, out of inert', () => {
		expect(panelMotion(preset, true, hold, noop).inert).toBe(false)
	})
})

/** The height move that `MountPresence` reports to the enclosing height host. */
describe('MountPresence height move', () => {
	const PRESET = {
		initial: { height: 0 },
		animate: { height: 'auto' },
		exit: { height: 0 },
		transition: { duration: 0.2 },
	}

	const hold = (present: boolean): MountHoldState => ({
		present,
		held: false,
		hidden: false,
		mountedActive: present,
		rest: noop,
	})

	it('ends the move when the hold rests before the motion lands', () => {
		const end = vi.fn()

		const host = { move: vi.fn(() => end) }

		let motion: MountPresenceMotion | undefined

		const panel = (present: boolean) => (
			<MotionHeightContext value={host}>
				<MountPresence open={present} hold={hold(present)} preset={PRESET} name="panel">
					{(props) => {
						motion = props

						return <div>Panel</div>
					}}
				</MountPresence>
			</MotionHeightContext>
		)

		const { rerender } = renderUI(panel(true))

		act(() => motion?.onAnimationStart?.({ height: 0 }))

		expect(host.move).toHaveBeenCalledTimes(1)

		rerender(panel(false))

		expect(end).toHaveBeenCalledTimes(1)
	})
})
