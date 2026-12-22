import { act, render, renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, vi } from 'vitest'
import type { PdfViewerMagnifierState, PdfViewerMagnifierZoom } from '../../components/pdf-viewer'
import { PdfViewer } from '../../components/pdf-viewer'
import { usePdfViewer } from '../../components/pdf-viewer/use-pdf-viewer'
import type { ResolvedMagnifier } from '../../components/pdf-viewer/use-pdf-viewer-magnifier'
import {
	lensOffset,
	resolveMagnifier,
	resolveMagnifierChoice,
	usePdfViewerMagnifier,
} from '../../components/pdf-viewer/use-pdf-viewer-magnifier'
import { attach, fireEvent, renderUI, screen } from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * The hover loupe's settled parts: what the boolean-or-object prop resolves to, and where the
 * lens puts its copy of the page.
 *
 * Nothing in jsdom can dwell, open, or track: `@floating-ui/react` is mocked away in this
 * project (`__tests__/mocks/floating-ui`), and its `useHover` gives no reference props. The
 * dwell and the tracking are the behavior of floating-ui. The cases assert the state that the
 * hook holds, and the arithmetic below, which a pure seam holds as `toFractionRect` does.
 */

describe('resolveMagnifierChoice', () => {
	const steps = { zoom: 'md', size: 'md', delay: 'default' }

	/*
	 * Whether a loupe was asked for at all, and which control the toolbar carries for it, are
	 * read straight off the prop in `usePdfViewer`, so they are asserted through the viewer,
	 * below, rather than here. What is left for this seam is the one thing it decides: which
	 * step each setting lands on.
	 */
	it('takes the middle step for a setting the consumer did not name', () => {
		expect(resolveMagnifierChoice({})).toEqual(steps)
	})

	it('fills in only the steps an object leaves out', () => {
		expect(resolveMagnifierChoice({ zoom: 'lg' })).toEqual({ ...steps, zoom: 'lg' })

		expect(resolveMagnifierChoice({ delay: 'none', size: 'sm' })).toEqual({
			zoom: 'md',
			size: 'sm',
			delay: 'none',
		})
	})

	/**
	 * A setting written as `undefined` is a setting the consumer did not name, and takes its
	 * default, rather than erasing one, which a spread over the defaults would do.
	 */
	it('defaults a step the consumer left undefined', () => {
		expect(resolveMagnifierChoice({ zoom: undefined, size: 'lg' })).toEqual({
			...steps,
			size: 'lg',
		})
	})
})

describe('resolveMagnifier', () => {
	/**
	 * The middle step of each scale is what the loupe drew with before the scales existed. So
	 * this is the test that the named steps changed the vocabulary and nothing else.
	 */
	it('holds the loupe as it was at the middle of every scale', () => {
		expect(resolveMagnifier({ zoom: 'md', size: 'md', delay: 'default' })).toEqual({
			zoom: 2.5,
			size: 'md',
			delay: 300,
		})
	})

	it('reads each step off as the number the lens draws with', () => {
		expect(resolveMagnifier({ zoom: 'sm', size: 'sm', delay: 'none' })).toEqual({
			zoom: 2,
			size: 'sm',
			delay: 0,
		})

		expect(resolveMagnifier({ zoom: 'lg', size: 'lg', delay: 'default' })).toEqual({
			zoom: 4,
			size: 'lg',
			delay: 300,
		})
	})
})

describe('lensOffset', () => {
	/**
	 * The whole contract: whatever the pointer is over ends up at the center of the lens. The
	 * stage hangs from that center, so applying the transform by hand must give zero:
	 * `offset + zoom * point === 0`.
	 */
	it('puts the pointed-at page coordinate under the crosshair', () => {
		const zoom = 2.5
		const point = { x: 120, y: 300 }

		const offset = lensOffset(point, zoom)

		expect(offset.x + zoom * point.x).toBe(0)

		expect(offset.y + zoom * point.y).toBe(0)
	})

	it('scales with the magnification, not with the page', () => {
		expect(lensOffset({ x: 10, y: 10 }, 2)).toEqual({ x: -20, y: -20 })

		expect(lensOffset({ x: 10, y: 10 }, 4)).toEqual({ x: -40, y: -40 })
	})
})

