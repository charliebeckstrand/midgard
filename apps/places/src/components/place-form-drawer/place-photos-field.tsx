'use client'

import { useEffect, useState } from 'react'
import { Description, Field, Label } from 'ui/fieldset'
import type { FileRejection, FileUploadGridProps } from 'ui/file-upload'
import { FileUploadGrid, formatFileNames } from 'ui/file-upload'
import { useFormValue } from 'ui/modules/form'
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB, PHOTO_TYPES, PHOTO_TYPE_NAMES } from '../../api/places-api'
import type { Photo } from '../../types'
import type { PhotoEntry } from './place-form'
import { MAX_PHOTOS, isNewPhoto } from './place-form'

const NO_PHOTOS: PhotoEntry[] = []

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

/** Props for {@link PlacePhotosField}. `progress` is how far each new file has gone while it uploads. */
export type PlacePhotosFieldProps = Pick<FileUploadGridProps, 'progress'> & {
	/** The photos that the form started with, with addresses that still hold. */
	stored: readonly PhotoEntry[]
}

/**
 * The photos of a form with the addresses of `stored`. A draft holds the
 * addresses of the time of its write, and they can expire before it comes back.
 * It gives the same list where each address is current.
 */
function withCurrentAddresses(photos: PhotoEntry[], stored: readonly PhotoEntry[]): PhotoEntry[] {
	const current = new Map<string, Photo>(
		stored.flatMap((entry) => (isNewPhoto(entry) ? [] : [[entry.key, entry]])),
	)

	const isOld = (entry: PhotoEntry) =>
		!isNewPhoto(entry) && (current.get(entry.key)?.url ?? entry.url) !== entry.url

	return photos.some(isOld) ? photos.map((entry) => current.get(entry.key) ?? entry) : photos
}

/**
 * The photos of a visit or of a trip, as one grid in their order: the stored
 * photos and the new files, which a save uploads. A refusal names each refused
 * file and the rule of Places that refused it.
 */
export function PlacePhotosField({ progress, stored }: PlacePhotosFieldProps) {
	const { value: photos = NO_PHOTOS, setValue: setPhotos } = useFormValue<PhotoEntry[]>('photos')

	const current = withCurrentAddresses(photos, stored)

	useEffect(() => {
		if (current !== photos) setPhotos(current)
	}, [current, photos, setPhotos])

	const [rejected, setRejected] = useState<FileRejection[]>([])

	return (
		<Field name="photos">
			<Label>Photos</Label>

			<FileUploadGrid
				accept={PHOTO_TYPES.join(',')}
				maxSize={MAX_PHOTO_BYTES}
				maxCount={MAX_PHOTOS}
				progress={progress}
				onReject={setRejected}
				invalidMessage={rejectionMessage(rejected)}
			/>

			{photos.length < MAX_PHOTOS ? null : (
				<Description>{MAX_PHOTOS} photos is the most. Remove one to add another.</Description>
			)}
		</Field>
	)
}
