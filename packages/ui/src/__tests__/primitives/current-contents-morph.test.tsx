import { animateValue } from 'motion'
import type { ReactNode, Ref } from 'react'
import { createRef, use } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CurrentContext } from '../../primitives/current/context'
import { CurrentContent } from '../../primitives/current/current-content'
import { CurrentContents } from '../../primitives/current/current-contents'
import { MotionHeightContext } from '../../primitives/motion/context'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { act, fireEvent, getSlot, renderUI, screen } from '../helpers'
import { stubMatchMedia } from '../helpers/stub-match-media'
import type { ResizeObserverStub } from '../helpers/stub-resize-observer'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * The morph's pin arithmetic, over notifications a browser cannot stage.
 *
 * What the container does against real layout is asserted in
 * `browser/current-morph.test.tsx`: that it tweens rather than snapping, that
 * it rests at `height: auto`, and that a real width-coupled drag passes through
 * with no morph and no React commit. A case below that delivers a resize
 * sequence on demand cannot move there. The same reason keeps the chart
 * frame's equality guard under jsdom. Such a sequence is a height-only
 * frame at a fixed width, then a width-coupled frame arriving mid-morph. A real
 * `ResizeObserver` delivers what layout produces, never what a case asks for. A
 * browser attempt at the interrupt could not observe the pin reliably, so it
 * would have asserted nothing at all.
 *
 * The stub is the subject here, and the pin values are the claim.
 */

/** Stubs an element's `getBoundingClientRect` box (jsdom always reports 0). */
function mockRect(el: Element, box: { width: number; height: number }) {
	Object.defineProperty(el, 'getBoundingClientRect', {
		value: () => ({ ...box, top: 0, left: 0, right: box.width, bottom: box.height }),
		configurable: true,
	})
}

