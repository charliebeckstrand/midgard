import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { PanelSide } from '../../hooks/use-panel-resize'
import { panelAxis, usePanelResize } from '../../hooks/use-panel-resize'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { makePointerEvent } from '../helpers'

/** A panel that measures `height` px on each axis. jsdom lays nothing out. */
function makePanel(height = 300): HTMLDivElement {
	const panel = document.createElement('div')

	Object.defineProperty(panel, 'getBoundingClientRect', {
		value: () => DOMRect.fromRect({ width: height, height }),
	})

	return panel
}

/**
 * A window pointer event at `at` px on each axis, stamped at `t` ms, from pointer
 * `pointerId`. Pointer 1 is the one that {@link press} puts down. The constructor
 * takes no time stamp.
 */
function windowPointer(type: string, at: number, t: number, pointerId = 1): PointerEvent {
	const event = new PointerEvent(type, { clientX: at, clientY: at, pointerId })

	Object.defineProperty(event, 'timeStamp', { value: t })

	return event
}

/** Renders the gesture for `side`. By default, no floor and no ceiling are in reach. */
function renderResize(
	side: PanelSide = 'bottom',
	floor: (panel: HTMLElement, size: number) => number = () => 0,
	ceiling = 10_000,
) {
	const getFloor = vi.fn(floor)

	const hook = renderHook(
		({ open }) => usePanelResize({ side, open, getFloor, getCeiling: () => ceiling }),
		{ initialProps: { open: true } },
	)

	return { ...hook, getFloor }
}

/** Renders the gesture and gives it a panel. */
function renderAttached(
	side: PanelSide = 'bottom',
	floor?: (panel: HTMLElement, size: number) => number,
	ceiling?: number,
) {
	const rendered = renderResize(side, floor, ceiling)

	const panel = makePanel()

	act(() => rendered.result.current.ref(panel))

	// The splitter reports the bounds, so the mount measures the floor once. The
	// tests count the measures of a gesture.
	rendered.getFloor.mockClear()

	return { ...rendered, panel }
}

/** Presses the grip at 400 px on each axis. */
function press(result: ReturnType<typeof renderResize>['result']) {
	act(() => {
		result.current.handleProps.onPointerDown(
			makePointerEvent({ pointerType: 'touch', clientX: 400, clientY: 400, timeStamp: 0 }),
		)
	})
}

