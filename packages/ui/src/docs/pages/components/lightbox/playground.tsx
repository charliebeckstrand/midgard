import type { LightboxProps } from 'ui/lightbox'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Columns } from 'ui/structure/columns'
import { photos } from './photos.ts'

export default function LightboxPlayground(props: LightboxProps) {
	return (
		<Lightbox {...props} photos={photos}>
			<Columns columns={3} gap="sm">
				{photos.map((photo, index) => (
					<LightboxTrigger key={photo.alt} index={index} className="aspect-square" />
				))}
			</Columns>
		</Lightbox>
	)
}
