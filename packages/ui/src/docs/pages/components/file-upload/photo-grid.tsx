import { Field, Label } from 'ui/fieldset'
import { FileUploadGrid } from 'ui/file-upload'
import { photos } from '../lightbox/photos.ts'

const stored = photos.slice(0, 5).map(({ alt, src }) => ({ key: alt, url: src }))

const progress = new Map(stored.slice(4).map(({ key }) => [key, 0.6]))

export default function PhotoGrid() {
	return (
		<Field>
			<Label>Photos</Label>
			<FileUploadGrid accept="image/*" defaultValue={stored} maxCount={12} progress={progress} />
		</Field>
	)
}
