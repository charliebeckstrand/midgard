'use client'

import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { ControlScope } from '../../primitives/control/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useIntl } from '../../primitives/intl/context'
import { restrictToParentElement } from '../../primitives/sortable/sortable-bounds'
import { k } from '../../recipes/kata/file-upload'
import { Box } from '../../structure/box'
import { randomId } from '../../utilities/random-id'
import { useControlName } from '../control/use-control-name'
import { Lightbox } from '../lightbox'
import { FileUploadGridAdd } from './file-upload-grid-add'
import { FileUploadGridTile } from './file-upload-grid-tile'
import { FileUploadHiddenInput } from './file-upload-hidden-input'
import { fileUploadMessages } from './file-upload-messages'
import type { FileUploadBaseProps, FileUploadPhoto } from './types'
import { useFileUploadGridReorder } from './use-file-upload-grid-reorder'
import { useFileUploadPaste } from './use-file-upload-paste'
import { useFileUploadPreviews } from './use-file-upload-previews'
import { splitProps, useFileUploadState } from './use-file-upload-state'

/**
 * Props for {@link FileUploadGrid}: the photos, their upload progress, and the
 * shared accept and limit rules. The root `<div>` takes the rest.
 */
export type FileUploadGridProps = Omit<ComponentProps<'div'>, 'defaultValue' | 'children'> &
	Omit<
		FileUploadBaseProps,
		'name' | 'value' | 'defaultValue' | 'onValueChange' | 'multiple' | 'maxCount' | 'onAccept'
	> & {
		/** Binds the photos to an enclosing Form field. `Form.defaultValues` seeds a `FileUploadPhoto[]`. */
		name?: string
		/** The photos in their order (controlled). `null` is controlled and empty (CONVENTIONS §7.3). */
		value?: FileUploadPhoto[] | null
		/** The initial photos (uncontrolled). A native form reset goes back to them. @defaultValue [] */
		defaultValue?: FileUploadPhoto[]
		/** Fires when the reader adds, removes, or moves photos, with the next photos in their order. */
		onValueChange?: (photos: FileUploadPhoto[]) => void
		/**
		 * The share of each photo that has uploaded, from 0 to 1, by the key of the
		 * photo. A photo with an entry is dim, shows a gauge, and has no remove button. The grid does not
		 * upload: the app sends each `file`, and gives its progress here.
		 */
		progress?: ReadonlyMap<string, number>
		/**
		 * The maximum number of photos in the grid, the stored photos included. The
		 * add button leaves a full grid. The grid gives each file past the limit to `onReject`.
		 */
		maxCount?: number
	}

/** A drag stays in the box of the grid. */
const MODIFIERS = [restrictToParentElement]

/**
 * An editable grid of photos over a hidden `<input type="file">`. It holds the
 * stored photos and the new files as one list in the order of the reader. An
 * empty grid is one wide drop zone. A grid with photos has an add button below
 * them, until it holds `maxCount` photos.
 *
 * The reader adds photos with the picker, with a drop on the grid, or with a
 * paste anywhere in the enclosing form. The new photos go to the end. A press
 * on a photo opens it in a `Lightbox`, which steps through the photos of the
 * grid. Each photo has a remove button over its corner, except while it uploads
 * or while the grid takes no change.
 *
 * @remarks
 * The whole photo drags, with no grip. A mouse drags it at once. A finger holds it
 * for a moment first, so a swipe on a photo scrolls the page. A right-click or a
 * longer hold opens the move menu. On the keyboard, Space on a photo lifts it. The left and right arrow keys then move it one place, and the up and
 * down arrow keys move it one row. Space or Enter drops it, and Escape puts it
 * back.
 *
 * The visually-hidden input is the real control, as in {@link FileUploadDrop}. It
 * takes the id, `required`, and `aria-describedby` of the enclosing `<Field>`. A
 * grid with a photo meets `required`.
 *
 * When the focused control leaves with its photo, the focus moves to the remove
 * button of the photo that takes its place. With no photo left, it moves to the
 * drop zone. When a pick fills the grid and the add button leaves, the focus
 * moves to the last remove button (WCAG 2.4.3). A photo that uploads has no
 * remove button, so its thumbnail takes the focus.
 *
 * While a `Form` submits, the grid takes no change, and the photos still open.
 *
 * @see {@link FileUploadDrop} for files of any type.
 */
