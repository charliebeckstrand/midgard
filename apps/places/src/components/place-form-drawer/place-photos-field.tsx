'use client'

import { Trash } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Description, Field, Label, Message } from 'ui/fieldset'
import type { FileRejection } from 'ui/file-upload'
import { FileUploadButton, FileUploadInput, formatFileNames } from 'ui/file-upload'
import { Icon } from 'ui/icon'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { List, ListItem } from 'ui/list'
import { useFormStatus, useFormValue } from 'ui/modules/form'
import { ProgressGauge } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB, PHOTO_TYPES, PHOTO_TYPE_NAMES } from '../../api/places-api'
import type { PhotoEntry } from './place-form'
import { MAX_PHOTOS, isNewPhoto, newPhoto } from './place-form'

/** What each reason of a refused file says: the form for one file, then the form for more. */
const REJECTION: Readonly<Record<FileRejection['reason'], readonly [string, string]>> = {
	type: [`is not a ${PHOTO_TYPE_NAMES}`, `are not ${PHOTO_TYPE_NAMES}s`],
	size: [`is larger than ${MAX_PHOTO_MB} MB`, `are larger than ${MAX_PHOTO_MB} MB`],
	count: [`goes past ${MAX_PHOTOS} photos`, `go past ${MAX_PHOTOS} photos`],
}

/** The message for the files that a pick refused: one sentence per reason. */
function rejectionMessage(rejected: readonly FileRejection[]): string {
	return (Object.keys(REJECTION) as FileRejection['reason'][])
		.flatMap((reason) => {
			const files = rejected
				.filter((rejection) => rejection.reason === reason)
				.map((rejection) => rejection.file)

			if (files.length === 0) return []

			return [`${formatFileNames(files)} ${REJECTION[reason][files.length === 1 ? 0 : 1]}.`]
		})
		.join(' ')
}

/**
 * The address of each photo of the list, by its key: the URL of a stored photo,
 * or an object URL for a new file. The hook makes the object URL of a file once,
 * when the file joins the list, so a reorder does not load the image again. It
 * lets go of the URL when the file leaves the list, and of each URL when the
 * field unmounts. A new file has no address for the one commit before the
 * effect makes it.
 */
function usePhotoSources(photos: readonly PhotoEntry[]): ReadonlyMap<string, string> {
	// The object URLs that the field holds, by file. Only the effects change it.
	const held = useRef(new Map<File, string>())

	const [fileUrls, setFileUrls] = useState<ReadonlyMap<File, string>>(() => new Map())

	useEffect(() => {
		const owned = held.current

		const files = new Set(photos.filter(isNewPhoto).map((entry) => entry.file))

		let changed = false

		for (const [file, url] of owned) {
			if (files.has(file)) continue

			URL.revokeObjectURL(url)

			owned.delete(file)

			changed = true
		}

		for (const file of files) {
			if (owned.has(file)) continue

			owned.set(file, URL.createObjectURL(file))

			changed = true
		}

		if (changed) setFileUrls(new Map(owned))
	}, [photos])

	useEffect(() => {
		const owned = held.current

		return () => {
			for (const url of owned.values()) URL.revokeObjectURL(url)

			owned.clear()
		}
	}, [])

	return useMemo(
		() =>
			new Map(
				photos.flatMap((entry) => {
					const src = isNewPhoto(entry) ? fileUrls.get(entry.file) : entry.url

					return src === undefined ? [] : [[entry.key, src] as const]
				}),
			),
		[photos, fileUrls],
	)
}

/** Props for {@link PlacePhotosField}. */
export type PlacePhotosFieldProps = {
	/** How far each new file has gone, by its key, from 0 to 1, while it uploads. */
	progress: ReadonlyMap<string, number>
}

/**
 * The photos of a visit or of a trip, as one list in their order: the stored
 * photos and the new files, each with a remove button and a drag handle while
 * there is more than one. A save uploads the new files.
 *
 * While a save runs, the drag handles are disabled. A file that is uploading
 * shows how much of it has gone, on a gauge in the center of its thumbnail,
 * over a layer that dims the photo.
 *
 * All the photos of the list are one `Lightbox`. A press on a thumbnail shows
 * that photo larger, and the viewer steps through the photos in the order of
 * the list. Only the handle drags a row, so a press on a thumbnail does not
 * start a reorder.
 *
 * With no photo, the field is a file field. With photos, it is a plain Add
 * photos button under the list, as the other add buttons of the forms are. A
 * pick adds its files to the end of the list, and takes as many as the list has
 * room for. The field names each file that a pick refuses and why, until a
 * later pick refuses none. It also shows the error of a save that Mimir refuses
 * for a photo. A pick into the empty field and the removal of the last photo
 * swap the file field and the button. The focus then moves to the control that
 * comes, or to the Remove button of the last photo when a pick fills the list
 * and disables the button.
 */
