import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DragCursor } from '../../hooks/use-drag-cursor'
import { holdDragCursor, useDragCursor, useDragCursorHold } from '../../hooks/use-drag-cursor'
import { NO_CURSOR_QUERY } from '../../utilities/media-query'
import { stubMatchMedia } from '../helpers'

const rule = () => document.head.querySelector<HTMLStyleElement>('style[data-drag-cursor]')

describe('useDragCursor', () => {
	it.each([
		['injects a global grabbing rule while active', undefined, 'grabbing'],
		['holds the cursor that the drag names', 'col-resize', 'col-resize'],
	] as const)('%s', (_name, cursor, expected) => {
		renderHook(() => useDragCursor(true, cursor))

		expect(rule()?.textContent).toBe(`*{cursor:${expected} !important}`)
	})

	it('holds a new cursor that the drag names while it is live', () => {
		const { rerender } = renderHook(({ cursor }) => useDragCursor(true, cursor), {
			initialProps: { cursor: 'grabbing' as DragCursor },
		})

		rerender({ cursor: 'col-resize' })

		expect(rule()?.textContent).toBe('*{cursor:col-resize !important}')
	})

	it('injects nothing when inactive', () => {
		renderHook(() => useDragCursor(false))

		expect(rule()).toBeNull()
	})

	it('keeps the rule while nested drags overlap', () => {
		const outer = renderHook(() => useDragCursor(true))

		const inner = renderHook(() => useDragCursor(true))

		inner.unmount()

		expect(rule()).not.toBeNull()

		outer.unmount()

		expect(rule()).toBeNull()
	})

	it('removes the rule when active turns false', () => {
		const { rerender } = renderHook(({ active }: { active: boolean }) => useDragCursor(active), {
			initialProps: { active: true },
		})

		expect(rule()).not.toBeNull()

		rerender({ active: false })

		expect(rule()).toBeNull()
	})
})

describe('holdDragCursor', () => {
	it('shows the newest hold and falls back when it releases', () => {
		const releaseOuter = holdDragCursor('grabbing')

		const releaseInner = holdDragCursor('ns-resize')

		expect(rule()?.textContent).toBe('*{cursor:ns-resize !important}')

		releaseInner()

		expect(rule()?.textContent).toBe('*{cursor:grabbing !important}')

		releaseOuter()

		expect(rule()).toBeNull()
	})

	it('releases each hold once', () => {
		const releaseOuter = holdDragCursor()

		const releaseInner = holdDragCursor()

		releaseInner()

		releaseInner()

		expect(rule()).not.toBeNull()

		releaseOuter()

		expect(rule()).toBeNull()
	})
})

describe('useDragCursorHold', () => {
	it('holds between start and end, and ignores a repeated start', () => {
		const { result } = renderHook(() => useDragCursorHold('crosshair'))

		result.current.start()

		result.current.start()

		expect(rule()?.textContent).toBe('*{cursor:crosshair !important}')

		result.current.end()

		expect(rule()).toBeNull()
	})

	it('releases a live hold on unmount', () => {
		const { result, unmount } = renderHook(() => useDragCursorHold())

		result.current.start()

		unmount()

		expect(rule()).toBeNull()
	})

	it('holds nothing on a device that shows no cursor', () => {
		stubMatchMedia((query) => query === NO_CURSOR_QUERY)

		const release = holdDragCursor()

		const { result } = renderHook(() => useDragCursorHold())

		result.current.start()

		expect(rule()).toBeNull()

		release()
	})
})
