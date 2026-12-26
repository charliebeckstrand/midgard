'use client'

import { useComposedRefs } from 'motion/react'
import type {
	ChangeEvent,
	DragEvent,
	ClipboardEvent as ReactClipboardEvent,
	RefCallback,
} from 'react'
import { useCallback, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useIntl } from '../../primitives/intl/context'
import type { FileRejection } from './file-upload-utilities'
import { describeSelection, partitionFiles } from './file-upload-utilities'
import type { FileUploadBaseProps } from './types'

/**
 * Tells if a drag carries files. The browser keeps `dataTransfer.files` empty
 * until the drop, but it lists `'Files'` in `dataTransfer.types` from
 * `dragenter` on. A text, link, or element drag does not list it.
 */
function carriesFiles(event: DragEvent): boolean {
	return event.dataTransfer?.types.includes('Files') ?? false
}

type FileHandlersOptions = Pick<
	FileUploadBaseProps,
	| 'name'
	| 'value'
	| 'defaultValue'
	| 'onValueChange'
	| 'disabled'
	| 'accept'
	| 'maxSize'
	| 'maxCount'
	| 'onAccept'
	| 'onReject'
	| 'onDragOverChange'
> & {
	/**
	 * The number of files that the component holds beside the selection, as the
	 * tiles of a grid. They take room under `maxCount`.
	 * @defaultValue 0
	 */
	held?: number
	/** Keeps the selection: the picker does not open, and a pick, a drop, or a clear changes nothing. */
	readOnly?: boolean
	/**
	 * Lets the live region speak the refused files. Set it to `false` while a Message or the caller shows them.
	 * @defaultValue true
	 */
	announceRefused?: boolean
	/** Gets the refused files of each pick or drop, `[]` for a batch with none, and `[]` at a clear or a reset. */
	onRefuse?: (rejected: readonly FileRejection[]) => void
}

/**
 * Drives a hidden `<input type="file">`: opens the native picker, tracks the
 * accepted selection, and wires drag-and-drop. The selection goes through
 * {@link useFormValue}: a `value` prop wins, then a Form field bound by `name`,
 * then own state seeded from `defaultValue`. The hidden input stays nameless,
 * because the bound value is the `File[]`. An uncontrolled selection goes back
 * to `defaultValue` on a native form reset. Incoming files (picker or drop)
 * are split through `partitionFiles` against `accept`, `maxSize` and
 * `maxCount`. Accepted files fire `onAccept`, rejected ones fire `onReject`,
 * and one live-region message names the accepted files. With
 * `announceRefused`, the message also names the refused files with their
 * reasons. Each batch gives its refused files to `onRefuse`. A batch with no
 * accepted file keeps the current selection. Drag highlight uses a depth counter so nested
 * children don't flicker `dragOver`; `disabled` and `readOnly` short-circuit the
 * picker and drop handling, and `readOnly` also refuses a clear. Only a drag that carries files counts: a text, link, or
 * element drag does not set `dragOver`, and the zone does not claim it.
 *
 * @param options - The value binding (`name`, `value`, `defaultValue`,
 * `onValueChange`), constraints (`accept`, `maxSize`, `maxCount`), the
 * `disabled` and `readOnly` flags, and the `onAccept`/`onReject`/`onDragOverChange` callbacks.
 * A paste of files alone takes them as a drop does, through `handlePaste`. A
 * paste that holds plain text goes on to the field, also when it holds a file.
 *
 * @returns The hidden input `ref`, the current `dragOver` flag, the selected
 * `files`, and the `invalid` flag of a bound field. It also returns `openPicker`, `handleChange`, `clearFiles`, the
 * drag/drop event handlers to spread onto the trigger and dropzone, and `handlePaste`.
 *
 * @internal
 */
