/**
 * The photos of a record in a form: the field that shows and picks them, and
 * the uploads that a save starts. Mimir signs an address for each file, and the
 * browser puts the file there.
 */
export type { Photo, PhotoEntry } from './photo-entry'
export { MAX_PHOTO_BYTES, MAX_PHOTO_MB, PHOTO_TYPES, PHOTO_TYPE_NAMES } from './photo-upload'
export { PhotosField, type PhotosFieldProps } from './photos-field'
export { type PhotoUploads, usePhotoUploads } from './use-photo-uploads'