describe('CurrentContents morph pin arithmetic', () => {
	let observers: ResizeObserverStub[]

	beforeEach(() => {
		observers = stubResizeObserver()
	})

	function tree(value: string | null, ref?: Ref<HTMLDivElement>, content: ReactNode = 'Panel A') {
		return (
			<CurrentContext value={{ value, onValueChange: undefined }}>
				<CurrentContents slotPrefix="test" animate="fade" mount="always" ref={ref}>
					<CurrentContent slotPrefix="test" value="a">
						{content}
					</CurrentContent>
					<CurrentContent slotPrefix="test" value="b">
						Panel B
					</CurrentContent>
				</CurrentContents>
			</CurrentContext>
		)
	}

	function mount(value: string, ref?: Ref<HTMLDivElement>) {
		return renderUI(tree(value, ref))
	}

	/** Delivers one observer batch, with an entry of each box for every observed panel. */
	function fire(...boxes: { inline: number; block: number }[]) {
		act(() => {
			for (const observer of observers) {
				const entries = boxes.flatMap((box) =>
					observer.targets.map((target) => ({
						target,
						borderBoxSize: [{ inlineSize: box.inline, blockSize: box.block }],
					})),
				) as unknown as ResizeObserverEntry[]

				observer.callback(entries, observer as unknown as ResizeObserver)
			}
		})
	}

	it('lets a width-coupled change cancel a morph, then morphs cleanly again', () => {
		const { container } = mount('a')

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		fire({ inline: 600, block: 420 })

		expect(contents.style.height).toBe('300px')

		// A drag arrives mid-morph: the morph stands down (the pin stays only
		// until the animation runtime hands the height back to layout).
		fire({ inline: 640, block: 440 })

		// The next height-only change morphs from the container's current box.
		mockRect(contents, { width: 640, height: 320 })

		fire({ inline: 640, block: 500 })

		expect(contents.style.height).toBe('320px')
	})

	it('settles a batch that holds a width change and a later height-only change', () => {
		const { container } = mount('a')

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		// A window drag: the width moves, then the height follows at the new width.
		fire({ inline: 640, block: 300 }, { inline: 640, block: 420 })

		expect(contents.style.height).toBe('')
	})

	it('does not morph under reduced motion', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const { container } = mount('a')

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		fire({ inline: 600, block: 420 })

		expect(contents.style.height).toBe('')
	})

	// Under `mount="active"` the outgoing panel leaves the DOM when its fade-out
	// ends, which is before the height tween ends. The re-scan finds the same
	// target, and a second tween would start the ease again and stall the box.
	it('keeps an in-flight morph when a re-scan finds the same target', async () => {
		const { container } = mount('a')

		const contents = getSlot(container, 'test-contents')

		const panel = getSlot(container, 'test-content')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		fire({ inline: 600, block: 420 })

		expect(contents.style.height).toBe('300px')

		vi.mocked(animateValue).mockClear()

		// The tween is partway, and the current panel still asks for 420px.
		mockRect(contents, { width: 600, height: 360 })

		mockRect(panel, { width: 600, height: 420 })

		// A change to the direct child list makes the hook scan its panels again.
		await act(async () => {
			contents.append(document.createElement('div'))
		})

		expect(animateValue).not.toHaveBeenCalled()
	})

	// The morph hook reads the container through its own ref. A consumer ref
	// must join that ref, not replace it, or the box snaps with no morph at all.
	it('still morphs when a consumer holds a ref to the container', () => {
		const ref = createRef<HTMLDivElement>()

		const { container } = mount('a', ref)

		const contents = getSlot(container, 'test-contents')

		expect(ref.current).toBe(contents)

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		fire({ inline: 600, block: 420 })

		expect(contents.style.height).toBe('300px')
	})

	// A controlled `value={null}` leaves no current panel, so the scan finds an
	// empty set. The next value is still a switch and must morph, not snap open.
	it('morphs to the next panel after a value with no current panel', async () => {
		const { container, rerender } = mount('a')

		vi.mocked(animateValue).mockClear()

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		await act(async () => {
			rerender(tree(null))
		})

		// The collapse to no panel tweens the box from its height to 0.
		expect(animateValue).toHaveBeenCalledWith(expect.objectContaining({ keyframes: [300, 0] }))

		mockRect(contents, { width: 600, height: 0 })

		for (const panel of container.querySelectorAll('[data-slot="test-content"]')) {
			mockRect(panel, { width: 600, height: 420 })
		}

		vi.mocked(animateValue).mockClear()

		await act(async () => {
			rerender(tree('b'))
		})

		// The switch tweens from the collapsed box to the incoming panel.
		expect(animateValue).toHaveBeenCalledWith(expect.objectContaining({ keyframes: [0, 420] }))
	})

	// A `fit` Dialog or Drawer travels to each new height of its content. The
	// morph already moves the height on each frame, so the panel must follow it,
	// not start a travel of its own that chases the morph.
	it('holds a move of the enclosing height host while a morph runs', () => {
		const end = vi.fn()

		const host = { move: vi.fn(() => end) }

		const { container } = renderUI(
			<MotionHeightContext value={host}>{tree('a')}</MotionHeightContext>,
		)

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		vi.mocked(animateValue).mockClear()

		fire({ inline: 600, block: 420 })

		expect(host.move).toHaveBeenCalledTimes(1)

		expect(end).not.toHaveBeenCalled()

		// A second morph replaces the tween in flight, and keeps its move.
		mockRect(contents, { width: 600, height: 360 })

		fire({ inline: 600, block: 480 })

		expect(host.move).toHaveBeenCalledTimes(1)

		// The morph lands.
		act(() => vi.mocked(animateValue).mock.lastCall?.[0]?.onComplete?.())

		expect(end).toHaveBeenCalledTimes(1)

		// A width-coupled change stops the next morph, and ends its move.
		fire({ inline: 600, block: 300 })

		expect(host.move).toHaveBeenCalledTimes(2)

		fire({ inline: 640, block: 320 })

		expect(end).toHaveBeenCalledTimes(2)
	})

	// An accordion that opens in the panel moves the height of the content on each
	// frame. A morph in flight keeps its course, and the box then travels on.
	it('travels on to a content height that a motion changed during the morph', () => {
		let end: (() => void) | undefined

		function Content() {
			const host = use(MotionHeightContext)

			return (
				<button
					type="button"
					onClick={() => {
						end = host?.move()
					}}
				>
					Move
				</button>
			)
		}

		const { container } = renderUI(tree('a', undefined, <Content />))

		const contents = getSlot(container, 'test-contents')

		mockRect(contents, { width: 600, height: 300 })

		fire({ inline: 600, block: 300 })

		vi.mocked(animateValue).mockClear()

		fire({ inline: 600, block: 420 })

		fireEvent.click(screen.getByRole('button', { name: 'Move' }))

		fire({ inline: 600, block: 500 })

		expect(animateValue).toHaveBeenCalledTimes(1)

		// The morph lands at its own target while the content still moves.
		mockRect(contents, { width: 600, height: 420 })

		mockRect(getSlot(container, 'test-content'), { width: 600, height: 520 })

		act(() => vi.mocked(animateValue).mock.lastCall?.[0]?.onComplete?.())

		expect(animateValue).toHaveBeenCalledTimes(2)

		expect(contents.style.height).toBe('420px')

		end?.()
	})
})