describe('usePanelResize', () => {
	describe('pointer', () => {
		it.each([
			['a secondary mouse button', { button: 2 }],
			['a macOS Ctrl-click', { ctrlKey: true }],
		])('ignores a press of %s', (_name, init) => {
			const { result, getFloor } = renderAttached()

			act(() => {
				result.current.handleProps.onPointerDown(
					makePointerEvent({ pointerType: 'mouse', clientY: 400, ...init }),
				)
			})

			expect(result.current.resizing).toBe(false)

			expect(getFloor).not.toHaveBeenCalled()
		})

		// A box can state a height past the ceiling, such as one of a short window.
		it('keeps the size of a panel over its ceiling on a press', () => {
			const { result } = renderAttached('bottom', undefined, 200)

			press(result)

			expect(result.current.size).toBe(300)
		})

		it('ignores a press before the panel mounts', () => {
			const { result, getFloor } = renderResize()

			act(() => {
				result.current.handleProps.onPointerDown(makePointerEvent({ pointerType: 'touch' }))
			})

			expect(result.current.resizing).toBe(false)

			expect(getFloor).not.toHaveBeenCalled()
		})

		it('keeps the bounds of the first press when a second pointer lands mid-gesture', () => {
			const { result, getFloor } = renderAttached()

			press(result)

			act(() => {
				result.current.handleProps.onPointerDown(
					makePointerEvent({ pointerType: 'touch', clientY: 100, timeStamp: 10 }),
				)
			})

			expect(getFloor).toHaveBeenCalledOnce()

			// The second press did not move the start, so a release 50px up grows the panel by 50px.
			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 350, 1000))
			})

			expect(result.current.size).toBe(350)
		})

		it.each<[PanelSide, string]>([
			['bottom', 'pointermove'],
			['bottom', 'pointerup'],
			['bottom', 'pointercancel'],
			['right', 'pointermove'],
			['right', 'pointerup'],
			['right', 'pointercancel'],
		])(
			'follows only the pointer that pressed a %s grip, not a %s from a second finger',
			(side, type) => {
				const { result, panel } = renderAttached(side)

				press(result)

				act(() => {
					window.dispatchEvent(windowPointer('pointermove', 350, 100))

					window.dispatchEvent(windowPointer(type, 100, 200, 2))
				})

				expect(panel.style[panelAxis(side)]).toBe('350px')

				expect(result.current.resizing).toBe(true)

				act(() => {
					window.dispatchEvent(windowPointer('pointerup', 350, 300))
				})

				expect(result.current.size).toBe(350)

				expect(result.current.resizing).toBe(false)
			},
		)

		it.each<[PanelSide, number]>([
			// A bottom panel grows as the pointer goes up, and a right panel as it goes left.
			['bottom', 350],
			['top', 450],
			['right', 350],
			['left', 450],
		])('grows a %s panel away from its edge, and keeps the size of the release', (side, to) => {
			const { result, panel } = renderAttached(side)

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', to, 500))
			})

			expect(panel.style[panelAxis(side)]).toBe('350px')

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', to, 1000))
			})

			expect(result.current.size).toBe(350)

			expect(result.current.resizing).toBe(false)
		})

		it.each<[PanelSide, number]>([
			['bottom', 1],
			['top', -1],
		])('stops a %s panel at its floor on a fast drag toward its edge', (side, toward) => {
			// A drag that once threw the panel away now only resizes it.
			const { result, panel } = renderAttached(side, (_panel, size) => size - 50)

			press(result)

			// 300 px in 10 ms, far past the old swipe speed.
			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 400 + toward * 100, 100))

				window.dispatchEvent(windowPointer('pointerup', 400 + toward * 300, 110))
			})

			expect(panel.style.height).toBe('250px')

			expect(panel.style.translate).toBe('')

			expect(result.current.size).toBe(250)
		})

		it('turns off text selection on the page while a touch holds the grip', () => {
			// On iOS, a finger that rests on the grip before it moves is a long press. The
			// long press selects the nearest text and cancels the pointer.
			const { result } = renderAttached()

			press(result)

			expect(document.documentElement.classList.contains('select-none')).toBe(true)
		})

		it('ends a touch that the browser abandons at its last touchend, so the next press resizes', () => {
			// WebKit on iOS 27 sends no `pointerup` and no `pointercancel` for a touch
			// that becomes a native gesture. An example is the drag of the caret of a
			// focused field near the grip. The touch events still come.

			const { result, panel } = renderAttached()

			// The press comes from the page, so the window sees it.
			document.body.append(panel)

			onTestFinished(() => panel.remove())

			act(() => {
				panel.dispatchEvent(
					new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', bubbles: true }),
				)
			})

			press(result)

			expect(result.current.resizing).toBe(true)

			// The lift leaves no touch on the screen.
			act(() => {
				window.dispatchEvent(new TouchEvent('touchend'))
			})

			expect(result.current.resizing).toBe(false)

			expect(result.current.size).toBeNull()

			press(result)

			expect(result.current.resizing).toBe(true)
		})

		it('puts back the state before the press when the browser cancels the pointer', () => {
			// The browser cancels the touch when it takes it for a scroll. Chromium gives
			// the cancel the coordinates 0, 0.
			const { result, panel } = renderAttached()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 380, 500))
			})

			expect(panel.style.height).toBe('320px')

			act(() => {
				window.dispatchEvent(windowPointer('pointercancel', 0, 600))
			})

			// The panel goes back to the size that the render of the press wrote, so the
			// render of the owner diffs from it and takes it off.
			expect(panel.style.height).toBe('300px')

			expect(result.current.size).toBeNull()

			expect(result.current.resizing).toBe(false)
		})

		it.each<[string, 'mouse' | 'touch', () => boolean]>([
			[
				'Escape',
				'touch',
				() =>
					window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })),
			],
			[
				'the context menu of a mouse',
				'mouse',
				() => window.dispatchEvent(new MouseEvent('contextmenu')),
			],
		])(
			'puts back the state before the press on %s, and lets Escape go after the gesture ends',
			(_name, pointerType, cancel) => {
				const { result, panel } = renderAttached()

				act(() => {
					result.current.handleProps.onPointerDown(
						makePointerEvent({
							pointerType,
							clientX: 400,
							clientY: 400,
							timeStamp: 0,
						}),
					)
				})

				act(() => {
					window.dispatchEvent(windowPointer('pointermove', 380, 100))
				})

				expect(panel.style.height).toBe('320px')

				act(() => {
					cancel()
				})

				expect(panel.style.height).toBe('300px')

				expect(result.current.size).toBeNull()

				expect(result.current.resizing).toBe(false)

				// The release of the gesture gave Escape back to the page.
				expect(
					window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })),
				).toBe(true)
			},
		)

		it('takes a touch that travels less than the tap threshold for a tap', () => {
			const { result } = renderAttached()

			// The press is a touch at 400 px.
			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 400 - TOUCH_TAP_THRESHOLD, 100))
			})

			expect(result.current.moved).toBe(false)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 400 - TOUCH_TAP_THRESHOLD, 200))
			})

			expect(result.current.size).toBeNull()
		})

		it('commits a drag that ends back inside the tap threshold', () => {
			const { result } = renderAttached()

			// The press is a touch at 400 px. The drag leaves the threshold, so the
			// press is not a tap when it comes back.
			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 340, 100))
			})

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 394, 100))
			})

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 394, 100))
			})

			expect(result.current.size).not.toBeNull()
		})

		it('keeps the variant size after a click', () => {
			const { result } = renderAttached()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 400, 100))
			})

			expect(result.current.size).toBeNull()
		})

		it('keeps the size of an earlier drag after a click', () => {
			const { result, panel } = renderAttached()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 300, 100))
			})

			expect(result.current.size).toBe(400)

			// The panel measures 300px in jsdom, so the second press starts at 300px.
			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 400, 200))
			})

			expect(panel.style.height).toBe('400px')

			expect(result.current.size).toBe(400)
		})

		it('ends a gesture that the close interrupts, so the late release sets no size', () => {
			const { result, rerender } = renderAttached()

			press(result)

			rerender({ open: false })

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 300, 1000))
			})

			expect(result.current.resizing).toBe(false)

			expect(result.current.size).toBeNull()
		})

		it('marks the gesture as moved only once its pointer changes the size, until the release', () => {
			const { result } = renderAttached()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 400, 100))
			})

			expect(result.current.moved).toBe(false)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 350, 200))
			})

			expect(result.current.moved).toBe(true)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 350, 300))
			})

			expect(result.current.moved).toBe(false)
		})

		it('forgets a size on reset, and ends a gesture in flight, so the late release sets no size', () => {
			const { result } = renderAttached()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 300, 1000))
			})

			expect(result.current.size).toBe(400)

			press(result)

			act(() => result.current.reset())

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 300, 2000))
			})

			expect(result.current.resizing).toBe(false)

			expect(result.current.size).toBeNull()

			expect(result.current.atCeiling).toBe(false)
		})
	})

	describe('splitter', () => {
		/** Steps the panel to `share` percent of the screen, as a key on the splitter does. */
		function step(result: ReturnType<typeof renderResize>['result'], share: number) {
			act(() => result.current.splitterProps.onValueChange(share))
		}

		// A side is physical, so a sheet on the right grows to the left in each layout.
		it.each<[PanelSide, string]>([
			['bottom', 'start'],
			['top', 'end'],
			['right', 'left'],
			['left', 'right'],
		])('grows a panel on the %s toward the %s', (side, grows) => {
			const { result } = renderAttached(side)

			expect(result.current.splitterProps.grows).toBe(grows)
		})

		it('steps the panel by the change of the share, as a part of the screen', () => {
			const { result } = renderAttached('bottom')

			step(result, result.current.splitterProps.value + 10)

			expect(result.current.size).toBeCloseTo(300 + window.innerHeight / 10)
		})

		// The splitter clamps into the shares of the floor and the ceiling, so Home and
		// End need the exact bounds.
		it('reports the shares of the floor and the ceiling as the range', () => {
			const { result } = renderAttached('bottom', () => 120)

			const { min, max } = result.current.splitterProps

			expect(min).toBeCloseTo((120 / window.innerHeight) * 100)

			// The ceiling of the test, 10,000 px, is past the screen.
			expect(max).toBeCloseTo((10_000 / window.innerHeight) * 100)

			step(result, min)

			expect(result.current.size).toBeCloseTo(120)
		})

		it('widens the range to hold a panel larger than the ceiling', () => {
			const { result } = renderAttached('bottom', undefined, 200)

			const { value, max } = result.current.splitterProps

			expect(value).toBeCloseTo((300 / window.innerHeight) * 100)

			expect(max).toBe(value)
		})

		// A held arrow reads no layout for the size after the first press.
		it('gives the floor the committed size of the last key step, not the box', () => {
			const { result, getFloor } = renderAttached('bottom')

			step(result, (400 / window.innerHeight) * 100)

			step(result, (500 / window.innerHeight) * 100)

			expect(result.current.size).toBeCloseTo(500)

			expect(getFloor.mock.lastCall?.[1]).toBeCloseTo(400)
		})

		// A panel wider than the screen covers more than all of it. A share clamped to
		// 100 stopped the splitter from growing it again after a step.
		it('steps a panel that covers more than the screen', () => {
			const { result } = renderAttached('bottom')

			const { value } = result.current.splitterProps

			step(result, value - 10)

			step(result, result.current.splitterProps.value + 10)

			expect(result.current.size).toBeCloseTo(300)
		})

		// A `fit` panel grows with content that loads after the open. The share follows
		// the box, so a key steps from the size on screen, and Home reaches the floor.
		it('steps from the size that the box has now, after a change without a gesture', () => {
			const rendered = renderResize('bottom', () => 120)

			let height = 100

			const panel = document.createElement('div')

			Object.defineProperty(panel, 'getBoundingClientRect', {
				value: () => DOMRect.fromRect({ width: height, height }),
			})

			act(() => rendered.result.current.ref(panel))

			height = 500

			act(() => {
				window.dispatchEvent(new Event('resize'))
			})

			expect(rendered.result.current.splitterProps.value).toBeCloseTo(
				(500 / window.innerHeight) * 100,
			)

			step(rendered.result, 0)

			expect(rendered.result.current.size).toBe(120)
		})

		// A key step that eased would leave the next step measuring a box still on its
		// way, and the drawer floor then fell below the chrome. A key step lands at once
		// instead, until a press of the pointer or a close.
		it('suspends the size transition after a key step, until the next press', () => {
			const { result, rerender } = renderAttached('bottom')

			step(result, 50)

			expect(result.current.resizing).toBe(true)

			expect(result.current.handleProps['data-dragging']).toBeUndefined()

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 400, 1000))
			})

			expect(result.current.resizing).toBe(false)

			step(result, 50)

			rerender({ open: false })

			expect(result.current.resizing).toBe(false)
		})

		// The pointer owns the size until it lets go. An arrow mid-drag committed a
		// size under the pointer and turned the gesture into a key step.
		it('sizes nothing from a key while a pointer drags', () => {
			const { result } = renderAttached('bottom')

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 350, 100))
			})

			const dragged = result.current.size

			step(result, 90)

			expect(result.current.size).toBe(dragged)

			expect(result.current.handleProps['data-dragging']).toBe('')
		})

		// A pointer drag commits the share on release, so the drag frames render nothing.
		it('keeps the share while a pointer drags, and takes it on release', () => {
			const rendered = renderResize('bottom')

			const panel = document.createElement('div')

			Object.defineProperty(panel, 'getBoundingClientRect', {
				value: () => {
					const height = Number.parseFloat(panel.style.height) || 300

					return DOMRect.fromRect({ width: height, height })
				},
			})

			act(() => rendered.result.current.ref(panel))

			const { result } = rendered

			const before = result.current.splitterProps.value

			press(result)

			act(() => {
				window.dispatchEvent(windowPointer('pointermove', 350, 100))
			})

			act(() => {
				window.dispatchEvent(new Event('resize'))
			})

			expect(result.current.splitterProps.value).toBe(before)

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 350, 1000))
			})

			expect(result.current.splitterProps.value).toBeCloseTo((350 / window.innerHeight) * 100)
		})

		it('sizes nothing from a key before the panel mounts', () => {
			const { result } = renderResize('bottom')

			step(result, 90)

			expect(result.current.size).toBeNull()
		})
	})

	// A handle that keeps the pan of the other axis resizes only for a finger that
	// moves along its axis. A swipe along the other axis is the scroll of the page,
	// so the panel stays as it was.
	describe('a handle that keeps a pan', () => {
		const move = (x: number, y: number) =>
			window.dispatchEvent(
				new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: 1 }),
			)

		it('resizes only when the finger moves along the axis', () => {
			const { result } = renderHook(() =>
				usePanelResize({
					side: 'bottom',
					open: true,
					getFloor: () => 0,
					getCeiling: () => 10_000,
					pans: true,
				}),
			)

			const panel = makePanel()

			act(() => result.current.ref(panel))

			press(result)

			act(() => move(404, 398))

			expect(panel.style.height).toBe('')

			act(() => move(440, 390))

			expect(result.current.resizing).toBe(false)

			expect(panel.style.height).toBe('300px')

			act(() => move(440, 300))

			expect(panel.style.height).toBe('300px')

			press(result)

			act(() => move(404, 350))

			expect(panel.style.height).toBe('350px')

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 350, 1000))
			})

			expect(result.current.size).toBe(350)
		})

		it('puts back the size when a pen lifts from a press that did not drag', () => {
			const { result } = renderHook(() =>
				usePanelResize({
					side: 'bottom',
					open: true,
					getFloor: () => 0,
					getCeiling: () => 10_000,
					pans: true,
				}),
			)

			act(() => result.current.ref(makePanel()))

			act(() => {
				result.current.handleProps.onPointerDown(
					makePointerEvent({ pointerType: 'pen', clientX: 400, clientY: 400 }),
				)
			})

			// A pen moves a px or two while it taps.
			act(() => move(400, 398))

			act(() => {
				window.dispatchEvent(windowPointer('pointerup', 398, 100))
			})

			expect(result.current.size).toBeNull()
		})
	})
})