// The lens needs a measured frame to paint, and jsdom lays nothing out. Thus a rendered
// query finds no lens in each case. These cases read the state of the hook, which the lens
// paints from.
describe('PdfViewer without a magnifier', () => {
	it('renders no lens, and asks for none', () => {
		const { result } = renderHook(() => usePdfViewerMagnifier(null))

		expect(result.current.open).toBe(false)

		expect(result.current.point).toBeNull()

		expect(result.current.referenceProps).toEqual({})
	})

	/** Enabled but never hovered is still nothing painted. */
	it('renders no lens before the pointer has rested on the page', () => {
		const { result } = renderHook(() =>
			usePdfViewerMagnifier({ zoom: 2.5, size: 'md', delay: 300 }),
		)

		expect(result.current.open).toBe(false)

		expect(result.current.point).toBeNull()
	})
})

/**
 * What an inline `magnifier` object costs the viewer, which is nothing.
 *
 * `magnifier={{ mode: 'config' }}` is a new object on every render of the consumer, and
 * config mode makes an object the common shape rather than the exception a different power
 * used to be. `usePdfViewer` memoizes its context value so that a render touching none of its
 * fields leaves the toolbar, the thumbnail rail and every region on the page alone; a prop
 * resolved on identity would have retired that guarantee for every viewer that configures a
 * loupe.
 */
describe('usePdfViewer over a re-rendered magnifier prop', () => {
	const pages = [{ id: 'a', src: '/page-1.png' }]

	/** A viewer in config mode, whose `magnifier` object is built fresh on every render. */
	function configured(zoom: PdfViewerMagnifierZoom) {
		const initialProps: { zoom: PdfViewerMagnifierZoom } = { zoom }

		return renderHook(
			({ zoom: step }) => usePdfViewer({ pages, magnifier: { mode: 'config', zoom: step } }),
			{ initialProps },
		)
	}

	it('holds the context value across a fresh object carrying the same settings', () => {
		const { result, rerender } = configured('md')

		const first = result.current

		rerender({ zoom: 'md' })

		expect(result.current).toBe(first)
	})

	/** And still moves when the consumer actually changes one. */
	it('rebuilds it when a setting changes', () => {
		const { result, rerender } = configured('md')

		expect(result.current.magnifierSettings).toEqual({ zoom: 2.5, size: 'md', delay: 300 })

		rerender({ zoom: 'lg' })

		expect(result.current.magnifierSettings).toEqual({ zoom: 4, size: 'md', delay: 300 })
	})
})

describe('usePdfViewer over a stored magnifier state', () => {
	const pages = [{ id: 'a', src: '/page-1.png' }]

	const stored: PdfViewerMagnifierState = {
		enabled: false,
		zoom: 'lg',
		size: 'md',
		delay: 'default',
	}

	/** The report, handed back on the next mount, brings the loupe back as the reader left it. */
	it('starts the loupe off when the stored state says so', () => {
		const { result } = renderHook(() => usePdfViewer({ pages, magnifier: stored }))

		expect(result.current.magnifierOn).toBe(false)

		expect(result.current.magnifierSettings).toBeNull()
	})

	/** The same rule as the three settings: the prop holds until the reader makes a choice. */
	it('lets the reader switch on a loupe that the prop starts off', () => {
		const { result } = renderHook(() => usePdfViewer({ pages, magnifier: stored }))

		act(() => result.current.setMagnifierOn(true))

		expect(result.current.magnifierSettings).toEqual({ zoom: 4, size: 'md', delay: 300 })
	})
})

describe('usePdfViewer over a withdrawn magnifier prop', () => {
	const pages = [{ id: 'a', src: '/page-1.png' }]

	type Props = { magnifier?: boolean }

	/** No prop, no control to switch the loupe off, so no lens either. */
	it('drops the lens with the prop, also after the reader made a choice', () => {
		const initialProps: Props = { magnifier: true }

		const { result, rerender } = renderHook(
			({ magnifier }: Props) => usePdfViewer({ pages, magnifier }),
			{ initialProps },
		)

		act(() => result.current.setMagnifierChoice({ zoom: 'lg', size: 'md', delay: 'default' }))

		rerender({ magnifier: undefined })

		expect(result.current.magnifierSettings).toBeNull()

		expect(result.current.magnifierMode).toBeNull()

		// Offered again, the loupe comes back with the choice of the reader.
		rerender({ magnifier: true })

		expect(result.current.magnifierSettings).toEqual({ zoom: 4, size: 'md', delay: 300 })
	})
})