export function FileUploadGrid({
	value,
	defaultValue,
	onValueChange,
	progress,
	className,
	ref,
	onDragEnter,
	onDragOver,
	onDragLeave,
	onDrop,
	...uploadProps
}: FileUploadGridProps) {
	const intl = useIntl()

	const { shared, rest: props } = splitProps(
		uploadProps as typeof uploadProps & FileUploadBaseProps,
	)

	const {
		value: current,
		resetRef,
		setValue,
		setTouched,
	} = useFormValue<FileUploadPhoto[]>(useControlName(shared.name), {
		value,
		defaultValue: defaultValue ?? [],
		onValueChange: onValueChange && ((next) => onValueChange(next ?? [])),
		onReset: () => state.clearRefusal(),
	})

	const photos = current ?? []

	const change = (next: FileUploadPhoto[]) => {
		setValue(next)

		setTouched()
	}

	// A pick goes into the photos, so the selection of the file input stays empty.
	const state = useFileUploadState(
		{
			...shared,
			value: null,
			multiple: true,
			onAccept: (files) => change([...photos, ...files.map((file) => ({ key: randomId(), file }))]),
		},
		photos.length,
	)

	const { control, disabled, readOnly, dragOver } = state

	const inputRef = useComposedRefs(state.hiddenInput.inputRef, resetRef)

	const [root, setRoot] = useState<HTMLDivElement | null>(null)

	const setRootRef = useComposedRefs(setRoot, ref)

	const gridRef = useRef<HTMLUListElement>(null)

	const addRef = useRef<HTMLButtonElement>(null)

	useFileUploadPaste(root, state.handlePaste)

	// The remove button of the photo at `at`, or of the last photo when the grid is
	// shorter. A photo that uploads has none, so its thumbnail takes the focus.
	const photoControl = (at: number) => {
		const tile = gridRef.current?.querySelector(`[data-index="${Math.min(at, photos.length - 1)}"]`)

		return (
			tile?.querySelector<HTMLElement>('[data-slot="file-upload-remove"]') ??
			tile?.querySelector<HTMLElement>('button:enabled') ??
			null
		)
	}

	// The add button, or the last photo of a full grid. The thumbnail of a new photo
	// takes no focus until it loads, so the first control of the grid comes last.
	const endControl = () =>
		addRef.current ??
		photoControl(photos.length) ??
		gridRef.current?.querySelector<HTMLElement>('button:enabled') ??
		null

	useFocusKeep(root, {
		restore: (lost) => {
			// The tile that left keeps the index of its last render.
			const at = lost.closest('[data-slot="file-upload-tile"]')?.getAttribute('data-index')

			return (at && photoControl(Number(at))) || endControl()
		},
	})

	const editable = !disabled && !readOnly

	const { drag, liftedId, onItemKeyDown, onItemBlur, readMoves } = useFileUploadGridReorder({
		photos,
		gridRef,
		enabled: editable,
		onReorder: change,
	})

	const previews = useFileUploadPreviews(photos)

	// The photos that the viewer steps through. A new file joins when it has an address.
	const viewed = photos.filter((photo) => previews.has(photo.key))

	const viewerIndexes = new Map(viewed.map((photo, index) => [photo.key, index]))

	const remove = (key: string) => {
		change(photos.filter((photo) => photo.key !== key))

		// The photo that leaves makes room, so a refusal for the limit is out of date.
		state.clearRefusal()
	}

	const empty = photos.length === 0

	const full = shared.maxCount !== undefined && photos.length >= shared.maxCount

	const label = props['aria-label'] ?? intl.formatMessage(fileUploadMessages.photos)

	const add = <FileUploadGridAdd ref={addRef} empty={empty} state={state} />

	return (
		<>
			<Box
				aria-label={control?.labelledBy ? undefined : label}
				aria-labelledby={control?.labelledBy}
				// The add button leaves a full grid, so the group also has the error and the Description.
				aria-describedby={state.describedBy}
				{...props}
				ref={setRootRef}
				role="group"
				// A paste in a grid finds the grid by this slot.
				data-slot="file-upload-grid"
				className={cn('relative', !empty && k.photos, className)}
				onDragEnter={composeEventHandlers(onDragEnter, state.handleDragEnter)}
				onDragOver={composeEventHandlers(onDragOver, state.handleDragOver)}
				onDragLeave={composeEventHandlers(onDragLeave, state.handleDragLeave)}
				onDrop={composeEventHandlers(onDrop, state.handleDrop)}
			>
				<FileUploadHiddenInput
					{...state.hiddenInput}
					inputRef={inputRef}
					ariaLabel={intl.formatMessage(fileUploadMessages.addPhotos)}
					forwardFocus={() => focusFromInput(endControl())}
				/>
				{empty ? (
					add
				) : (
					<ControlScope locked={readOnly}>
						<Lightbox
							photos={viewed.map((photo, index) => ({
								src: previews.get(photo.key) ?? '',
								alt: intl.formatMessage(fileUploadMessages.photoOf, {
									position: index + 1,
									total: viewed.length,
								}),
							}))}
							aria-label={label}
						>
							<DndContext {...drag.dndContextProps} modifiers={MODIFIERS}>
								<SortableContext items={drag.itemIds} strategy={drag.strategy}>
									<ul ref={gridRef} className={cn(k.grid)}>
										{photos.map((photo, index) => (
											<FileUploadGridTile
												key={photo.key}
												id={photo.key}
												index={index}
												viewerIndex={viewerIndexes.get(photo.key)}
												progress={progress?.get(photo.key)}
												movable={editable && photos.length > 1}
												lifted={liftedId === photo.key}
												removable={editable}
												readMoves={readMoves}
												onKeyDown={onItemKeyDown}
												onBlur={onItemBlur}
												onRemove={remove}
											/>
										))}
									</ul>
								</SortableContext>
							</DndContext>
						</Lightbox>
						{!full && add}
						{dragOver && <div aria-hidden data-drag-over="" className={cn(k.drop)} />}
					</ControlScope>
				)}
			</Box>
			{state.refusal}
		</>
	)
}
