import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLightboxZoom } from '../../components/lightbox/use-lightbox-zoom'
import { attach, stubMatchMedia } from '../helpers'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * A 400 × 300 stage whose center slot holds a photo of the same size, and the
 * zoom of the hook over it. Reduced motion makes each zoom land at once.
 */
function setup() {
	stubMatchMedia((query) => query.includes('reduce'))

	const stage = attach(document.createElement('div'))

	const track = document.createElement('div')

	const slot = document.createElement('div')

	const photo = document.createElement('img')

	slot.dataset.offset = '0'

	slot.append(photo)

	track.append(slot)

	stage.append(track)

	track.getBoundingClientRect = () => DOMRect.fromRect({ width: 400, height: 300 })

	Object.defineProperties(photo, {
		offsetWidth: { value: 400, configurable: true },
		offsetHeight: { value: 300, configurable: true },
	})

	const observers = stubResizeObserver()

	const { result } = renderHook(() => useLightboxZoom({ current: track }))

	/** The scale that the photo paints, or `null` for no transform. */
	const scale = () => {
		const match = /scale\(([\d.]+)\)/.exec(photo.style.transform)

		return match ? Number(match[1]) : null
	}

	/**
	 * Gives the stage a new width, and centers the photo in it at `width` ×
	 * `height`, as a resize does.
	 */
	const resize = (stageWidth: number, width: number, height: number) => {
		track.getBoundingClientRect = () => DOMRect.fromRect({ width: stageWidth, height: 300 })

		Object.defineProperties(photo, {
			offsetLeft: { value: (stageWidth - width) / 2, configurable: true },
			offsetWidth: { value: width, configurable: true },
			offsetHeight: { value: height, configurable: true },
		})

		for (const observer of observers) observer.callback([], observer as never)
	}

	return { zoom: result.current, photo, scale, resize }
}

const at = (x: number, y = 150) => ({ x, y })

describe('useLightboxZoom', () => {
	it('zooms by a factor from the scale of the last zoom, up to the largest scale', () => {
		const { zoom, scale } = setup()

		act(() => zoom.zoomBy(2))

		expect(scale()).toBe(2)

		act(() => zoom.zoomBy(2))

		expect(scale()).toBe(4)

		act(() => zoom.zoomBy(2))

		expect(scale()).toBe(4)
	})

	it('scales a second pinch from the scale of its hold', () => {
		const { zoom, scale } = setup()

		act(() => {
			zoom.hold()

			zoom.pinch([at(150), at(250)], [at(100), at(300)])

			zoom.release()
		})

		expect(scale()).toBe(2)

		act(() => {
			zoom.hold()

			zoom.pinch([at(150), at(250)], [at(125), at(275)])
		})

		expect(scale()).toBe(3)
	})

	it('ignores a pinch that starts with both fingers at one point', () => {
		const { zoom, photo } = setup()

		act(() => {
			zoom.hold()

			zoom.pinch([at(200), at(200)], [at(100), at(300)])
		})

		expect(photo.style.transform).toBe('')
	})

	it('drops the hold at a reset, so a later pan moves nothing', () => {
		const { zoom, photo } = setup()

		act(() => {
			zoom.zoomBy(2)

			zoom.hold()

			zoom.pan(20, 0)

			zoom.reset()

			zoom.pan(20, 0)
		})

		expect(photo.style.transform).toBe('none')
	})

	it('keeps a zoomed photo over the stage when the stage changes size', () => {
		const { zoom, photo, resize } = setup()

		act(() => {
			zoom.zoomBy(2)

			zoom.move(200, 0)
		})

		expect(photo.style.transform).toBe('translate(0px, -150px) scale(2)')

		// The photo at rest starts 100px from the edge, so its left edge must move back to 0.
		act(() => resize(600, 400, 300))

		expect(photo.style.transform).toBe('translate(-100px, -150px) scale(2)')
	})

	it('goes on with a pan from the layout after a resize', () => {
		const { zoom, photo, resize } = setup()

		act(() => {
			zoom.zoomBy(2)

			zoom.hold()

			zoom.pan(200, 0)

			resize(600, 400, 300)

			zoom.pan(300, 0)
		})

		// The pan goes 60px past the new limit, because it gets heavier there.
		expect(photo.style.transform).toBe('translate(-40px, -150px) scale(2)')

		act(() => zoom.release())

		expect(photo.style.transform).toBe('translate(-100px, -150px) scale(2)')
	})

	it('leaves a photo at rest alone when the stage changes size', () => {
		const { photo, resize } = setup()

		act(() => resize(600, 400, 300))

		expect(photo.style.transform).toBe('')
	})

	it.each([
		[true, 'none'],
		[false, 'translate(-200px, -150px) scale(2)'],
	])('writes the rest transform at a clear only with paint (%s)', (paint, transform) => {
		const { zoom, photo } = setup()

		act(() => {
			zoom.zoomBy(2)

			zoom.clear(paint)
		})

		expect(photo.style.transform).toBe(transform)
	})
})