/**
 * The two toolbar controls, and the dialog behind the second of them.
 *
 * Nothing here opens a lens: `@floating-ui/react` is mocked away in this project and its
 * `useHover` contributes no reference props, so no dwell can elapse under jsdom. What is
 * asserted is the chrome: which control the mode puts in the bar, what the dialog holds, and
 * that a press in it reaches the reader's settings.
 */
describe('PdfViewer magnifier controls', () => {
	const pages = [{ src: '/page-1.png', width: 850, height: 1100 }]

	/** The default, and what every viewer that asked for a loupe had before `mode` existed. */
	it('puts a switch in the toolbar in simple mode', () => {
		renderUI(<PdfViewer pages={pages} magnifier />)

		const control = screen.getByRole('button', { name: 'Magnifier' })

		expect(control).toBePressed()

		expect(control).not.toHaveAttribute('aria-haspopup')
	})

	/**
	 * `aria-pressed` would be wrong on this one and `aria-haspopup` is right: the press opens a
	 * dialog and switches nothing, and the two attributes say which it is.
	 */
	it('puts the settings control in the toolbar in config mode', () => {
		renderUI(<PdfViewer pages={pages} magnifier={{ mode: 'config' }} />)

		const control = screen.getByRole('button', { name: 'Magnifier settings' })

		expect(control).toHaveAttribute('aria-haspopup', 'dialog')

		expect(control).toBeCollapsed()

		expect(control).not.toHaveAttribute('aria-pressed')

		expect(screen.queryByRole('button', { name: 'Magnifier' })).not.toBeInTheDocument()
	})

	it('opens the dialog on the press, showing the settings the viewer is on', () => {
		renderUI(<PdfViewer pages={pages} magnifier={{ mode: 'config', size: 'lg' }} />)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Magnifier settings' }))

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(screen.getByRole('switch', { name: 'Show magnifier' })).toBeChecked()

		// The consumer asked for the large lens, so that is the option standing selected.
		expect(screen.getByRole('radio', { name: 'Large' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Medium' })).toBeUnchecked()

		// The two the consumer left alone open on the middle step and the default dwell.
		expect(screen.getByRole('radio', { name: '2.5×' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Default' })).toBeChecked()
	})

	it('reports the step the reader picks, with the settings they left alone', () => {
		const onValueChange = vi.fn()

		renderUI(<PdfViewer pages={pages} magnifier={{ mode: 'config', onValueChange }} />)

		fireEvent.click(screen.getByRole('button', { name: 'Magnifier settings' }))

		fireEvent.click(screen.getByRole('radio', { name: '4×' }))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
			enabled: true,
			zoom: 'lg',
			size: 'md',
			delay: 'default',
		})

		// The second press carries the first one's choice, rather than reverting to the prop.
		fireEvent.click(screen.getByRole('radio', { name: 'None' }))

		expect(onValueChange).toHaveBeenLastCalledWith({
			enabled: true,
			zoom: 'lg',
			size: 'md',
			delay: 'none',
		})

		expect(screen.getByRole('radio', { name: '4×' })).toBeChecked()
	})

	/**
	 * The switch the toolbar control stopped being. Without it, config mode would take away the
	 * one thing simple mode always offered.
	 */
	it('turns the loupe off from inside the dialog', () => {
		const onValueChange = vi.fn()

		renderUI(<PdfViewer pages={pages} magnifier={{ mode: 'config', onValueChange }} />)

		fireEvent.click(screen.getByRole('button', { name: 'Magnifier settings' }))

		fireEvent.click(screen.getByRole('switch', { name: 'Show magnifier' }))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith({
			enabled: false,
			zoom: 'md',
			size: 'md',
			delay: 'default',
		})

		// The control stays where it is, and stops wearing the fill: that press is what brings
		// the loupe back.
		expect(screen.getByRole('button', { name: 'Magnifier settings' })).toHaveAttribute(
			'data-variant',
			'plain',
		)
	})

	/** No loupe offered, no control of either kind: `mode` does not conjure one. */
	it('offers neither control where the consumer asked for no loupe', () => {
		renderUI(<PdfViewer pages={pages} />)

		expect(screen.queryByRole('button', { name: 'Magnifier settings' })).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Magnifier' })).not.toBeInTheDocument()
	})
})

/**
 * The pan, which is the loupe's one blind gesture.
 *
 * Every other way the page moves under the lens arrives as a pointer event. A pan does not: the
 * reader scrolls, the page slides, the cursor has not moved, and nothing tells the lens that the
 * ink it is holding came from somewhere the page no longer is. So the pan is watched for
 * directly: the lens leaves for the gesture and comes back after the same dwell that opened it.
 *
 * Watched for on the way down through the document, which is why every pan below is staged as a
 * scroll event dispatched at the document rather than as a prop on the viewport. A scroll event
 * does not bubble, and the page moves just as far when the scroller is a drawer around the viewer
 * or the document itself.
 *
 * Asserted on the hook rather than through the viewer, and not for the usual reason. The lens
 * needs a measured frame to paint (`PdfViewerMagnifier` returns null without one) and jsdom lays
 * nothing out, so no rendered assertion could tell a withdrawn lens from an unmeasured one. At
 * this level the frame is a stand-in whose rect is ours to move, which is the only way to write
 * down the thing the feature is actually for: the same cursor, over a page that has shifted
 * beneath it, is a different place on the page.
 *
 * Nothing here can open the lens by hovering (`@floating-ui/react` is mocked away and its
 * `useHover` contributes no props) so every opening below is unambiguously the settle's doing.
 */
describe('usePdfViewerMagnifier over a pan', () => {
	const settings: ResolvedMagnifier = { zoom: 2.5, size: 'md', delay: 300 }

	onFakeClock()

	/**
	 * A page frame that reports where it is, so a pan can be staged by moving it.
	 *
	 * A real element, in the document, because the watch asks of every scroll whether the
	 * scroller holds the page: a frame in no document is held by nothing, and every pan below
	 * would read as someone scrolling a list elsewhere on the screen.
	 */
	function frameAt(top: () => number) {
		const frame = document.createElement('div')

		frame.getBoundingClientRect = () =>
			({ left: 0, top: top(), width: 800, height: 1000 }) as DOMRect

		return attach(frame)
	}

	/** Renders the hook, and gives the handlers that a pan case drives. */
	function setup(options: ResolvedMagnifier = settings) {
		const { result } = renderHook(() => usePdfViewerMagnifier(options))

		const { onPointerMove, onPointerLeave } = result.current.referenceProps

		return {
			result,
			move: onPointerMove as (event: ReactPointerEvent<HTMLElement>) => void,
			leave: onPointerLeave as (event: ReactPointerEvent<HTMLElement>) => void,
			scroll: () => document.dispatchEvent(new Event('scroll')),
		}
	}

	function pointerOn(frame: HTMLElement, clientX: number, clientY: number) {
		return {
			pointerType: 'mouse',
			clientX,
			clientY,
			currentTarget: frame,
		} as unknown as ReactPointerEvent<HTMLElement>
	}

	it('brings the lens back at the pointer once the page comes to rest', async ({ clock }) => {
		const { result, move, scroll } = setup()

		const frame = frameAt(() => 0)

		// The page starts at the top of the viewport; the pointer rests 300px down it.
		act(() => {
			move(pointerOn(frame, 120, 300))
		})

		// A pointer alone opens nothing here: the dwell belongs to floating-ui, which is mocked.
		expect(result.current.open).toBe(false)

		act(() => {
			scroll()
		})

		await clock.advance(299)

		// The reader's own dwell, not a settle time of this hook's invention: a consumer that
		// tuned one has tuned both.
		expect(result.current.open).toBe(false)

		await clock.advance(1)

		expect(result.current.open).toBe(true)

		expect(result.current.point).toEqual({ x: 120, y: 300 })
	})

	/** WCAG 1.4.13: Escape puts the lens away without a move of the pointer. */
	it('closes the lens on Escape', async ({ clock }) => {
		const { result, move, scroll } = setup()

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))

			scroll()
		})

		await clock.advance(300)

		expect(result.current.open).toBe(true)

		fireEvent.keyDown(document, { key: 'Escape' })

		expect(result.current.open).toBe(false)

		expect(result.current.point).toBeNull()

		// The pointer has not moved, so a scroll does not bring the lens back.
		act(() => {
			scroll()
		})

		await clock.advance(300)

		expect(result.current.open).toBe(false)

		// A move gives the scroll a pointer to come back to again.
		act(() => {
			move(pointerOn(frame, 130, 300))

			scroll()
		})

		await clock.advance(300)

		expect(result.current.open).toBe(true)
	})

	/** The layer of the lens gets the press before React commits the close of the pan. */
	it('keeps the lens closed on an Escape that comes with the first scroll of a pan', async ({
		clock,
	}) => {
		const { result, move, scroll } = setup()

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))

			scroll()
		})

		await clock.advance(300)

		expect(result.current.open).toBe(true)

		// One act holds both events, so no render comes between them.
		act(() => {
			scroll()

			fireEvent.keyDown(document.body, { key: 'Escape' })
		})

		await clock.advance(300)

		expect(result.current.open).toBe(false)
	})

	/** The `'none'` step is a zero dwell, which ends between two scroll events of one pan. */
	it('waits for the page to come to rest under the no-dwell step', async ({ clock }) => {
		const { result, move, scroll } = setup({ ...settings, delay: 0 })

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))
		})

		for (let i = 0; i < 5; i++) {
			act(() => {
				scroll()
			})

			await clock.advance(40)

			expect(result.current.open).toBe(false)
		}

		await clock.advance(80)

		expect(result.current.open).toBe(true)
	})

	/** A zoom step or a rotation from the keyboard resizes the page, and no pointer moves. */
	it('locates the open lens again when the page resizes under a still pointer', async ({
		clock,
	}) => {
		const observers = stubResizeObserver()

		const { result, move, scroll } = setup()

		const frame = attach(document.createElement('div'))

		let rect = { left: 0, top: 0, width: 800, height: 1000 }

		frame.getBoundingClientRect = () => rect as DOMRect

		let detach: (() => void) | undefined

		act(() => {
			detach = result.current.setReference(frame)
		})

		const resize = (next: typeof rect) => {
			rect = next

			const observer = observers.find(({ targets }) => targets.includes(frame))

			if (!observer) throw new Error('nothing observes the frame')

			act(() => observer.callback([], observer as unknown as ResizeObserver))
		}

		act(() => {
			move(pointerOn(frame, 120, 300))
		})

		// A closed lens has nothing to locate.
		resize({ left: 0, top: 0, width: 400, height: 500 })

		expect(result.current.point).toBeNull()

		act(() => {
			scroll()
		})

		await clock.advance(300)

		expect(result.current.frame).toEqual({ width: 400, height: 500 })

		resize({ left: -100, top: 50, width: 1000, height: 500 })

		expect(result.current.point).toEqual({ x: 220, y: 250 })

		expect(result.current.frame).toEqual({ width: 1000, height: 500 })

		// The next frame observes again, and reports the same size once more. It commits nothing.
		await clock.advance(20)

		const { point } = result.current

		resize(rect)

		expect(result.current.point).toBe(point)

		expect(observers.flatMap(({ targets }) => targets)).toContain(frame)

		act(() => detach?.())

		expect(observers.flatMap(({ targets }) => targets)).not.toContain(frame)
	})

	/**
	 * The whole point of withdrawing rather than following: what the lens shows has to be measured
	 * against where the page ended up, not where it was when the pointer last moved.
	 */
	it('re-reads the pointer against a page that moved under it', async ({ clock }) => {
		/*
		 * One frame that moves, rather than a second frame: the hook keeps the node the pointer
		 * arrived on, and a pan moves that node. Replacing it would hand the hook the new
		 * position through a pointer event, which is the one thing a pan never does.
		 */
		let top = 0

		const frame = frameAt(() => top)

		const { result, move, scroll } = setup()

		act(() => {
			move(pointerOn(frame, 120, 300))
		})

		// The pan: the page rides 200px up the viewport while the cursor stays exactly where it
		// was. No pointer event accompanies it, which is what makes it invisible to the loupe.
		top = -200

		act(() => {
			scroll()
		})

		await clock.advance(300)

		// 200px further down the page, from a cursor that never moved.
		expect(result.current.point).toEqual({ x: 120, y: 500 })
	})

	/*
	 * A pan that carries the page out from under the cursor (or a reader who leaves mid-gesture)
	 * has nowhere to put a lens, and must not guess at one.
	 */
	it('brings nothing back when the pointer has left the page', async ({ clock }) => {
		const { result, move, leave, scroll } = setup()

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))
			scroll()
			leave(pointerOn(frame, 120, 300))
		})

		await clock.advance(300)

		expect(result.current.open).toBe(false)

		expect(result.current.point).toBeNull()
	})

	/*
	 * A scroll is only a pan where the scroller holds the page. A list somewhere else on the
	 * screen moves nothing the lens is showing, and a lens that withdrew for one would be
	 * flinching at nothing, which is what a watch on the whole document has to answer for.
	 */
	it('stands still for a scroller that does not hold the page', async ({ clock }) => {
		const { result, move } = setup()

		const elsewhere = attach(document.createElement('div'))

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))
		})

		act(() => {
			elsewhere.dispatchEvent(new Event('scroll'))
		})

		await clock.advance(300)

		// The settle is what would have opened it; nothing was scheduled, so nothing did.
		expect(result.current.open).toBe(false)
	})

	it('drops the point of the open lens when the mouse leaves the page', async ({ clock }) => {
		const { result, move, leave, scroll } = setup()

		const frame = frameAt(() => 0)

		act(() => {
			move(pointerOn(frame, 120, 300))

			scroll()
		})

		await clock.advance(300)

		act(() => {
			leave(pointerOn(frame, 120, 300))
		})

		expect(result.current.point).toBeNull()
	})

	it('drops the return of a pan when the loupe turns off before the page comes to rest', async ({
		clock,
	}) => {
		const { result, rerender } = renderHook(
			({ on }: { on: boolean }) => usePdfViewerMagnifier(on ? settings : null),
			{ initialProps: { on: true } },
		)

		const frame = frameAt(() => 0)

		const { onPointerMove } = result.current.referenceProps

		act(() => {
			;(onPointerMove as (event: ReactPointerEvent<HTMLElement>) => void)(
				pointerOn(frame, 120, 300),
			)

			document.dispatchEvent(new Event('scroll'))
		})

		rerender({ on: false })

		rerender({ on: true })

		// A move after the loupe turns on again opens the lens only through the dwell.
		act(() => {
			;(
				result.current.referenceProps.onPointerMove as (
					event: ReactPointerEvent<HTMLElement>,
				) => void
			)(pointerOn(frame, 130, 300))
		})

		await clock.advance(300)

		expect(result.current.open).toBe(false)
	})

	/** A loupe the consumer never asked for attaches nothing, and a pan is nothing to it. */
	it('watches for no pan when there is no loupe', () => {
		const { result } = renderHook(() => usePdfViewerMagnifier(null))

		expect(result.current.referenceProps).toEqual({})

		act(() => {
			document.dispatchEvent(new Event('scroll'))
		})

		expect(result.current.open).toBe(false)
	})
})

