import { act, renderHook } from '@testing-library/react'
import { describe, expect, vi } from 'vitest'
import { defaultRelativePresets } from '../../components/date-picker/date-picker-relative-utilities'
import { useDatePickerRelativeState } from '../../components/date-picker/use-date-picker-relative-state'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { attach, makeKeyEvent } from '../helpers'
import { it } from '../helpers/fake-clock'

const [today, yesterday] = defaultRelativePresets(intlEn)

if (!today || !yesterday) throw new Error('The default presets changed.')

const Jan1 = new Date(2025, 0, 1)

const Jan31 = new Date(2025, 0, 31)

// The time of the cases that resolve a preset. The hook reads the clock when it
// mounts, and the case resolves the preset again to check the value. On the
// real clock, a midnight between the two reads gives two different days.
const NOW = new Date(2025, 0, 15, 12)

// A list surface with two preset rows and the custom row, on the body so that
// `focus()` moves `document.activeElement`.
function listSurface() {
	const list = attach(document.createElement('div'))

	list.innerHTML =
		'<button data-relative-preset>A</button><button data-relative-preset>B</button><button data-relative-custom>Custom</button>'

	return { list, cells: Array.from(list.querySelectorAll('button')) }
}

describe('useDatePickerRelativeState', () => {
	describe('readOnly', () => {
		// A controlled `open` shows the preset list past the open gate, so each
		// writer must refuse the value on its own.
		it('blocks every value write while the popover is open', () => {
			const onChange = vi.fn()

			const { result } = renderHook(() =>
				useDatePickerRelativeState({
					relative: { multiple: true },
					readOnly: true,
					open: true,
					value: [today.resolve(new Date())],
					onValueChange: onChange,
				}),
			)

			act(() => result.current.togglePreset(yesterday))

			act(() => result.current.togglePreset(today))

			act(() => result.current.custom.onStartChange(new Date(2025, 0, 1)))

			act(() => result.current.custom.onEndChange(new Date(2025, 0, 31)))

			act(() => result.current.onClear())

			expect(onChange).not.toHaveBeenCalled()

			expect(result.current.custom.start).toBeNull()

			expect(result.current.readOnly).toBe(true)
		})
	})

	describe('multiple presets', () => {
		it('removes a selected preset on a second toggle and keeps the others', ({ clock }) => {
			clock.set(NOW)

			const onChange = vi.fn()

			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: { multiple: true }, onValueChange: onChange }),
			)

			act(() => result.current.togglePreset(today))

			act(() => result.current.togglePreset(yesterday))

			expect(result.current.selectedIds).toEqual(new Set(['today', 'yesterday']))

			act(() => result.current.togglePreset(today))

			expect(result.current.selectedIds).toEqual(new Set(['yesterday']))

			expect(onChange).toHaveBeenLastCalledWith([yesterday.resolve(NOW)])
		})

		it('replaces a committed custom range with the toggled preset', ({ clock }) => {
			clock.set(NOW)

			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: { multiple: true } }),
			)

			act(() => result.current.enterCustom())

			act(() => result.current.custom.onStartChange(Jan1))

			act(() => result.current.custom.onEndChange(Jan31))

			expect(result.current.customActive).toBe(true)

			act(() => result.current.togglePreset(today))

			expect(result.current.customActive).toBe(false)

			expect(result.current.selectedIds).toEqual(new Set(['today']))

			expect(result.current.value).toEqual([today.resolve(NOW)])
		})
	})

	describe('custom range', () => {
		it('commits the span in order when End is earlier than Start', () => {
			const onChange = vi.fn()

			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: true, onValueChange: onChange }),
			)

			act(() => result.current.enterCustom())

			act(() => result.current.custom.onStartChange(Jan31))

			act(() => result.current.custom.onEndChange(Jan1))

			expect(onChange).toHaveBeenCalledWith([{ from: Jan1, to: Jan31 }])
		})

		it('keeps the committed span until the inputs are empty', () => {
			const onChange = vi.fn()

			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: true, onValueChange: onChange }),
			)

			act(() => result.current.enterCustom())

			act(() => result.current.custom.onStartChange(Jan1))

			act(() => result.current.custom.onEndChange(Jan31))

			act(() => result.current.custom.onStartChange(null))

			expect(result.current.custom).toMatchObject({ start: null, end: Jan31 })

			expect(onChange).toHaveBeenCalledTimes(1)

			expect(result.current.value).toEqual([{ from: Jan1, to: Jan31 }])

			// A draft that is not complete gives no Clear in custom mode.
			expect(result.current.footer.footerButtons).toEqual([])

			// A half-typed field also gives `null`, so two empty dates clear nothing.
			act(() => result.current.custom.onEndChange(null))

			expect(result.current.custom).toMatchObject({ start: null, end: null })

			expect(result.current.value).toEqual([{ from: Jan1, to: Jan31 }])

			act(() => result.current.custom.onEmptied())

			expect(result.current.value ?? null).toBeNull()
		})

		it('fills the inputs from the committed custom span when custom mode opens', () => {
			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: true, defaultValue: [{ from: Jan1, to: Jan31 }] }),
			)

			act(() => result.current.enterCustom())

			expect(result.current.custom).toMatchObject({ start: Jan1, end: Jan31 })
		})

		it('reopens to the list with an empty draft, and holds the draft while it closes', () => {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			act(() => result.current.onOpenChange(true))

			act(() => result.current.enterCustom())

			act(() => result.current.custom.onStartChange(Jan1))

			act(() => result.current.onOpenChange(false))

			// The content stays as it was through the exit, so it does not jump.
			expect(result.current.mode).toBe('custom')

			act(() => result.current.onOpenChange(true))

			expect(result.current.mode).toBe('list')

			expect(result.current.custom.start).toBeNull()
		})
	})

	// Two presets that resolve to one span, as "This month" and "This quarter" do
	// in the first month of a quarter.
	describe('twin presets', () => {
		const span = { from: Jan1, to: Jan31 }

		const presets = [
			{ id: 'a', label: 'A', resolve: () => span },
			{ id: 'b', label: 'B', resolve: () => span },
		]

		it('keeps the selected twin when a read-only picker refuses a toggle', () => {
			const { result } = renderHook(() =>
				useDatePickerRelativeState({
					relative: { presets },
					readOnly: true,
					open: true,
					value: [span],
				}),
			)

			const [, b] = presets

			if (!b) throw new Error('No preset b.')

			act(() => result.current.togglePreset(b))

			expect(result.current.selectedIds).toEqual(new Set(['a']))
		})

		it('forgets a twin that was toggled off, so a later value matches the first twin', () => {
			const { result, rerender } = renderHook(
				(value: (typeof span)[] | undefined) =>
					useDatePickerRelativeState({ relative: { presets }, value }),
				{ initialProps: undefined },
			)

			const [, b] = presets

			if (!b) throw new Error('No preset b.')

			// The parent commits each toggle: b on, then b off.
			act(() => result.current.togglePreset(b))

			rerender([span])

			act(() => result.current.togglePreset(b))

			rerender(undefined)

			// A later value with the same span, such as from a shared link.
			rerender([span])

			expect(result.current.selectedIds).toEqual(new Set(['a']))
		})
	})

	describe('open and close', () => {
		// B02-C09: the parent opens a controlled picker without `openPicker`, so
		// the open transition itself must re-stamp `now`.
		it('re-stamps the relative anchor when a controlled `open` turns on', async ({ clock }) => {
			clock.set(new Date(2025, 0, 1, 23, 0))

			const value = [today.resolve(new Date(2025, 0, 2))]

			const { result, rerender } = renderHook(
				({ open }) => useDatePickerRelativeState({ relative: true, open, value }),
				{ initialProps: { open: false } },
			)

			expect(result.current.selectedIds.has(today.id)).toBe(false)

			clock.set(new Date(2025, 0, 2, 9, 0))

			rerender({ open: true })

			expect(result.current.selectedIds.has(today.id)).toBe(true)
		})

		// K2-C07: a closed picker left open past midnight still names the span
		// of the day before as "Today".
		it('moves the relative anchor at local midnight while closed', async ({ clock }) => {
			clock.set(new Date(2025, 0, 1, 23, 0))

			const value = [today.resolve(new Date(2025, 0, 1))]

			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true, value }))

			expect(result.current.selectedIds).toEqual(new Set([today.id]))

			await clock.advance(2 * 60 * 60 * 1000)

			expect(result.current.selectedIds).toEqual(new Set([yesterday.id]))
		})

		it('keeps the relative anchor across midnight while open', async ({ clock }) => {
			clock.set(new Date(2025, 0, 1, 23, 0))

			const value = [today.resolve(new Date(2025, 0, 1))]

			const { result, rerender } = renderHook(
				({ open }) => useDatePickerRelativeState({ relative: true, open, value }),
				{ initialProps: { open: true } },
			)

			await clock.advance(2 * 60 * 60 * 1000)

			expect(result.current.selectedIds).toEqual(new Set([today.id]))

			rerender({ open: false })

			expect(result.current.selectedIds).toEqual(new Set([yesterday.id]))
		})

		it('closes on onOpenChange(false)', () => {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			act(() => result.current.onOpenChange(true))

			expect(result.current.open).toBe(true)

			act(() => result.current.onOpenChange(false))

			expect(result.current.open).toBe(false)
		})

		it('opens on ArrowUp from the closed trigger', () => {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			const event = makeKeyEvent<HTMLElement>('ArrowUp')

			act(() => result.current.onTriggerKeyDown(event))

			expect(result.current.open).toBe(true)

			expect(event.defaultPrevented).toBe(true)
		})

		it('leaves Enter on the closed trigger to the native button click', () => {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			const event = makeKeyEvent<HTMLElement>('Enter')

			act(() => result.current.onTriggerKeyDown(event))

			expect(result.current.open).toBe(false)

			expect(event.defaultPrevented).toBe(false)
		})

		// A disabled trigger is natively disabled, so it gets no key event.
		it('ignores trigger keys while open', () => {
			const { result } = renderHook(() =>
				useDatePickerRelativeState({ relative: true, open: true }),
			)

			const event = makeKeyEvent<HTMLElement>('ArrowDown')

			act(() => result.current.onTriggerKeyDown(event))

			expect(event.defaultPrevented).toBe(false)
		})
	})

	describe('list keyboard', () => {
		function press(key: string, list: HTMLElement, target: HTMLElement) {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			const handler = result.current.onContentKeyDown

			if (!handler) throw new Error('The list mode has no key handler.')

			const event = makeKeyEvent<HTMLElement>(key, { currentTarget: list, target })

			handler(event)

			return event
		}

		// `from` is the index of the row with focus, or `null` when the list has the focus.
		it.for<{ name: string; key: string; from: number | null; to: number }>([
			{ name: 'moves focus to the next row on ArrowDown', key: 'ArrowDown', from: 0, to: 1 },
			{
				name: 'wraps from the last row to the first on ArrowDown',
				key: 'ArrowDown',
				from: 2,
				to: 0,
			},
			{ name: 'wraps from the first row to the last on ArrowUp', key: 'ArrowUp', from: 0, to: 2 },
			{
				name: 'enters at the last row on ArrowUp when no row has focus',
				key: 'ArrowUp',
				from: null,
				to: 2,
			},
			{ name: 'jumps to the first row on Home', key: 'Home', from: 2, to: 0 },
			{ name: 'jumps to the last row on End', key: 'End', from: 0, to: 2 },
		])('$name', ({ key, from, to }) => {
			const { list, cells } = listSurface()

			press(key, list, from === null ? list : (cells[from] as HTMLElement))

			expect(document.activeElement).toBe(cells[to])
		})

		it('ignores keys that do not navigate, and a list with no rows', () => {
			const { list, cells } = listSurface()

			expect(press('a', list, cells[0] as HTMLElement).defaultPrevented).toBe(false)

			const empty = attach(document.createElement('div'))

			expect(press('ArrowDown', empty, empty).defaultPrevented).toBe(false)
		})

		// B02-C10: the list is a two-column grid that fills column-major, so the
		// horizontal arrows move between the columns on one row.
		it('moves between the two columns on ArrowLeft and ArrowRight', () => {
			const list = attach(document.createElement('div'))

			// Six presets and the custom row: four rows, with 0-3 in the first column.
			list.innerHTML = `${'<button data-relative-preset></button>'.repeat(6)}<button data-relative-custom></button>`

			const cells = Array.from(list.querySelectorAll('button'))

			press('ArrowRight', list, cells[1] as HTMLElement)

			expect(document.activeElement).toBe(cells[5])

			press('ArrowLeft', list, cells[5] as HTMLElement)

			expect(document.activeElement).toBe(cells[1])

			// The last row has no second cell, so the arrow takes the last cell.
			press('ArrowRight', list, cells[3] as HTMLElement)

			expect(document.activeElement).toBe(cells[6])

			// An arrow toward the outer edge keeps focus on its cell.
			press('ArrowRight', list, cells[4] as HTMLElement)

			expect(document.activeElement).toBe(cells[4])

			press('ArrowLeft', list, cells[0] as HTMLElement)

			expect(document.activeElement).toBe(cells[0])
		})

		it('has no key handler in custom mode', () => {
			const { result } = renderHook(() => useDatePickerRelativeState({ relative: true }))

			act(() => result.current.enterCustom())

			expect(result.current.onContentKeyDown).toBeUndefined()
		})
	})
})
