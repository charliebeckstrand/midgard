import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'

// The values of each file-upload message, by key.
type FileUploadValues = {
	upload: Record<never, never>
	uploadFile: Record<never, never>
	dropClick: Record<never, never>
	dropTap: Record<never, never>
	selectDifferent: Record<never, never>
	selectFile: Record<never, never>
	clear: { count: number }
	browse: Record<never, never>
	photosClick: Record<never, never>
	photosTap: Record<never, never>
	addPhotos: Record<never, never>
	photos: Record<never, never>
	photo: { position: number }
	photoOf: { position: number; total: number }
	removePhoto: { position: number }
	uploadPhoto: { position: number }
	selected: { count: number }
	announced: { count: number; names: string }
	refusedType: { count: number; names: string; accept: string }
	refusedSize: { count: number; names: string; limit: string }
	refusedCount: { count: number; names: string; max: number }
}

/**
 * The messages of the file-upload controls: the labels and names of their
 * triggers, the prompt of the drop zone, the selection summary, and the
 * live-region text of a selection and of a refusal.
 *
 * @internal
 */
export const fileUploadMessages: MessageSet<FileUploadValues> = defineMessages<FileUploadValues>({
	upload: {
		id: 'ui.fileUpload.upload',
		defaultMessage: 'Upload',
		description: 'The label of the button that opens the file picker.',
	},
	uploadFile: {
		id: 'ui.fileUpload.uploadFile',
		defaultMessage: 'Upload file',
		description: 'The name of the file input of a drop zone.',
	},
	dropClick: {
		id: 'ui.fileUpload.dropClick',
		defaultMessage: 'Drop files here or click to browse',
		description: 'The prompt of an empty drop zone on a device with a mouse.',
	},
	dropTap: {
		id: 'ui.fileUpload.dropTap',
		defaultMessage: 'Drop files here or tap to browse',
		description: 'The prompt of an empty drop zone on a touch device.',
	},
	selectDifferent: {
		id: 'ui.fileUpload.selectDifferent',
		defaultMessage: 'Select a different file',
		description:
			'Read after the selected file name, on the drop zone after a selection. A press opens the file picker again.',
	},
	selectFile: {
		id: 'ui.fileUpload.selectFile',
		defaultMessage: 'Select a file',
		description: 'The placeholder of an empty file field.',
	},
	clear: {
		id: 'ui.fileUpload.clear',
		defaultMessage: '{count, plural, one {Clear selected file} other {Clear selected files}}',
		description: 'The name of the button that clears the selected files of a file field.',
	},
	browse: {
		id: 'ui.fileUpload.browse',
		defaultMessage: 'Browse files',
		description: 'The name of the button that opens the file picker of a file field.',
	},
	photosClick: {
		id: 'ui.fileUpload.photosClick',
		defaultMessage: 'Drop photos here or click to browse',
		description: 'The prompt of an empty photo grid on a device with a mouse.',
	},
	photosTap: {
		id: 'ui.fileUpload.photosTap',
		defaultMessage: 'Tap to add photos',
		description: 'The prompt of an empty photo grid on a touch device.',
	},
	addPhotos: {
		id: 'ui.fileUpload.addPhotos',
		defaultMessage: 'Add photos',
		description: 'The label of the last tile of a photo grid, which opens the file picker.',
	},
	photos: {
		id: 'ui.fileUpload.photos',
		defaultMessage: 'Photos',
		description: 'The name of a photo grid that has no label, and of its photo viewer.',
	},
	photo: {
		id: 'ui.fileUpload.photo',
		defaultMessage: 'Photo {position, number}',
		description:
			'The name of a photo in the announcements of a reorder and on its drag handle, such as "Photo 2".',
	},
	photoOf: {
		id: 'ui.fileUpload.photoOf',
		defaultMessage: 'Photo {position, number} of {total, number}',
		description: 'The text alternative of a photo in a photo grid.',
	},
	removePhoto: {
		id: 'ui.fileUpload.removePhoto',
		defaultMessage: 'Remove photo {position, number}',
		description: 'The name of the button that removes a photo from a photo grid.',
	},
	uploadPhoto: {
		id: 'ui.fileUpload.uploadPhoto',
		defaultMessage: 'Photo {position, number} upload',
		description: 'The name of the progress of the upload of a photo.',
	},
	selected: {
		id: 'ui.fileUpload.selected',
		defaultMessage: '{count, plural, one {# file selected} other {# files selected}}',
		description: 'The summary of a selection of more than one file.',
	},
	announced: {
		id: 'ui.fileUpload.announced',
		defaultMessage: '{count, plural, one {Selected {names}} other {Selected # files: {names}}}',
		description:
			'Spoken when the reader selects files. The names are the file names, joined by commas.',
	},
	refusedType: {
		id: 'ui.fileUpload.refusedType',
		defaultMessage:
			'{count, plural, one {{names} is not an accepted file type} other {{names} are not accepted file types}}. Accepted types: {accept}',
		description:
			'Spoken when the field refuses files because their type is not accepted. The names are the file names, joined by commas. The accepted types are the file types and extensions that the field takes, such as "image/png, .pdf".',
	},
	refusedSize: {
		id: 'ui.fileUpload.refusedSize',
		defaultMessage:
			'{count, plural, one {{names} is too large} other {{names} are too large}}. The limit is {limit}',
		description:
			'Spoken when the field refuses files because they are larger than the limit. The names are the file names, joined by commas. The limit is a size, such as "1 MB".',
	},
	refusedCount: {
		id: 'ui.fileUpload.refusedCount',
		defaultMessage:
			'{count, plural, one {{names} is over the file limit} other {{names} are over the file limit}}. The limit is {max, plural, one {# file} other {# files}}',
		description:
			'Spoken when the field refuses files because it takes no more files. The names are the file names, joined by commas. The limit is the number of files that the field takes.',
	},
})