/**
 * The touch path: a finger that rests on the page opens the lens, moves it, and closes it on
 * the lift. None of this goes through floating-ui, so the mock does not hide it, and each
 * opening below is the hold's own.
 */
describe('usePdfViewerMagnifier under a held finger', () => {
	const settings: ResolvedMagnifier = { zoom: 2.5, size: 'md', delay: 300 }

	function frameAt() {
		const frame = document.createElement('div')

		frame.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 1000 }) as DOMRect

		return attach(frame)
	}

	type Handler = (event: unknown) => void

	/** The handlers a finger reaches. Each is there whenever a loupe is on. */
	type TouchHandlers = Record<
		| 'onPointerDown'
		| 'onPointerMove'
		| 'onPointerUp'
		| 'onPointerCancel'
		| 'onPointerLeave'
		| 'onContextMenu'
		| 'onClickCapture',
		Handler
	>

	function finger(
		frame: HTMLElement,
		clientX: number,
		clientY: number,
		extra: Record<string, unknown> = {},
	) {
		return {
			pointerType: 'touch',
			pointerId: 1,
			isPrimary: true,
			button: 0,
			clientX,
			clientY,
			currentTarget: frame,
			...extra,
		}
	}

	function setup(options: typeof settings | null = settings) {
		const frame = frameAt()

		const hook = renderHook(() => usePdfViewerMagnifier(options))

		const props = () => hook.result.current.referenceProps as TouchHandlers

		return { frame, hook, props }
	}

	onFakeClock()

	it('opens the lens where the finger rests, after the dwell', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(299)

		expect(hook.result.current.open).toBe(false)

		await clock.advance(1)

		expect(hook.result.current.open).toBe(true)

		expect(hook.result.current.point).toEqual({ x: 120, y: 300 })
	})

	/** A finger that lands to scroll must not open a lens first, whatever the mouse dwell is. */
	it('holds for 300ms at the least, under the no-dwell step', async ({ clock }) => {
		const { frame, hook, props } = setup({ ...settings, delay: 0 })

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(299)

		expect(hook.result.current.open).toBe(false)

		await clock.advance(1)

		expect(hook.result.current.open).toBe(true)
	})

	it('opens nothing for a finger that moves off to scroll', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		act(() => props().onPointerMove(finger(frame, 120, 320)))

		await clock.advance(300)

		expect(hook.result.current.open).toBe(false)
	})

	it('moves the open lens with the finger, and closes it on the lift', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		act(() => props().onPointerMove(finger(frame, 200, 450)))

		expect(hook.result.current.point).toEqual({ x: 200, y: 450 })

		act(() => props().onPointerUp(finger(frame, 200, 450, { type: 'pointerup' })))

		expect(hook.result.current.open).toBe(false)
	})

	/** The lift after a read is not a press: a highlight under the finger stays unpressed. */
	it('swallows the click that the lift fires', async ({ clock }) => {
		const { frame, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).toHaveBeenCalled()

		expect(click.stopPropagation).toHaveBeenCalled()

		// One click only: the next tap presses as it always did.
		const next = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(next)

		expect(next.preventDefault).not.toHaveBeenCalled()
	})

	/** Escape ends the hold as a lift does: the lift that follows presses nothing. */
	it('closes the held lens on Escape, and swallows the click of the lift', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		fireEvent.keyDown(document, { key: 'Escape' })

		expect(hook.result.current.open).toBe(false)

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).toHaveBeenCalled()
	})

	it('leaves the click of a plain tap alone', () => {
		const { frame, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).not.toHaveBeenCalled()
	})

	/**
	 * The browser's long-press menu is the reader's, and the loupe does not take it. The lens
	 * closes for the menu, and the event goes through uncanceled.
	 */
	it('gives way to the long-press menu without canceling it', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		const menu = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		act(() => props().onContextMenu(menu))

		expect(hook.result.current.open).toBe(false)

		expect(menu.preventDefault).not.toHaveBeenCalled()

		expect(menu.stopPropagation).not.toHaveBeenCalled()
	})

	it('closes when the browser cancels the finger', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		act(() => props().onPointerCancel(finger(frame, 120, 300, { type: 'pointercancel' })))

		expect(hook.result.current.open).toBe(false)
	})

	/**
	 * A pen has no implicit capture, so its lift outside the page sends the page no event. A
	 * hold that did not end with the leave refused each later hold.
	 */
	it('ends the hold of a pen that leaves the page', async ({ clock }) => {
		const { frame, hook, props } = setup()

		const pen = (type: string) =>
			finger(frame, 120, 300, { pointerType: 'pen', pointerId: 2, type })

		act(() => props().onPointerDown(pen('pointerdown')))

		await clock.advance(300)

		expect(hook.result.current.open).toBe(true)

		act(() => props().onPointerLeave(pen('pointerleave')))

		expect(hook.result.current.open).toBe(false)

		// No lift with the lens open, so the next click is a press.
		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).not.toHaveBeenCalled()

		act(() => props().onPointerDown(finger(frame, 200, 450)))

		await clock.advance(300)

		expect(hook.result.current.point).toEqual({ x: 200, y: 450 })
	})

	it('swallows the click of a pen that leaves with the lens open and lifts on the page', async ({
		clock,
	}) => {
		const { frame, props } = setup()

		const pen = (type: string) =>
			finger(frame, 120, 300, { pointerType: 'pen', pointerId: 2, type })

		act(() => props().onPointerDown(pen('pointerdown')))

		await clock.advance(300)

		act(() => props().onPointerLeave(pen('pointerleave')))

		act(() => props().onPointerUp(pen('pointerup')))

		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.stopPropagation).toHaveBeenCalledOnce()
	})

	/** The browser fires no click for a canceled pointer, so the next click is a press. */
	it('leaves the next click alone when the browser cancels a pen that left', async ({ clock }) => {
		const { frame, props } = setup()

		const pen = (type: string) =>
			finger(frame, 120, 300, { pointerType: 'pen', pointerId: 2, type })

		act(() => props().onPointerDown(pen('pointerdown')))

		await clock.advance(300)

		act(() => props().onPointerLeave(pen('pointerleave')))

		act(() => props().onPointerCancel(pen('pointercancel')))

		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).not.toHaveBeenCalled()
	})

	it('opens nothing for a pen that leaves the page before the dwell', async ({ clock }) => {
		const { frame, hook, props } = setup()

		const pen = finger(frame, 1, 300, { pointerType: 'pen', pointerId: 2 })

		act(() => props().onPointerDown(pen))

		act(() => props().onPointerLeave({ ...pen, type: 'pointerleave' }))

		await clock.advance(300)

		expect(hook.result.current.open).toBe(false)
	})

	/** The page sees the leave of each pointer, and only the pointer that holds ends the hold. */
	it('keeps the hold when another pointer leaves the page', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		act(() => props().onPointerLeave(finger(frame, 10, 10, { pointerId: 3, type: 'pointerleave' })))

		expect(hook.result.current.open).toBe(true)
	})

	/** Before the lens opens a finger scrolls the page; while it is open, it moves the lens. */
	it('holds the page still only while the lens is open', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => hook.result.current.setReference(frame))

		const touchmove = () => {
			const event = new Event('touchmove', { cancelable: true })

			frame.dispatchEvent(event)

			return event.defaultPrevented
		}

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		expect(touchmove()).toBe(false)

		await clock.advance(300)

		expect(touchmove()).toBe(true)

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		expect(touchmove()).toBe(false)
	})

	/**
	 * The lift after a read fires no compatibility mouse events. A `mousedown` from the lift
	 * would press a region, or clear the selection, before any click arrives.
	 */
	it('cancels the touchend of the lift, and leaves the next click alone', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => hook.result.current.setReference(frame))

		const touchend = () => {
			const event = new TouchEvent('touchend', { cancelable: true })

			frame.dispatchEvent(event)

			return event.defaultPrevented
		}

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		await clock.advance(300)

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		expect(touchend()).toBe(true)

		// The canceled touchend fires no click, so a later click presses as it always did.
		const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() }

		props().onClickCapture(click)

		expect(click.preventDefault).not.toHaveBeenCalled()
	})

	it('leaves the touchend of a plain tap alone', () => {
		const { frame, hook, props } = setup()

		act(() => hook.result.current.setReference(frame))

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		act(() => props().onPointerUp(finger(frame, 120, 300, { type: 'pointerup' })))

		const event = new TouchEvent('touchend', { cancelable: true })

		frame.dispatchEvent(event)

		expect(event.defaultPrevented).toBe(false)
	})

	/** A scroll that starts under a pending hold is the finger scrolling, not holding. */
	it('drops a pending hold when the page scrolls', async ({ clock }) => {
		const { frame, hook, props } = setup()

		act(() => props().onPointerDown(finger(frame, 120, 300)))

		act(() => {
			document.dispatchEvent(new Event('scroll'))
		})

		await clock.advance(1000)

		expect(hook.result.current.open).toBe(false)
	})
})

