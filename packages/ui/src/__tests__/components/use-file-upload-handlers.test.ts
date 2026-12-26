import { act, renderHook } from '@testing-library/react'
import type { ClipboardEvent, DragEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useFileUploadHandlers } from '../../components/file-upload/use-file-upload-handlers'
import { makeChangeEvent, makeFileList } from '../helpers'

function makeFile(name = 'a.txt') {
	return new File(['hello'], name, { type: 'text/plain' })
}

// A real file drag lists `'Files'` in `types` from `dragenter` on. The browser
// keeps `files` empty until the drop.
function makeDragEvent(files: File[] = [], types: string[] = ['Files']): DragEvent {
	const dataTransfer: Partial<DataTransfer> = { files: makeFileList(files), types }

	const partial: Partial<DragEvent> = {
		preventDefault: vi.fn(),
		stopPropagation: vi.fn(),
		dataTransfer: dataTransfer as DataTransfer,
	}

	return partial as DragEvent
}

describe('useFileUploadHandlers', () => {
	it('starts with empty files and dragOver=false', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		expect(result.current.files).toEqual([])

		expect(result.current.dragOver).toBe(false)
	})

	it('openPicker clicks the input ref when not disabled', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const input = document.createElement('input')

		const click = vi.spyOn(input, 'click')

		act(() => {
			result.current.inputRef?.(input)
		})

		act(() => {
			result.current.openPicker()
		})

		expect(click).toHaveBeenCalled()
	})

	it('openPicker is a no-op when disabled', () => {
		const { result } = renderHook(() => useFileUploadHandlers({ disabled: true }))

		const input = document.createElement('input')

		const click = vi.spyOn(input, 'click')

		act(() => {
			result.current.inputRef?.(input)
		})

		act(() => {
			result.current.openPicker()
		})

		expect(click).not.toHaveBeenCalled()
	})

	it('handleChange updates files and invokes onAccept with an array', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		const file = makeFile()

		const event = makeChangeEvent<HTMLInputElement>({
			target: { files: makeFileList([file]) } as HTMLInputElement,
		})

		act(() => {
			result.current.handleChange(event)
		})

		expect(result.current.files).toEqual([file])

		expect(onAccept).toHaveBeenCalledWith([file])
	})

	it('handleChange resets the input value so the same file can be reselected', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		// A native file input does not fire `change` when the chosen file matches
		// its current value, so the value must be cleared after each selection.
		const target = {
			files: makeFileList([makeFile()]),
			value: 'C:\\fakepath\\a.txt',
		} as unknown as HTMLInputElement

		const event = makeChangeEvent<HTMLInputElement>({ target })

		act(() => {
			result.current.handleChange(event)
		})

		expect(onAccept).toHaveBeenCalledTimes(1)

		expect(target.value).toBe('')
	})

	it('handleChange is a no-op when target.files is null', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		const event = makeChangeEvent<HTMLInputElement>({
			target: { files: null } as HTMLInputElement,
		})

		act(() => {
			result.current.handleChange(event)
		})

		expect(onAccept).not.toHaveBeenCalled()
	})

	it('handleDragEnter sets dragOver and prevents default', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const event = makeDragEvent()

		act(() => {
			result.current.handleDragEnter(event)
		})

		expect(event.preventDefault).toHaveBeenCalled()

		expect(event.stopPropagation).toHaveBeenCalled()

		expect(result.current.dragOver).toBe(true)
	})

	it('handleDragOver only prevents default and does not toggle dragOver', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const event = makeDragEvent()

		act(() => {
			result.current.handleDragOver(event)
		})

		expect(event.preventDefault).toHaveBeenCalled()

		expect(event.stopPropagation).toHaveBeenCalled()

		expect(result.current.dragOver).toBe(false)
	})

	it('handleDragEnter ignores a drag that carries no file', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const event = makeDragEvent([], ['text/plain'])

		act(() => {
			result.current.handleDragEnter(event)
		})

		expect(event.preventDefault).not.toHaveBeenCalled()

		expect(result.current.dragOver).toBe(false)
	})

	it('handleDragOver leaves a drag that carries no file unprevented', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const event = makeDragEvent([], ['text/uri-list', 'text/plain'])

		act(() => {
			result.current.handleDragOver(event)
		})

		expect(event.preventDefault).not.toHaveBeenCalled()
	})

	it('handleDragLeave does not count down for a drag that carries no file', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		// The matching `dragenter` of a text drag is not counted, so its
		// `dragleave` must not consume the depth of the file drag.
		act(() => {
			result.current.handleDragLeave(makeDragEvent([], ['text/plain']))
		})

		expect(result.current.dragOver).toBe(true)
	})

	it('keeps dragOver true while a child boundary fires bubbled enter/leave pairs', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		// Cursor enters dropzone, then crosses into a child: dragenter on the
		// child bubbles before dragleave on the parent. dragOver must stay true.
		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		act(() => {
			result.current.handleDragLeave(makeDragEvent())
		})

		expect(result.current.dragOver).toBe(true)

		act(() => {
			result.current.handleDragLeave(makeDragEvent())
		})

		expect(result.current.dragOver).toBe(false)

		// A stray leave does not count below zero, so the next enter shows the highlight.
		act(() => {
			result.current.handleDragLeave(makeDragEvent())
		})

		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		expect(result.current.dragOver).toBe(true)
	})

	it('clears dragOver at a drop after the upload turns read-only mid-drag', () => {
		const { result, rerender } = renderHook(
			(readOnly: boolean) => useFileUploadHandlers({ readOnly }),
			{
				initialProps: false,
			},
		)

		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		rerender(true)

		act(() => {
			result.current.handleDrop(makeDragEvent([makeFile()]))
		})

		expect(result.current.dragOver).toBe(false)

		expect(result.current.files).toEqual([])
	})

	it.for([
		[['Files'], true],
		[['text/plain', 'Files'], false],
	] as const)('takes the files of a paste with types %j: %s', ([types, taken]) => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const file = makeFile()

		const event = {
			preventDefault: vi.fn(),
			clipboardData: { files: makeFileList([file]), types },
		} as unknown as ClipboardEvent

		act(() => {
			result.current.handlePaste(event)
		})

		expect(result.current.files).toEqual(taken ? [file] : [])

		expect(event.preventDefault).toHaveBeenCalledTimes(taken ? 1 : 0)
	})

	it('clearFiles empties the selection and invokes onAccept with an empty array', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		const file = makeFile()

		const event = makeChangeEvent<HTMLInputElement>({
			target: { files: makeFileList([file]) } as HTMLInputElement,
		})

		act(() => {
			result.current.handleChange(event)
		})

		expect(result.current.files).toEqual([file])

		act(() => {
			result.current.clearFiles()
		})

		expect(result.current.files).toEqual([])

		expect(onAccept).toHaveBeenLastCalledWith([])
	})

	it('clearFiles resets the input value so a cleared file can be reselected', () => {
		const { result } = renderHook(() => useFileUploadHandlers({}))

		const input = document.createElement('input')

		input.value = 'C:\\fakepath\\a.txt'

		act(() => {
			result.current.inputRef?.(input)
		})

		act(() => {
			result.current.clearFiles()
		})

		expect(input.value).toBe('')
	})

	it('handleDrop clears dragOver and passes files to onAccept', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		const file = makeFile('drop.txt')

		act(() => {
			result.current.handleDragEnter(makeDragEvent())
		})

		act(() => {
			result.current.handleDrop(makeDragEvent([file]))
		})

		expect(result.current.dragOver).toBe(false)

		expect(onAccept).toHaveBeenCalledWith([file])
	})

	it('keeps the selection when a drop carries no files', () => {
		const onAccept = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ onAccept }))

		const file = makeFile('kept.txt')

		act(() => {
			result.current.handleDrop(makeDragEvent([file]))
		})

		onAccept.mockClear()

		act(() => {
			result.current.handleDrop(makeDragEvent([]))
		})

		expect(result.current.files).toEqual([file])

		expect(onAccept).not.toHaveBeenCalled()
	})

	it('keeps the selection and reports only the rejection when no file is accepted', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const { result } = renderHook(() => useFileUploadHandlers({ maxSize: 10, onAccept, onReject }))

		const file = makeFile('kept.txt')

		const big = new File(['x'.repeat(50)], 'big.txt')

		act(() => {
			result.current.handleDrop(makeDragEvent([file]))
		})

		onAccept.mockClear()

		act(() => {
			result.current.handleDrop(makeDragEvent([big]))
		})

		expect(result.current.files).toEqual([file])

		expect(onAccept).not.toHaveBeenCalled()

		expect(onReject).toHaveBeenCalledWith([{ file: big, reason: 'size' }])
	})
})

describe('useFileUploadHandlers with held files', () => {
	it('takes the room that the held files leave, and reads each new count', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const { result, rerender } = renderHook(
			({ held }) => useFileUploadHandlers({ maxCount: 2, held, onAccept, onReject }),
			// More files than the limit, as a stored value can hold.
			{ initialProps: { held: 3 } },
		)

		const [first, second] = [makeFile('a.txt'), makeFile('b.txt')]

		const drop = () => act(() => result.current.handleDrop(makeDragEvent([first, second])))

		drop()

		expect(onAccept).not.toHaveBeenCalled()

		expect(onReject.mock.lastCall?.[0]).toHaveLength(2)

		rerender({ held: 1 })

		drop()

		expect(onAccept).toHaveBeenCalledWith([first])

		expect(onReject).toHaveBeenLastCalledWith([{ file: second, reason: 'count' }])
	})
})
