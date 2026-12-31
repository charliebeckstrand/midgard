import { expect, it } from 'vitest'
import { Lightbox, LightboxTrigger } from '../../components/lightbox'
import { attach, getSlot, present } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

// The browser selects the source of a picture before React takes over.
const red =
	'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>'
const thumbnail = `data:image/svg+xml,${encodeURIComponent(red)}`

it.for(['all', 'not all'])(
	'keeps the selected thumbnail through hydration for %s',
	async (media, { signal }) => {
		const tree = (
			<Lightbox photos={[{ src: '/original.jpg', thumbnail, alt: 'Red square' }]}>
				<LightboxTrigger thumbnailMedia={media} style={{ borderRadius: 8 }} />
			</Lightbox>
		)
		const container = attach(serverMarkup(tree))
		const trigger = getSlot(container, 'lightbox-trigger')
		const image = present<HTMLImageElement>(trigger.querySelector('img'), 'thumbnail')

		await image.decode()
		signal.throwIfAborted()
		const selected = image.currentSrc

		expect(image.naturalWidth).toBe(media === 'all' ? 40 : 1)

		const { onRecoverableError } = hydrate(container, tree)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(getSlot(container, 'lightbox-trigger').querySelector('img')).toBe(image)

		expect(image.currentSrc).toBe(selected)

		expect(getComputedStyle(image).borderTopLeftRadius).toBe('8px')

		if (media === 'all') expect(trigger).toBeEnabled()
		else expect(trigger).toBeDisabled()
	},
)
