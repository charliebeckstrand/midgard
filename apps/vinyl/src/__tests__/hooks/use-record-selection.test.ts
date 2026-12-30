// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useRecordSelection } from '../../hooks/use-record-selection'
import { makeRecord } from '../fixtures'

it('does not read the records while the selection is empty', () => {
	const read = vi.fn(() => 'one')

	const shown = [
		{
			...makeRecord(),
			get id() {
				return read()
			},
		},
	]

	const { result } = renderHook(() => useRecordSelection(shown, '/'))

	act(() => result.current.start())

	expect(read).not.toHaveBeenCalled()
})

it('keeps page order and press order when the list changes', () => {
	const one = makeRecord({ id: 'one' })
	const two = makeRecord({ id: 'two' })
	const three = makeRecord({ id: 'three' })

	const { result, rerender } = renderHook((shown) => useRecordSelection(shown, '/'), {
		initialProps: [one, two, three],
	})

	act(() => result.current.select(['three', 'two', 'one']))

	const updated = { ...three, title: 'New title' }

	rerender([one, updated])

	expect(result.current.records).toEqual([one, updated])

	expect(result.current.picked).toEqual([updated, one])
})