export function useFileUploadHandlers({
	name,
	value,
	defaultValue,
	onValueChange,
	disabled,
	readOnly,
	accept,
	maxSize,
	maxCount,
	held = 0,
	onAccept,
	onReject,
	onDragOverChange,
	announceRefused = true,
	onRefuse,
}: FileHandlersOptions) {
	const intl = useIntl()

	const inputRef = useRef<HTMLInputElement>(null)

	// Counter rather than boolean: `dragleave` bubbles on every child boundary
	// crossing. Depth > 0 means the pointer is over the dropzone.
	const [dragDepth, setDragDepth] = useState(0)

	const {
		value: current,
		resetRef,
		setValue: setFiles,
		setTouched,
		invalid,
	} = useFormValue<File[]>(name, {
		value,
		defaultValue: defaultValue ?? [],
		// An empty selection is `[]`, so a cleared value reports as one.
		onValueChange: onValueChange && ((next) => onValueChange(next ?? [])),
		// The refusal is part of the last pick, so a reset drops it with the files.
		onReset: () => onRefuse?.([]),
	})

	const files = current ?? []

	// A read-only field takes no files, the same as a disabled one. Each route
	// that writes the selection reads this flag.
	const inert = disabled || readOnly

	// The hidden input holds no file between picks, so a native form reset has
	// nothing to revert there. The reset ref sets the selection back to its seed.
	const setInputRef: RefCallback<HTMLInputElement> = useComposedRefs(inputRef, resetRef)

	const dragOver = dragDepth > 0

	// `dragOver` is derived from the counter, and four routes write that counter.
	// The report watches the committed flag, so a crossing between two children
	// stays silent and a mid-drag `disabled` flip still closes the highlight.
	useReportedChange(dragOver, onDragOverChange)

	const openPicker = useCallback(() => {
		if (!inert) inputRef.current?.click()
	}, [inert])

	const handleFiles = useCallback(
		(fileList: FileList | null) => {
			if (!fileList || inert) return

			const { accepted, rejected } = partitionFiles(Array.from(fileList), {
				accept,
				maxSize,
				maxCount: maxCount === undefined ? undefined : Math.max(0, maxCount - held),
			})

			// The batch lands on a visually-hidden input with no audible feedback,
			// so the live region speaks it (WCAG 4.1.3). While an error `Message`
			// shows the refusal, that alert speaks it. A second, polite text for the
			// refusal would be lost under it.
			announce(
				describeSelection(
					intl,
					{ accepted, rejected: announceRefused ? rejected : [] },
					{ accept, maxSize, maxCount },
				),
			)

			onRefuse?.(rejected)

			if (rejected.length > 0) onReject?.(rejected)

			// A text drag or an all-rejected batch accepts no file. It keeps the
			// current selection: only `clearFiles` empties it.
			if (accepted.length === 0) return

			setFiles(accepted)

			setTouched()

			onAccept?.(accepted)
		},
		[
			inert,
			accept,
			maxSize,
			maxCount,
			held,
			announceRefused,
			onAccept,
			onReject,
			onRefuse,
			setFiles,
			setTouched,
			intl,
		],
	)

	const handleChange = useCallback(
		(event: ChangeEvent<HTMLInputElement>) => {
			handleFiles(event.target.files)

			// Resets the native input value; the browser suppresses `change` when
			// the value is unchanged (re-selecting the same file).
			event.target.value = ''
		},
		[handleFiles],
	)

	const clearFiles = useCallback(() => {
		if (inert) return

		setFiles([])

		setTouched()

		onRefuse?.([])

		onAccept?.([])

		// Mirrors handleChange's reset: an empty value lets the same file be
		// picked again immediately after clearing.
		if (inputRef.current) inputRef.current.value = ''
	}, [inert, onAccept, onRefuse, setFiles, setTouched])

	// Disabled and read-only dropzones skip `preventDefault`: the element never
	// becomes a valid drop target, `data-drag-over` is never set, and the browser
	// handles the drop natively. A drag with no file gets the same treatment.
	const handleDragEnter = useCallback(
		(event: DragEvent) => {
			if (inert || !carriesFiles(event)) return

			event.preventDefault()

			event.stopPropagation()

			setDragDepth((prev) => prev + 1)
		},
		[inert],
	)

	// `preventDefault` on `dragover` marks the element a valid drop target;
	// `dragenter`/`dragleave` own the depth counter.
	const handleDragOver = useCallback(
		(event: DragEvent) => {
			if (inert || !carriesFiles(event)) return

			event.preventDefault()

			event.stopPropagation()
		},
		[inert],
	)

	// Symmetric with `handleDragEnter`: a drag with no file was never counted,
	// so its `dragleave` must not count down.
	const handleDragLeave = useCallback((event: DragEvent) => {
		if (!carriesFiles(event)) return

		event.preventDefault()

		event.stopPropagation()

		setDragDepth((prev) => Math.max(0, prev - 1))
	}, [])

	const handleDrop = useCallback(
		(event: DragEvent) => {
			// Defensive: with `dragover` unprevented the browser shouldn't target
			// an inert dropzone, but after a mid-drag `disabled` or `readOnly` flip
			// a drop event can still fire here; clear the highlight, ignore the files.
			if (inert) {
				setDragDepth(0)

				return
			}

			event.preventDefault()

			event.stopPropagation()

			setDragDepth(0)

			handleFiles(event.dataTransfer.files)
		},
		[inert, handleFiles],
	)

	// A paste of files alone takes them, and its `preventDefault` keeps the field
	// from also pasting them. A paste that holds plain text goes on to the field,
	// also with a file, such as the cells of a spreadsheet with their picture.
	// A copied web image holds its `<img>` markup and no plain text, so the hook
	// takes its file.
	const handlePaste = useCallback(
		(event: ReactClipboardEvent | ClipboardEvent) => {
			const data = event.clipboardData

			if (inert || !data || data.files.length === 0 || data.types.includes('text/plain')) return

			event.preventDefault()

			handleFiles(data.files)
		},
		[inert, handleFiles],
	)

	return {
		inputRef: setInputRef,
		dragOver,
		files,
		invalid,
		openPicker,
		handleChange,
		clearFiles,
		handleDragEnter,
		handleDragOver,
		handleDragLeave,
		handleDrop,
		handlePaste,
	}
}