/**
 * The frame takes its non-passive touch listeners through React's own ref. A page with no
 * loupe has none, so a finger scroll on it never waits for the main thread.
 */
describe('usePdfViewerMagnifier frame listeners', () => {
	const settings: ResolvedMagnifier = { zoom: 2.5, size: 'md', delay: 300 }

	function Frame({ on }: { on: boolean }) {
		const magnifier = usePdfViewerMagnifier(on ? settings : null)

		return <div data-testid="frame" ref={magnifier.setReference} />
	}

	/** The touch types that a spy saw on the frame, in order. */
	function touchTypes(spy: { mock: { calls: unknown[][]; contexts: unknown[] } }) {
		return spy.mock.calls
			.filter(
				(_, index) =>
					(spy.mock.contexts[index] as Element).getAttribute?.('data-testid') === 'frame',
			)
			.map(([type]) => type)
			.filter((type) => type === 'touchmove' || type === 'touchend')
	}

	it('adds the listeners as the frame attaches, and removes them when the loupe turns off', () => {
		const add = vi.spyOn(HTMLElement.prototype, 'addEventListener')

		const remove = vi.spyOn(HTMLElement.prototype, 'removeEventListener')

		const { rerender } = render(<Frame on />)

		expect(touchTypes(add)).toEqual(['touchmove', 'touchend'])

		rerender(<Frame on={false} />)

		expect(touchTypes(remove)).toEqual(['touchmove', 'touchend'])

		rerender(<Frame on />)

		expect(touchTypes(add)).toEqual(['touchmove', 'touchend', 'touchmove', 'touchend'])
	})

	it('adds no listener to a page with no loupe', () => {
		const add = vi.spyOn(HTMLElement.prototype, 'addEventListener')

		render(<Frame on={false} />)

		expect(touchTypes(add)).toEqual([])
	})
})