export function PlacePhotosField({ progress }: PlacePhotosFieldProps) {
	const { value: photos = [], setValue, invalid } = useFormValue<PhotoEntry[]>('photos')

	const [rejected, setRejected] = useState<FileRejection[]>([])

	// Whether the pick that is running refused a file. A pick reports its
	// refusals before its files, in one event, so its files clear the message
	// only where it refused none. The flag ends with the render that the pick
	// causes.
	const refusing = useRef(false)

	useEffect(() => {
		refusing.current = false
	})

	// The root of the file field or of the Add photos button. Only one of the
	// two shows at a time.
	const pickerRef = useRef<HTMLDivElement>(null)

	// The Remove button of the last photo of the list.
	const lastRemoveRef = useRef<HTMLButtonElement>(null)

	const empty = photos.length === 0

	// The `empty` state that a pick or a removal makes when it swaps the file
	// field and the Add photos button while the focus is on the control that
	// leaves, else `null`. The swap then gives the focus to the control that
	// comes (WCAG 2.4.3).
	const refocus = useRef<boolean | null>(null)

	useEffect(() => {
		const expected = refocus.current

		refocus.current = null

		if (expected !== empty) return

		// The file input moves the focus that it gets to its visible trigger. A
		// pick that fills the list disables the Add photos button, so the focus
		// goes to the Remove button of the last photo.
		const input = pickerRef.current?.querySelector<HTMLInputElement>('input[type="file"]')

		if (input && !input.disabled) input.focus()
		else lastRemoveRef.current?.focus()
	}, [empty])

	// A reorder while a save runs would not reach the save, which has read the
	// order already.
	const saving = useFormStatus()?.submitting ?? false

	const room = MAX_PHOTOS - photos.length

	const sources = usePhotoSources(photos)

	// The photos that the viewer steps through, and the place of each in it. A new
	// file joins when its address is made.
	const viewer = photos.flatMap((photo) => {
		const src = sources.get(photo.key)

		return src === undefined ? [] : [{ key: photo.key, src }]
	})

	const viewerIndex = new Map(viewer.map((photo, index) => [photo.key, index]))

	// The photo field takes no selection of its own: a pick goes into the list.
	const picker = {
		value: null,
		multiple: true,
		accept: PHOTO_TYPES.join(','),
		maxSize: MAX_PHOTO_BYTES,
		maxCount: room,
		disabled: room <= 0,
		// The field shows its own Message, so the file upload shows none.
		invalidMessage: null,
		onReject: (refused: FileRejection[]) => {
			refusing.current = true

			setRejected(refused)
		},
		onAccept: (files: File[]) => {
			if (!refusing.current) setRejected([])

			// The native picker gives the focus back to the file field.
			if (empty && pickerRef.current?.contains(document.activeElement)) refocus.current = false

			setValue([...photos, ...files.map(newPhoto)])
		},
	}

	return (
		<Field severity={invalid ? 'error' : undefined}>
			<Label>Photos</Label>

			{photos.length === 0 ? (
				<FileUploadInput {...picker} ref={pickerRef} placeholder="Add photos" />
			) : (
				<>
					<Lightbox
						photos={viewer.map(({ src }, index) => ({
							src,
							alt: `Photo ${index + 1} of ${viewer.length}`,
						}))}
						aria-label="Photos"
					>
						<List
							items={photos}
							getKey={(photo) => photo.key}
							onReorder={setValue}
							disabled={saving}
							variant="bare"
							aria-label="Photos"
						>
							{(photo) => {
								const position = photos.indexOf(photo) + 1

								const index = viewerIndex.get(photo.key)

								const share = progress.get(photo.key)

								// A new file holds its box while its address is made, so the row
								// does not move when it shows. The upload layer covers the same box.
								return (
									<ListItem
										suffix={
											<Button
												type="button"
												variant="bare"
												ref={position === photos.length ? lastRemoveRef : undefined}
												aria-label={`Remove photo ${position}`}
												onClick={() => {
													// The removal of the last photo removes this button.
													if (photos.length === 1) refocus.current = true

													setValue(photos.filter((held) => held.key !== photo.key))
												}}
											>
												<Icon icon={<Trash />} />
											</Button>
										}
									>
										<div className="relative size-12">
											{index === undefined ? null : (
												<LightboxTrigger index={index} className="size-12 rounded-md" />
											)}

											{share === undefined ? null : (
												<Flex
													align="center"
													justify="center"
													className="absolute inset-0 rounded-md bg-zinc-950/40"
												>
													<ProgressGauge
														size="xs"
														color="blue"
														value={share}
														max={1}
														aria-label={`Photo ${position} upload`}
													/>
												</Flex>
											)}
										</div>
									</ListItem>
								)
							}}
						</List>
					</Lightbox>

					<FileUploadButton
						{...picker}
						ref={pickerRef}
						variant="plain"
						className="w-fit max-w-full"
					>
						Add photos
					</FileUploadButton>
				</>
			)}

			{room > 0 ? null : (
				<Description>{MAX_PHOTOS} photos is the most. Remove one to add another.</Description>
			)}

			<Message name="photos" />

			{/* A status message, because the file upload leaves the feedback of a
			    refusal to the field that takes `onReject` (WCAG 4.1.3). */}
			{rejected.length === 0 ? null : (
				<Message severity="warning">{rejectionMessage(rejected)}</Message>
			)}
		</Field>
	)
}
