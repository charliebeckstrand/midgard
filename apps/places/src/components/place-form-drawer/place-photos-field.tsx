'use client'

import { useState } from 'react'
import { Description, Field, Label } from 'ui/fieldset'
import type { FileRejection, FileUploadGridProps } from 'ui/file-upload'
import { FileUploadGrid, formatFileNames } from 'ui/file-upload'
import { useFormValue } from 'ui/modules/form'
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB, PHOTO_TYPES, PHOTO_TYPE_NAMES } from '../../api/places-api'
import type { PhotoEntry } from './place-form'
import { MAX_PHOTOS } from './place-form'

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

/** Props for {@link PlacePhotosField}: how far each new file has gone while it uploads. */
export type PlacePhotosFieldProps = Pick<FileUploadGridProps, 'progress'>

/**
 * The photos of a visit or of a trip, as one grid in their order: the stored
 * photos and the new files, which a save uploads. A refusal names each refused
 * file and the rule of Places that refused it.
 */
export function PlacePhotosField({ progress }: PlacePhotosFieldProps) {
	const { value: photos = [] } = useFormValue<PhotoEntry[]>('photos')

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
