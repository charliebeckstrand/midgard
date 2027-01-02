import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { LightboxPhoto } from '../../components/lightbox'
import { Lightbox, LightboxAside, LightboxTrigger } from '../../components/lightbox'
import { BESIDE_QUERY } from '../../core/lightbox/variants'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import {
	act,
	createEvent,
	fireEvent,
	getSlot,
	mockDomGeometry,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
} from '../helpers'
import { hydrateServerRender } from '../helpers/hydrate'

const photos: LightboxPhoto[] = [
	{ src: '/a.jpg', alt: 'Harbor at dawn', width: 1500, height: 1000 },
	{ src: '/b.jpg', alt: 'Snow on a ridge', width: 1000, height: 1500, thumbnail: '/b-small.jpg' },
	{ src: '/c.jpg', alt: 'Field of poppies', width: 1200, height: 1200 },
]

function Gallery(props: Partial<Parameters<typeof Lightbox>[0]>) {
	return (
		<Lightbox photos={photos} {...props}>
			{photos.map((photo, index) => (
				<LightboxTrigger key={photo.src} index={index} />
			))}
		</Lightbox>
	)
}

/** The image of the photo in the center of the stage. */
function centerPhoto() {
	return document.querySelector<HTMLImageElement>('[data-offset="0"] img')
}

/**
 * Lays out the stage, 400px by 800px, and the photo in its center, 300px by
 * 200px at (50, 300). jsdom has no layout.
 */
function layOut(stage: HTMLElement) {
	const track = stage.firstElementChild as HTMLElement

	mockDomGeometry(stage, { clientWidth: 400, clientHeight: 800 })

	track.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 400, height: 800 })

	const photo = present(centerPhoto(), 'photo')

	for (const [key, value] of Object.entries({
		offsetLeft: 50,
		offsetTop: 300,
		offsetWidth: 300,
		offsetHeight: 200,
	})) {
		Object.defineProperty(photo, key, { value, configurable: true })
	}

	return photo
}

/**
 * Opens the viewer under reduced motion on a track `width` px wide, and gives
 * the stage and the track. jsdom has no layout.
 */
function openOnTrack(width: number, props: Partial<Parameters<typeof Gallery>[0]> = {}) {
	stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

	renderUI(<Gallery defaultIndex={0} {...props} />)

	const stage = getSlot(document.body, 'lightbox-stage')

	const track = present(stage.firstElementChild, 'track') as HTMLElement

	mockDomGeometry(track, { clientWidth: width })

	return { stage, track }
}

/** A slow press on the stage. Each event gives its own time, in ms. */
function press(
	stage: HTMLElement,
	type: 'pointerDown' | 'pointerMove' | 'pointerUp',
	clientX: number,
	clientY: number,
	timeStamp: number,
	{
		pointerId = 1,
		pointerType = 'mouse',
		isPrimary = pointerId === 1,
	}: { pointerId?: number; pointerType?: string; isPrimary?: boolean } = {},
) {
	const event = createEvent[type](stage, {
		pointerId,
		pointerType,
		isPrimary,
		button: 0,
		// A press ends at a move with no button down, so the moves hold the button.
		buttons: type === 'pointerUp' ? 0 : 1,
		clientX,
		clientY,
	})

	Object.defineProperty(event, 'timeStamp', { value: timeStamp })

	fireEvent(stage, event)
}

/** Two quick taps on the photo at (200, 400). The first press starts at `start` ms. */
function doubleTap(photo: HTMLElement, start: number) {
	press(photo, 'pointerDown', 200, 400, start)

	press(photo, 'pointerUp', 200, 400, start + 50)

	press(photo, 'pointerDown', 200, 400, start + 100)

	press(photo, 'pointerUp', 200, 400, start + 150)
}

describe('Lightbox', () => {
	it('renders a thumbnail button for each photo, named by the photo', () => {
		renderUI(<Gallery />)

		const thumbnail = screen.getByRole('button', { name: 'Snow on a ridge' })

		expect(thumbnail).toHaveAttribute('data-slot', 'lightbox-trigger')

		expect(thumbnail).toHaveAttribute('aria-haspopup', 'dialog')

		expect(thumbnail).toHaveAttribute('type', 'button')

		expect(thumbnail.querySelector('img')).toHaveAttribute('src', '/b-small.jpg')

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('gives only the matching screen the thumbnail address', () => {
		const { container } = renderUI(
			<Lightbox photos={photos}>
				<LightboxTrigger index={1} thumbnailMedia="(width >= 40rem)" />
			</Lightbox>,
		)

		const trigger = getSlot(container, 'lightbox-trigger')
		const source = trigger.querySelector('picture source')

		expect(source).toHaveAttribute('media', '(width >= 40rem)')

		expect(source).toHaveAttribute('srcset', '/b-small.jpg')

		expect(trigger.querySelector('img')?.src).toMatch(/^data:image\//)
	})

	it('does not take the size of a pixel that loaded before hydration', () => {
		vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
		vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1)
		vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(1)
		vi.spyOn(HTMLImageElement.prototype, 'currentSrc', 'get').mockImplementation(function (
			this: HTMLImageElement,
		) {
			return this.src
		})

		const { container } = hydrateServerRender(
			<Lightbox photos={[{ src: '/full.jpg', alt: 'Harbor' }]}>
				<LightboxTrigger thumbnailMedia="not all" />
			</Lightbox>,
		)

		expect(getSlot(container, 'lightbox-trigger')).toBeDisabled()
	})

	it('ignores the local pixel until the browser loads the thumbnail', () => {
		const { container } = renderUI(
			<Lightbox photos={[{ src: '/full.jpg', alt: 'Harbor' }]}>
				<LightboxTrigger thumbnailMedia="(width >= 40rem)" />
			</Lightbox>,
		)
		const trigger = getSlot(container, 'lightbox-trigger')
		const image = present<HTMLImageElement>(trigger.querySelector('img'), 'thumbnail')
		const current = vi.spyOn(image, 'currentSrc', 'get').mockReturnValue(image.src)
		vi.spyOn(image, 'naturalWidth', 'get').mockReturnValue(1)
		vi.spyOn(image, 'naturalHeight', 'get').mockReturnValue(1)
		fireEvent.load(image)

		expect(trigger).toBeDisabled()

		current.mockReturnValue('/full.jpg')
		fireEvent.load(image)

		expect(trigger).toBeEnabled()
	})

	it('opens the viewer at the photo of the thumbnail that the reader presses', async () => {
		const user = setupUser()

		const onIndexChange = vi.fn()

		renderUI(<Gallery onIndexChange={onIndexChange} />)

		await user.click(screen.getByRole('button', { name: 'Snow on a ridge' }))

		const dialog = screen.getByRole('dialog', { name: 'Photos' })

		expect(dialog).toHaveAttribute('aria-modal', 'true')

		expect(onIndexChange).toHaveBeenCalledWith(1)

		const photo = centerPhoto()

		expect(photo).toHaveAttribute('src', '/b.jpg')

		expect(photo).toHaveAttribute('alt', 'Snow on a ridge')

		// The thumbnail paints under the full photo until the full photo loads.
		expect(photo?.style.backgroundImage).toBe('url("/b-small.jpg")')

		expect(screen.getByText('2 / 3')).toBeInTheDocument()

		const previous = screen.getByRole('button', { name: 'Previous photo' })

		expect(previous).not.toHaveAttribute('aria-disabled')

		expect(previous).not.toHaveClass('not-focus:invisible')
	})

	it('takes the thumbnail off the photo when the photo loads', async () => {
		const user = setupUser()

		const { rerender } = renderUI(<Gallery />)

		await user.click(screen.getByRole('button', { name: 'Snow on a ridge' }))

		const photo = centerPhoto()

		if (!photo) throw new Error('no photo')

		fireEvent.load(photo)

		expect(photo.style.backgroundImage).toBe('')

		// A render of the viewer does not paint the thumbnail again.
		rerender(<Gallery closable />)

		expect(centerPhoto()).toBe(photo)

		expect(photo.style.backgroundImage).toBe('')
	})

	it('stamps data-open on the viewer and on the trigger of the shown photo', async () => {
		const user = setupUser()

		renderUI(<Gallery />)

		const first = screen.getByRole('button', { name: 'Harbor at dawn' })

		expect(first).not.toHaveAttribute('data-open')

		await user.click(first)

		expect(screen.getByRole('dialog', { name: 'Photos' })).toHaveAttribute('data-open')

		expect(first).toHaveAttribute('data-open')

		expect(screen.getByRole('button', { name: 'Snow on a ridge' })).not.toHaveAttribute('data-open')
	})

	it('moves data-open to the trigger of the photo that the viewer shows next', () => {
		const { rerender } = renderUI(<Gallery index={0} />)

		const first = screen.getByRole('button', { name: 'Harbor at dawn' })

		const third = screen.getByRole('button', { name: 'Field of poppies' })

		expect(first).toHaveAttribute('data-open')

		rerender(<Gallery index={2} />)

		expect(first).not.toHaveAttribute('data-open')

		expect(third).toHaveAttribute('data-open')

		rerender(<Gallery index={null} />)

		expect(third).not.toHaveAttribute('data-open')
	})

	it('empties the thumbnail of the photo that is up', async () => {
		const user = setupUser()

		renderUI(<Gallery />)

		const thumbnail = screen.getByRole('button', { name: 'Harbor at dawn' })

		await user.click(thumbnail)

		expect(thumbnail.querySelector('img')).toHaveClass('opacity-0')

		expect(
			screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
		).not.toHaveClass('opacity-0')
	})

	it('keeps the photos next to the center out of the accessibility tree', () => {
		renderUI(<Gallery defaultIndex={1} />)

		const slots = document.querySelectorAll('[data-offset]')

		expect([...slots].map((slot) => slot.getAttribute('data-offset'))).toEqual(['-1', '0', '1'])

		for (const slot of slots) {
			const center = slot.getAttribute('data-offset') === '0'

			expect(slot.hasAttribute('inert')).toBe(!center)

			expect(slot.getAttribute('aria-hidden')).toBe(center ? null : 'true')
		}
	})

	it('closes on the close button with `closable`, and reports `null`', async () => {
		const user = setupUser()

		const onIndexChange = vi.fn()

		renderUI(<Gallery defaultIndex={2} closable onIndexChange={onIndexChange} />)

		await user.click(screen.getByRole('button', { name: 'Close' }))

		expect(onIndexChange).toHaveBeenCalledWith(null)

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('keeps the focus where it is on a press of the close button', () => {
		renderUI(<Gallery defaultIndex={2} closable />)

		const button = screen.getByRole('button', { name: 'Close' })

		// A press starts with a pointer down, which ends the hold of the mouse events
		// of the press that opened the overlay (`useOverlayAbsorb`).
		fireEvent.pointerDown(button)

		// `fireEvent` returns `false` when a handler cancels the default action.
		expect(fireEvent.mouseDown(button)).toBe(false)
	})

	it('closes on a press on the stage outside the photo, and not on the photo', async () => {
		const user = setupUser()

		renderUI(<Gallery defaultIndex={0} />)

		const photo = centerPhoto()

		if (!photo) throw new Error('no photo')

		await user.click(photo)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		await user.click(photo.parentElement as HTMLElement)

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('stays open on a press outside the photo with `dismissOnBackdrop={false}`, and always shows the close button', async () => {
		const user = setupUser()

		renderUI(<Gallery defaultIndex={0} dismissOnBackdrop={false} />)

		const photo = centerPhoto()

		if (!photo) throw new Error('no photo')

		await user.click(photo.parentElement as HTMLElement)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		// The close button shows as with `closable`, not only for the keyboard focus.
		const close = screen.getByRole('button', { name: 'Close' })

		expect(close).not.toHaveClass('not-focus-visible:opacity-0')

		await user.click(close)

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('keeps each click in the viewer from the element that holds the Lightbox', () => {
		const onClick = vi.fn()

		renderUI(
			// biome-ignore lint/a11y: a card that takes a click, as a consumer can write it
			<div onClick={onClick}>
				<Gallery defaultIndex={0} closable />
			</div>,
		)

		fireEvent.click(present(centerPhoto(), 'photo'))

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		fireEvent.click(screen.getByRole('button', { name: 'Close' }))

		expect(onClick).not.toHaveBeenCalled()
	})

	it('closes on Escape', async () => {
		const user = setupUser()

		renderUI(<Gallery defaultIndex={0} />)

		await user.keyboard('{Escape}')

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('does not drop a step that the reader presses during a slide', async () => {
		renderUI(<Gallery defaultIndex={0} />)

		const next = screen.getByRole('button', { name: 'Next photo' })

		// The second press comes while the first slide runs.
		fireEvent.click(next)

		fireEvent.click(next)

		await waitFor(() => expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies'))
	})

	it('reads the size of a photo with none from its thumbnail, and holds the button until then', () => {
		const unsized = [{ src: '/d.jpg', alt: 'Night market' }]

		renderUI(
			<Lightbox photos={unsized}>
				<LightboxTrigger index={0} />
			</Lightbox>,
		)

		const trigger = screen.getByRole('button', { name: 'Night market' })

		expect(trigger).toBeDisabled()

		expect(trigger).toHaveAttribute('data-disabled')

		expect(getSlot(trigger, 'placeholder')).toBeInTheDocument()

		const image = present(trigger.querySelector('img'), 'thumbnail')

		Object.defineProperties(image, {
			naturalWidth: { value: 800 },
			naturalHeight: { value: 600 },
		})

		fireEvent.load(image)

		expect(trigger).toBeEnabled()

		expect(trigger).not.toHaveAttribute('data-disabled')

		expect(trigger.querySelector('[data-slot="placeholder"]')).toBeNull()

		fireEvent.click(trigger)

		expect(centerPhoto()).toHaveAttribute('width', '800')
	})

	it('keeps a focused button inert, and not disabled, while a new address loads', () => {
		const onClick = vi.fn()

		const gallery = (photo: LightboxPhoto) => (
			<Lightbox photos={[photo]}>
				<LightboxTrigger onClick={onClick} />
			</Lightbox>
		)

		const sized = { src: '/old.jpg', alt: 'Night market', width: 800, height: 600 }

		const { rerender } = renderUI(gallery(sized))

		const trigger = screen.getByRole('button', { name: sized.alt })

		act(() => trigger.focus())

		rerender(gallery({ src: '/new.jpg', alt: sized.alt }))

		expect(trigger).toBeEnabled()

		expect(trigger).toHaveAttribute('aria-disabled', 'true')

		expect(trigger).toHaveAttribute('data-disabled')

		fireEvent.click(trigger)

		expect(onClick).not.toHaveBeenCalled()

		expect(centerPhoto()).toBeNull()

		act(() => trigger.blur())

		expect(trigger).toBeDisabled()

		expect(trigger).not.toHaveAttribute('aria-disabled')
	})

	it('disables the button of a new address after a placeholder took the place of a focused button', () => {
		const gallery = (src: string) => (
			<Lightbox photos={[{ src, alt: 'Night market' }]}>
				<LightboxTrigger />
			</Lightbox>
		)

		const image = () => present(document.querySelector('img'), 'thumbnail')

		const { rerender } = renderUI(gallery('/one.jpg'))

		Object.defineProperties(image(), {
			naturalWidth: { value: 800 },
			naturalHeight: { value: 600 },
		})

		fireEvent.load(image())

		act(() => screen.getByRole('button', { name: 'Night market' }).focus())

		rerender(gallery('/two.jpg'))

		fireEvent.error(image())

		expect(screen.queryByRole('button')).toBeNull()

		rerender(gallery('/three.jpg'))

		expect(screen.getByRole('button', { name: 'Night market' })).toBeDisabled()
	})

	it('reads the size of a photo with none from a thumbnail that loaded before hydration', () => {
		vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)

		vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)

		vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(600)

		hydrateServerRender(<Gallery photos={[{ src: '/d.jpg', alt: 'Night market' }]} />)

		fireEvent.click(screen.getByRole('button', { name: 'Night market' }))

		expect(centerPhoto()).toHaveAttribute('width', '800')
	})

	it('keeps the photo in the center when a thumbnail before it does not load', () => {
		renderUI(<Gallery defaultIndex={1} />)

		const center = present(centerPhoto(), 'photo')

		const harbor = present(
			screen.getByRole('button', { name: 'Harbor at dawn' }).querySelector('img'),
			'thumbnail',
		)

		// The viewer drops the first photo, so the place of each photo after it moves.
		fireEvent.error(harbor)

		expect(centerPhoto()).toBe(center)

		expect(center).toHaveAttribute('src', '/b.jpg')
	})

	it('counts the shown photo after a slide lands and a thumbnail before it does not load', async () => {
		renderUI(<Gallery defaultIndex={1} />)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		await waitFor(() => expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies'))

		const harbor = present(
			screen.getByRole('button', { name: 'Harbor at dawn' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.error(harbor)

		expect(screen.getByText('2 / 2')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Next photo' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('keeps the controls on the aimed photo when a thumbnail before it does not load during a slide', async () => {
		renderUI(<Gallery defaultIndex={1} />)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		// The slide runs, so the second photo is still in the center slot.
		expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

		const harbor = present(
			screen.getByRole('button', { name: 'Harbor at dawn' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.error(harbor)

		expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

		expect(screen.getByText('2 / 2')).toBeInTheDocument()

		await waitFor(() => expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies'))

		expect(screen.getByText('2 / 2')).toBeInTheDocument()
	})

	it('shows the photo in the center after a photo leaves during the slide to it and comes back', async () => {
		const { rerender } = renderUI(<Gallery index={1} />)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		rerender(<Gallery index={1} photos={photos.slice(0, 2)} />)

		const track = present(centerPhoto()?.closest('[data-offset]')?.parentElement, 'track')

		await waitFor(() => expect(track.style.transform).toBe('none'))

		rerender(<Gallery index={1} />)

		expect(screen.getByText('2 / 3')).toBeInTheDocument()
	})

	it('lands on the photo after when the photo of a slide does not load', async () => {
		renderUI(<Gallery defaultIndex={0} />)

		const ridge = present(
			screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		fireEvent.error(ridge)

		await waitFor(() => expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies'))
	})

	it('lands on the photo after when a key stops a slide whose photo did not load', () => {
		const onIndexChange = vi.fn()

		renderUI(<Gallery defaultIndex={0} onIndexChange={onIndexChange} />)

		const ridge = present(
			screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		fireEvent.error(ridge)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

		expect(onIndexChange).toHaveBeenCalledExactlyOnceWith(2)
	})

	it('stays open when a key stops a slide whose photo did not load', () => {
		const onIndexChange = vi.fn()

		renderUI(<Gallery defaultIndex={1} onIndexChange={onIndexChange} />)

		const poppies = present(
			screen.getByRole('button', { name: 'Field of poppies' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		fireEvent.error(poppies)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

		expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

		expect(onIndexChange).not.toHaveBeenCalled()
	})

	it('stays open on the photo in the center when the photo of a slide does not load', async () => {
		const onIndexChange = vi.fn()

		renderUI(<Gallery defaultIndex={1} onIndexChange={onIndexChange} />)

		const poppies = present(
			screen.getByRole('button', { name: 'Field of poppies' }).querySelector('img'),
			'thumbnail',
		)

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		fireEvent.error(poppies)

		const track = present(centerPhoto()?.closest('[data-offset]')?.parentElement, 'track')

		await waitFor(() => expect(track.style.transform).toBe('none'))

		expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

		expect(onIndexChange).not.toHaveBeenCalled()
	})

	it('follows a controlled index', () => {
		const { rerender } = renderUI(<Gallery index={null} />)

		expect(screen.queryByRole('dialog')).toBeNull()

		rerender(<Gallery index={2} />)

		expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')
	})

	it('shows no step controls for one photo', () => {
		const first = photos.slice(0, 1)

		renderUI(
			<Lightbox photos={first} defaultIndex={0} closable>
				<LightboxTrigger />
			</Lightbox>,
		)

		expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Next photo' })).toBeNull()

		expect(screen.queryByText('1 / 1')).toBeNull()
	})

	it('takes the names of the viewer and its controls', () => {
		renderUI(
			<Gallery
				defaultIndex={1}
				closable={{ label: 'Fermer' }}
				aria-label="Trip photos"
				controls={{ previousLabel: 'Photo précédente', nextLabel: 'Photo suivante' }}
			/>,
		)

		expect(screen.getByRole('dialog', { name: 'Trip photos' })).toBeInTheDocument()

		for (const name of ['Fermer', 'Photo précédente', 'Photo suivante']) {
			expect(screen.getByRole('button', { name })).toBeInTheDocument()
		}
	})

	it('links the original of a photo that has one, in a new tab', async () => {
		const linked = photos.map((photo, index) =>
			index === 1 ? photo : { ...photo, original: `/full${photo.src}` },
		)

		renderUI(
			<Lightbox photos={linked} defaultIndex={0}>
				{linked.map((photo, index) => (
					<LightboxTrigger key={photo.src} index={index} />
				))}
			</Lightbox>,
		)

		const link = screen.getByRole('link', { name: 'Open the original photo' })

		expect(link).toHaveAttribute('href', '/full/a.jpg')

		expect(link).toHaveAttribute('target', '_blank')

		expect(link).toHaveAttribute('rel', 'noopener noreferrer')

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

		await waitFor(() => expect(screen.queryByRole('link')).toBeNull())
	})

	it('takes the name of the link to the original', () => {
		renderUI(
			<Lightbox
				photos={[{ ...photos[0], original: '/full/a.jpg' } as LightboxPhoto]}
				defaultIndex={0}
				originalLabel="Ouvrir l'original"
			>
				<LightboxTrigger index={0} />
			</Lightbox>,
		)

		expect(screen.getByRole('link', { name: "Ouvrir l'original" })).toBeInTheDocument()
	})

	it.for([{ closable: false }, { closable: true }])(
		'gives the focus to the viewer, not to its close button, at the open (closable: $closable)',
		async ({ closable }) => {
			renderUI(<Gallery closable={closable} />)

			await setupUser().click(screen.getByRole('button', { name: 'Harbor at dawn' }))

			const viewer = await screen.findByRole('dialog', { name: 'Photos' })

			await waitFor(() => expect(viewer).toHaveFocus())

			expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus()
		},
	)

	it('keeps a close button for the keyboard with no `closable`, and closes on Escape', async () => {
		const onIndexChange = vi.fn()

		renderUI(<Gallery defaultIndex={1} onIndexChange={onIndexChange} />)

		// It shows only when it has the keyboard focus.
		expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Next photo' })).toBeInTheDocument()

		await setupUser().keyboard('{Escape}')

		expect(onIndexChange).toHaveBeenLastCalledWith(null)
	})

	it('slides the photo of a thumbnail that is not next to the current photo in from its side', async () => {
		renderUI(<Gallery defaultIndex={0} thumbnails />)

		const controls = getSlot(document.body, 'lightbox-controls')

		const slot = (offset: number) => document.querySelector(`[data-offset="${offset}"] img`)

		fireEvent.click(present(controls.querySelectorAll('button')[2], 'thumbnail'))

		// The slide runs, so the first photo is still in the center slot. The
		// photo of the thumbnail takes the slot after it, so the slide passes no
		// photo between them.
		expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')

		const field = slot(1)

		expect(field).toHaveAttribute('alt', 'Field of poppies')

		expect(controls.querySelector('[aria-current]')).toHaveAccessibleName('Field of poppies')

		await waitFor(() => expect(centerPhoto()).toBe(field))

		// At rest, the photo before it is its neighbor again.
		expect(slot(-1)).toHaveAttribute('alt', 'Snow on a ridge')
	})

	it('keeps the photo that a slide to a far thumbnail left next to it when another thumbnail stops the slide', async () => {
		renderUI(<Gallery defaultIndex={0} thumbnails />)

		const controls = getSlot(document.body, 'lightbox-controls')

		const slot = (offset: number) => document.querySelector(`[data-offset="${offset}"] img`)

		fireEvent.click(present(controls.querySelectorAll('button')[2], 'thumbnail'))

		const harbor = slot(0)

		fireEvent.click(present(controls.querySelectorAll('button')[0], 'thumbnail'))

		// The press lands the far photo where the slide stopped. The first photo
		// stays next to it, and the slide back goes to it.
		expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')

		expect(slot(-1)).toBe(harbor)

		await waitFor(() => expect(centerPhoto()).toBe(harbor))

		expect(slot(1)).toHaveAttribute('alt', 'Snow on a ridge')
	})

	it('hides the step button at the first photo, and keeps its place', () => {
		renderUI(<Gallery defaultIndex={0} />)

		const previous = screen.getByRole('button', { name: 'Previous photo' })

		expect(previous).toHaveAttribute('aria-disabled', 'true')

		expect(previous).toHaveClass('not-focus:invisible')

		expect(screen.getByRole('button', { name: 'Next photo' })).not.toHaveClass(
			'not-focus:invisible',
		)
	})

	it('moves each control to the next photo as the slide starts', () => {
		renderUI(<Gallery defaultIndex={0} />)

		const controls = getSlot(document.body, 'lightbox-controls')

		const edge = () => controls.style.getPropertyValue('--lightbox-edge')

		const before = edge()

		fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

		// The slide runs, so the first photo is still in the center slot.
		expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')

		expect(edge()).not.toBe(before)

		expect(edge()).toContain('1500px')

		expect(screen.getByText('2 / 3')).toBeInTheDocument()

		const previous = screen.getByRole('button', { name: 'Previous photo' })

		expect(previous).not.toHaveAttribute('aria-disabled')

		expect(previous).not.toHaveClass('not-focus:invisible')
	})

	it('holds the step buttons and the count in one pill', () => {
		renderUI(<Gallery defaultIndex={1} />)

		const pill = present(
			screen.getByRole('button', { name: 'Previous photo' }).parentElement,
			'pill',
		)

		expect(screen.getByRole('button', { name: 'Next photo' }).parentElement).toBe(pill)

		expect(pill).toHaveTextContent('2 / 3')

		expect(pill).toHaveClass('rounded-full')
	})

	it('blurs the page behind the scrim, unless `blur` is false', () => {
		const { unmount } = renderUI(<Gallery defaultIndex={0} />)

		const layer = () => document.body.querySelector('[data-slot="lightbox-blur"]')

		expect(layer()).toHaveClass('backdrop-blur-lg')

		unmount()

		renderUI(<Gallery defaultIndex={0} blur={false} />)

		expect(layer()).toBeNull()
	})

	describe('with reduced motion', () => {
		beforeEach(() => {
			stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)
		})

		it('steps through the photos with the arrow keys and the buttons', async () => {
			const user = setupUser()

			const onIndexChange = vi.fn()

			renderUI(<Gallery defaultIndex={0} onIndexChange={onIndexChange} />)

			expect(screen.getByRole('button', { name: 'Previous photo' })).toHaveAttribute(
				'aria-disabled',
				'true',
			)

			fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

			await user.click(screen.getByRole('button', { name: 'Next photo' }))

			expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')

			expect(screen.getByRole('button', { name: 'Next photo' })).toHaveAttribute(
				'aria-disabled',
				'true',
			)

			// Past the last photo, a step does nothing.
			fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

			expect(onIndexChange.mock.calls).toEqual([[1], [2]])

			fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' })

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

			await user.click(screen.getByRole('button', { name: 'Previous photo' }))

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')
		})

		it('steps in the reading order of a right-to-left stage', () => {
			renderUI(<Gallery defaultIndex={0} />)

			const dialog = screen.getByRole('dialog')

			// jsdom computes no inherited direction, so the stage states its own.
			dialog.style.direction = 'rtl'

			fireEvent.keyDown(dialog, { key: 'ArrowLeft' })

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')
		})

		it('raises the stage above the controls while a swipe up or down moves the photo', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			// jsdom has no layout. A swipe of 40px on a stage 800px tall is short.
			Object.defineProperty(stage.firstElementChild, 'clientHeight', { value: 800 })

			press(stage, 'pointerDown', 100, 100, 0)

			press(stage, 'pointerMove', 100, 140, 1000)

			expect(stage).toHaveAttribute('data-raised')

			// A short, slow swipe puts the photo back, and the stage back under the controls.
			press(stage, 'pointerUp', 100, 140, 2000)

			expect(stage).not.toHaveAttribute('data-raised')

			expect(screen.getByRole('dialog')).toBeInTheDocument()
		})

		it('puts the photo back when the owner keeps the viewer open after a swipe to close', async () => {
			const onIndexChange = vi.fn()

			renderUI(<Gallery index={1} onIndexChange={onIndexChange} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			mockDomGeometry(present(stage.firstElementChild, 'track'), { clientHeight: 800 })

			press(stage, 'pointerDown', 100, 100, 0)

			press(stage, 'pointerMove', 100, 400, 1000)

			press(stage, 'pointerUp', 100, 400, 2000)

			expect(onIndexChange).toHaveBeenLastCalledWith(null)

			// The photo goes back in a microtask after the commit of the answer.
			await waitFor(() => expect(stage).not.toHaveAttribute('data-raised'))

			expect(centerPhoto()?.style.transform).toBe('none')

			expect(getSlot(document.body, 'lightbox-controls').parentElement).toHaveStyle({
				opacity: '1',
			})
		})

		it('moves the only photo with a swipe to the side, and not the track', () => {
			renderUI(<Gallery photos={photos.slice(0, 1)} defaultIndex={0} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const track = stage.firstElementChild as HTMLElement

			Object.defineProperty(track, 'clientHeight', { value: 800 })

			press(stage, 'pointerDown', 100, 100, 0)

			press(stage, 'pointerMove', 140, 100, 1000)

			expect(track.style.transform).toBe('')

			expect(centerPhoto()?.style.transform).toMatch(/^translate\(4\d/)

			expect(stage).toHaveAttribute('data-raised')
		})

		it('moves the focus to the other step button when a step disables the pressed one', async () => {
			const user = setupUser()

			renderUI(<Gallery defaultIndex={1} />)

			await user.click(screen.getByRole('button', { name: 'Next photo' }))

			expect(screen.getByRole('button', { name: 'Next photo' })).toHaveAttribute(
				'aria-disabled',
				'true',
			)

			expect(screen.getByRole('button', { name: 'Previous photo' })).toHaveFocus()
		})

		it('leaves a still placeholder for a thumbnail that does not load, and steps over its photo', () => {
			renderUI(<Gallery defaultIndex={0} />)

			const snow = present(
				screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
				'thumbnail',
			)

			fireEvent.error(snow)

			expect(screen.queryByRole('button', { name: 'Snow on a ridge' })).toBeNull()

			expect(screen.getByText('1 / 2')).toBeInTheDocument()

			fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

			expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')
		})

		it('hides the step controls with `controls={false}`, and still steps on the arrow keys', () => {
			renderUI(<Gallery defaultIndex={0} closable controls={false} />)

			expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()

			expect(screen.queryByRole('button', { name: 'Next photo' })).toBeNull()

			expect(screen.queryByText('1 / 3')).toBeNull()

			fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')
		})

		it('shows a row of thumbnails in place of the pill with `thumbnails`', () => {
			renderUI(<Gallery defaultIndex={0} thumbnails />)

			expect(screen.queryByRole('button', { name: 'Next photo' })).toBeNull()

			const row = getSlot(document.body, 'lightbox-controls').querySelectorAll(
				'button[aria-current]',
			)

			expect(row).toHaveLength(1)

			const thumbnails = screen
				.getAllByRole('button', { name: /Harbor|Snow|Field/ })
				.filter((button) => button.closest('[data-slot="lightbox-controls"]'))

			expect(thumbnails.map((button) => button.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])

			expect(thumbnails[0]).toHaveAttribute('aria-current', 'true')

			// A thumbnail shows its own copy of the photo.
			expect(thumbnails[1]?.querySelector('img')).toHaveAttribute('src', '/b-small.jpg')
		})

		it('shows the photo of a thumbnail that is not next to the current photo', () => {
			const onIndexChange = vi.fn()

			renderUI(<Gallery defaultIndex={0} thumbnails onIndexChange={onIndexChange} />)

			const controls = getSlot(document.body, 'lightbox-controls')

			fireEvent.click(present(controls.querySelectorAll('button')[2], 'thumbnail'))

			expect(onIndexChange).toHaveBeenLastCalledWith(2)

			expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')

			expect(controls.querySelector('[aria-current]')).toHaveAccessibleName('Field of poppies')
		})

		it('moves the focus along the row of thumbnails with the arrow keys', () => {
			renderUI(<Gallery defaultIndex={0} thumbnails />)

			const current = () =>
				present(
					getSlot(document.body, 'lightbox-controls').querySelector<HTMLElement>('[aria-current]'),
					'current thumbnail',
				)

			current().focus()

			fireEvent.keyDown(current(), { key: 'ArrowRight' })

			expect(current()).toHaveAccessibleName('Snow on a ridge')

			expect(current()).toHaveFocus()
		})
	})

	it('moves the tab stop of the row of thumbnails as the slide starts', () => {
		renderUI(<Gallery defaultIndex={0} thumbnails />)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

		// The slide runs, so the first photo is still in the center slot.
		expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')

		const current = getSlot(document.body, 'lightbox-controls').querySelector('[aria-current]')

		expect(current).toHaveAccessibleName('Snow on a ridge')

		expect(current).toHaveAttribute('tabindex', '0')
	})

	describe('zoom', () => {
		beforeEach(() => {
			stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)
		})

		it('zooms into the point of a double tap on the photo, and back out on the next', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			doubleTap(photo, 0)

			// The point under the tap stays under it: (200 - 50) / 300 of the width.
			expect(photo.style.transform).toBe('translate(-225px, -150px) scale(2.5)')

			expect(stage).toHaveAttribute('data-zoomed')

			doubleTap(photo, 1000)

			expect(photo.style.transform).toBe('none')

			expect(stage).not.toHaveAttribute('data-zoomed')
		})

		it('does not take two taps far apart in time as a double tap', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const photo = layOut(getSlot(document.body, 'lightbox-stage'))

			press(photo, 'pointerDown', 200, 400, 0)

			press(photo, 'pointerUp', 200, 400, 50)

			press(photo, 'pointerDown', 200, 400, 700)

			press(photo, 'pointerUp', 200, 400, 750)

			expect(photo.style.transform).toBe('')
		})

		it('scales the photo about the point between two fingers, then pans with the finger that stays', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			const first = { pointerId: 1, pointerType: 'touch' }

			const second = { pointerId: 2, pointerType: 'touch' }

			press(stage, 'pointerDown', 150, 400, 0, first)

			press(stage, 'pointerDown', 250, 400, 10, second)

			// The gap grows from 100px to 300px about (200, 400).
			press(stage, 'pointerMove', 350, 400, 20, second)

			press(stage, 'pointerMove', 50, 400, 30, first)

			expect(photo.style.transform).toBe('translate(-300px, -200px) scale(3)')

			press(stage, 'pointerUp', 350, 400, 40, second)

			press(stage, 'pointerMove', 100, 400, 50, first)

			expect(photo.style.transform).toBe('translate(-250px, -200px) scale(3)')

			press(stage, 'pointerUp', 100, 400, 60, first)

			expect(photo.style.transform).toBe('translate(-250px, -200px) scale(3)')

			expect(screen.getByRole('dialog')).toBeInTheDocument()
		})

		// While a pen presses, the touch of a palm is the primary touch. It does not pinch.
		it('does not pinch a pen press with a palm', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			const pen = { pointerId: 1, pointerType: 'pen' }

			const palm = { pointerId: 2, pointerType: 'touch', isPrimary: true }

			press(stage, 'pointerDown', 150, 400, 0, pen)

			press(stage, 'pointerDown', 250, 400, 10, palm)

			press(stage, 'pointerMove', 350, 400, 20, palm)

			press(stage, 'pointerMove', 50, 400, 30, pen)

			expect(photo.style.transform).not.toContain('scale')

			press(stage, 'pointerUp', 350, 400, 40, palm)

			press(stage, 'pointerUp', 50, 400, 50, pen)

			expect(photo.style.transform).not.toContain('scale')
		})

		it('pans a zoomed photo with a swipe, and does not step or close', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			doubleTap(photo, 0)

			press(stage, 'pointerDown', 300, 400, 1000)

			press(stage, 'pointerMove', 200, 300, 1100)

			press(stage, 'pointerUp', 200, 300, 1200)

			// The photo is shorter than the stage, so it stays in the middle on that axis.
			expect(photo.style.transform).toBe('translate(-325px, -150px) scale(2.5)')

			expect(centerPhoto()).toBe(photo)

			expect(screen.getByRole('dialog')).toBeInTheDocument()
		})

		it('holds a pan inside the stage when the finger lifts past its edge', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			doubleTap(photo, 0)

			press(stage, 'pointerDown', 200, 400, 1000)

			press(stage, 'pointerMove', 600, 400, 1100)

			// The left edge of the photo stops at the left edge of the stage.
			press(stage, 'pointerUp', 600, 400, 1200)

			expect(photo.style.transform).toBe('translate(-50px, -150px) scale(2.5)')
		})

		it('zooms with + and -, pans with the arrow keys while zoomed, and goes back to rest with 0', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			const dialog = screen.getByRole('dialog')

			// The zoom keeps the center of the stage, (200, 400), in place.
			fireEvent.keyDown(dialog, { key: '+' })

			expect(photo.style.transform).toBe('translate(-75px, -50px) scale(1.5)')

			expect(stage).toHaveAttribute('data-zoomed')

			// A key with a modifier is for the browser.
			fireEvent.keyDown(dialog, { key: '=', ctrlKey: true })

			expect(photo.style.transform).toBe('translate(-75px, -50px) scale(1.5)')

			// A pan stops where the right edge of the photo meets the right edge of the stage.
			fireEvent.keyDown(dialog, { key: 'ArrowRight' })

			expect(photo.style.transform).toBe('translate(-100px, -50px) scale(1.5)')

			expect(centerPhoto()).toBe(photo)

			fireEvent.keyDown(dialog, { key: '0' })

			expect(photo.style.transform).toBe('none')

			expect(stage).not.toHaveAttribute('data-zoomed')

			fireEvent.keyDown(dialog, { key: '+' })

			fireEvent.keyDown(dialog, { key: '-' })

			expect(photo.style.transform).toBe('none')

			// At rest, the arrow keys step.
			fireEvent.keyDown(dialog, { key: 'ArrowRight' })

			expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')
		})

		it('takes a zoomed photo back to rest when it steps away', () => {
			renderUI(<Gallery defaultIndex={1} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			doubleTap(photo, 0)

			fireEvent.click(screen.getByRole('button', { name: 'Next photo' }))

			expect(photo.style.transform).toBe('none')

			expect(stage).not.toHaveAttribute('data-zoomed')

			expect(centerPhoto()).toHaveAttribute('alt', 'Field of poppies')
		})

		it('takes a zoomed photo back to rest when a controlled index changes the photo', () => {
			const onIndexChange = vi.fn()

			const { rerender } = renderUI(<Gallery index={1} onIndexChange={onIndexChange} />)

			const stage = getSlot(document.body, 'lightbox-stage')

			const photo = layOut(stage)

			const dialog = screen.getByRole('dialog')

			fireEvent.keyDown(dialog, { key: '+' })

			expect(stage).toHaveAttribute('data-zoomed')

			rerender(<Gallery index={0} onIndexChange={onIndexChange} />)

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')

			// The photo that was zoomed is now beside the center, at rest.
			expect(photo.style.transform).toBe('none')

			expect(stage).not.toHaveAttribute('data-zoomed')

			// At rest, the arrow keys step and do not pan.
			fireEvent.keyDown(dialog, { key: 'ArrowRight' })

			expect(onIndexChange).toHaveBeenLastCalledWith(1)
		})
	})

	describe('flick speed', () => {
		// React reads a `timeStamp` of 0 as no time, so each press starts at 1s.

		it('steps on a fast flick that lifts at once', () => {
			const { stage } = openOnTrack(1000)

			press(stage, 'pointerDown', 600, 100, 1000)

			press(stage, 'pointerMove', 550, 100, 1025)

			press(stage, 'pointerMove', 500, 100, 1050)

			press(stage, 'pointerUp', 500, 100, 1060)

			expect(screen.getByText('2 / 3')).toBeInTheDocument()
		})

		it('does not step on a fast drag that holds still before the lift', () => {
			const { stage } = openOnTrack(1000)

			press(stage, 'pointerDown', 600, 100, 1000)

			press(stage, 'pointerMove', 550, 100, 1025)

			press(stage, 'pointerMove', 500, 100, 1050)

			// A still finger sends no moves. 100px is short of a fifth of the track.
			press(stage, 'pointerUp', 500, 100, 1550)

			expect(screen.getByText('1 / 3')).toBeInTheDocument()
		})

		it('does not read the jitter of one fast move at the end of a slow drag as a flick', () => {
			const { stage } = openOnTrack(1000)

			press(stage, 'pointerDown', 600, 100, 1000)

			for (let time = 100; time <= 1000; time += 100) {
				press(stage, 'pointerMove', 600 - time / 10, 100, 1000 + time)
			}

			// 1px in 1ms, as a mouse that reports at 1,000 Hz can give.
			press(stage, 'pointerMove', 499, 100, 2001)

			press(stage, 'pointerUp', 499, 100, 2002)

			expect(screen.getByText('1 / 3')).toBeInTheDocument()
		})
	})

	describe('swipe on the pill', () => {
		// React reads a `timeStamp` of 0 as no time, so each press starts at 1s.

		/** Opens the viewer at the photo `index` on a track 400px wide, and gives the pill and the track. */
		function openAt(index: number, props: Partial<Parameters<typeof Gallery>[0]> = {}) {
			const { track } = openOnTrack(400, { defaultIndex: index, ...props })

			const pill = present(screen.getByText(`${index + 1} / 3`).parentElement, 'pill')

			return { pill, track }
		}

		it('moves the photos with the finger, and steps at the lift past a fifth of the track', () => {
			const { pill, track } = openAt(0)

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 160, 700, 2000)

			expect(track.style.transform).toBe('translateX(-40px)')

			press(pill, 'pointerMove', 100, 700, 3000)

			press(pill, 'pointerUp', 100, 700, 4000)

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')

			expect(track.style.transform).toBe('none')
		})

		it('starts a swipe on a step button', () => {
			const { pill } = openAt(1)

			const previous = screen.getByRole('button', { name: 'Previous photo' })

			press(previous, 'pointerDown', 150, 700, 1000)

			press(pill, 'pointerMove', 250, 700, 2000)

			press(pill, 'pointerUp', 250, 700, 3000)

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')
		})

		it('slides back on a short, slow swipe', () => {
			const { pill, track } = openAt(0)

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 160, 700, 2000)

			press(pill, 'pointerUp', 160, 700, 3000)

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')

			expect(track.style.transform).toBe('none')
		})

		it('does not close or raise the stage on a swipe up or down', () => {
			const { pill } = openAt(1)

			const stage = getSlot(document.body, 'lightbox-stage')

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 200, 500, 1050)

			expect(stage).not.toHaveAttribute('data-raised')

			press(pill, 'pointerUp', 200, 400, 1060)

			expect(screen.getByRole('dialog')).toBeInTheDocument()

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')
		})

		// The one-axis touch rule: a finger that moves more across the pill is the
		// pan of the browser, so the press ends, and a later move steps nothing.
		it('moves no photo on a finger that swipes across the pill', () => {
			const { pill, track } = openAt(0)

			const touch = { pointerType: 'touch' }

			press(pill, 'pointerDown', 200, 700, 1000, touch)

			press(pill, 'pointerMove', 205, 680, 1050, touch)

			press(pill, 'pointerMove', 100, 680, 1100, touch)

			press(pill, 'pointerUp', 100, 680, 1150, touch)

			expect(track.style.transform).toBe('')

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')
		})

		// A mouse does not pan, so the touch rule does not hold its press.
		it('moves the photos with a mouse that starts across the pill', () => {
			const { pill, track } = openAt(0)

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 200, 680, 1050)

			press(pill, 'pointerMove', 160, 680, 1100)

			expect(track.style.transform).toBe('translateX(-40px)')

			press(pill, 'pointerUp', 160, 680, 1150)
		})

		it('steps in the reading order of a right-to-left stage', () => {
			const { pill } = openAt(0)

			// jsdom computes no inherited direction, so the stage states its own.
			screen.getByRole('dialog').style.direction = 'rtl'

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 300, 700, 2000)

			press(pill, 'pointerUp', 300, 700, 3000)

			expect(centerPhoto()).toHaveAttribute('alt', 'Snow on a ridge')
		})

		it('does not move the photos with `controls={{ swipe: false }}`', () => {
			const { pill, track } = openAt(0, { controls: { swipe: false } })

			press(pill, 'pointerDown', 200, 700, 1000)

			press(pill, 'pointerMove', 100, 700, 2000)

			press(pill, 'pointerUp', 100, 700, 3000)

			expect(track.style.transform).toBe('')

			expect(centerPhoto()).toHaveAttribute('alt', 'Harbor at dawn')
		})
	})

	describe('changes to the photos while open', () => {
		beforeEach(() => {
			stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)
		})

		it('closes and reports `null` when the open photo leaves `photos`, and does not open again', () => {
			const onIndexChange = vi.fn()

			const { rerender } = renderUI(<Gallery defaultIndex={2} onIndexChange={onIndexChange} />)

			expect(screen.getByRole('dialog')).toBeInTheDocument()

			rerender(
				<Gallery photos={photos.slice(0, 2)} defaultIndex={2} onIndexChange={onIndexChange} />,
			)

			expect(onIndexChange).toHaveBeenLastCalledWith(null)

			rerender(<Gallery defaultIndex={2} onIndexChange={onIndexChange} />)

			expect(screen.queryByRole('dialog')).toBeNull()

			// The thumbnail of the photo that left is not held empty.
			expect(
				screen.getByRole('button', { name: 'Field of poppies' }).querySelector('img'),
			).not.toHaveClass('opacity-0')
		})

		it('closes and reports `null` when the thumbnail of the open photo does not load', () => {
			const onIndexChange = vi.fn()

			renderUI(<Gallery defaultIndex={1} onIndexChange={onIndexChange} />)

			fireEvent.error(
				present(
					screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
					'thumbnail',
				),
			)

			expect(onIndexChange).toHaveBeenLastCalledWith(null)
		})
	})

	describe('accessibility', () => {
		describe('with reduced motion', () => {
			beforeEach(() => {
				stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)
			})

			it('announces the name and the place of the photo on a step, with or without the bar', () => {
				renderUI(<Gallery defaultIndex={0} controls={false} />)

				fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' })

				const live = present(document.querySelector('[aria-live="polite"]'), 'live region')

				expect(live).toHaveTextContent('Snow on a ridge, 2 of 3')
			})
		})

		it('names the placeholder of a thumbnail that does not load', () => {
			renderUI(<Gallery />)

			fireEvent.error(
				present(
					screen.getByRole('button', { name: 'Snow on a ridge' }).querySelector('img'),
					'thumbnail',
				),
			)

			expect(screen.getByRole('img', { name: 'Snow on a ridge' })).toHaveAttribute(
				'data-slot',
				'placeholder',
			)
		})

		/**
		 * Hydrates `photo`, whose image completed with no width, and whose decode
		 * gives `decoded`.
		 */
		async function hydrateComplete(decoded: () => Promise<void>, photo?: LightboxPhoto) {
			// The browser has no event left for React, only the state of the image.
			vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)

			// jsdom has no `decode`.
			const decode = vi.fn(decoded)

			HTMLImageElement.prototype.decode = decode

			onTestFinished(() => {
				Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
			})

			const { onRecoverableError } = hydrateServerRender(
				<Gallery photos={photo ? [photo] : photos.slice(0, 1)} />,
			)

			expect(onRecoverableError).not.toHaveBeenCalled()

			await act(async () => {})

			expect(decode).toHaveBeenCalled()
		}

		it('leaves a named placeholder for a thumbnail that failed before hydration', async () => {
			await hydrateComplete(() => Promise.reject(new DOMException('', 'EncodingError')))

			expect(screen.queryByRole('button', { name: 'Harbor at dawn' })).toBeNull()

			expect(screen.getByRole('img', { name: 'Harbor at dawn' })).toHaveAttribute(
				'data-slot',
				'placeholder',
			)
		})

		it('keeps the button of a photo whose thumbnail loaded before hydration with no size of its own', async () => {
			await hydrateComplete(() => Promise.resolve())

			expect(screen.getByRole('button', { name: 'Harbor at dawn' })).toBeEnabled()
		})

		it('leaves a named placeholder for a photo with no size whose thumbnail loaded with none before hydration', async () => {
			await hydrateComplete(() => Promise.resolve(), { src: '/d.svg', alt: 'Night market' })

			expect(screen.queryByRole('button', { name: 'Night market' })).toBeNull()

			expect(screen.getByRole('img', { name: 'Night market' })).toBeInTheDocument()
		})

		it('leaves a named placeholder for a photo with no size whose thumbnail loads with none', () => {
			const unsized = [{ src: '/d.svg', alt: 'Night market' }]

			renderUI(
				<Lightbox photos={unsized}>
					<LightboxTrigger index={0} />
				</Lightbox>,
			)

			const image = present(
				screen.getByRole('button', { name: 'Night market' }).querySelector('img'),
				'thumbnail',
			)

			Object.defineProperties(image, {
				naturalWidth: { value: 0 },
				naturalHeight: { value: 0 },
			})

			fireEvent.load(image)

			expect(screen.queryByRole('button', { name: 'Night market' })).toBeNull()

			expect(screen.getByRole('img', { name: 'Night market' })).toBeInTheDocument()
		})
	})
})

describe('Lightbox with details', () => {
	it('keeps the controls below the photo out of the gesture surface and leaves their keys alone', () => {
		renderUI(
			<Lightbox
				photos={photos.slice(0, 1)}
				index={0}
				details={{ content: <input aria-label="Note" />, fallback: 'No picture' }}
			/>,
		)

		const field = screen.getByRole('textbox', { name: 'Note' })

		expect(getSlot(document.body, 'lightbox-stage')).not.toContainElement(field)

		expect(fireEvent.keyDown(field, { key: 'ArrowRight' })).toBe(true)

		expect(fireEvent.keyDown(field, { key: '+' })).toBe(true)

		expect(screen.queryByText(/1 of 1/)).toBeNull()
	})

	it('gives the focus to the trigger of the details on close, and not to the last focus', async () => {
		const trigger = document.createElement('button')

		const last = document.createElement('button')

		document.body.append(trigger, last)

		onTestFinished(() => {
			trigger.remove()

			last.remove()
		})

		last.focus()

		const viewer = (index: number | null) => (
			<Lightbox
				photos={photos.slice(0, 1)}
				index={index}
				details={{ trigger, content: 'Tracks', fallback: 'No picture' }}
			/>
		)

		const { rerender } = renderUI(viewer(0))

		await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())

		rerender(viewer(null))

		await waitFor(() => expect(trigger).toHaveFocus())
	})

	it('closes the aside beside the photo on Escape before the viewer', () => {
		stubMatchMedia((query) => query === BESIDE_QUERY)

		const onIndexChange = vi.fn()

		const onClose = vi.fn()

		const viewer = (content: ReactNode) => (
			<Lightbox
				photos={photos.slice(0, 1)}
				index={0}
				onIndexChange={onIndexChange}
				details={{ content, fallback: 'No picture' }}
			/>
		)

		const { rerender } = renderUI(viewer(<LightboxAside onClose={onClose}>Tracks</LightboxAside>))

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

		expect(onClose).toHaveBeenCalledOnce()

		expect(onIndexChange).not.toHaveBeenCalled()

		// A closed aside stays in the page, because under the photo it always shows.
		rerender(
			viewer(
				<LightboxAside open={false} onClose={onClose}>
					Tracks
				</LightboxAside>,
			),
		)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

		expect(onClose).toHaveBeenCalledOnce()

		expect(onIndexChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	it('closes the viewer on Escape when the aside is under the photo', () => {
		const onIndexChange = vi.fn()

		const onClose = vi.fn()

		renderUI(
			<Lightbox
				photos={photos.slice(0, 1)}
				index={0}
				onIndexChange={onIndexChange}
				details={{
					content: <LightboxAside onClose={onClose}>Tracks</LightboxAside>,
					fallback: 'No picture',
				}}
			/>,
		)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

		expect(onClose).not.toHaveBeenCalled()

		expect(onIndexChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	it('falls back to the thumbnail and then the empty sleeve without dropping the details', () => {
		renderUI(
			<Lightbox
				photos={photos.slice(1, 2)}
				index={0}
				details={{ content: 'Tracks', fallback: 'Empty sleeve' }}
			/>,
		)

		const image = present(centerPhoto(), 'photo')

		fireEvent.error(image)

		expect(image).toHaveAttribute('src', '/b-small.jpg')

		fireEvent.error(image)

		expect(centerPhoto()).toBeNull()

		expect(screen.getByText('Empty sleeve')).toBeInTheDocument()

		expect(screen.getByText('Tracks')).toBeInTheDocument()
	})

	it('clears the zoom when the photo fails so the details can show again', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		renderUI(
			<Lightbox
				photos={photos.slice(0, 1)}
				index={0}
				details={{ content: 'Tracks', fallback: 'Empty sleeve' }}
			/>,
		)

		const stage = getSlot(document.body, 'lightbox-stage')
		const photo = layOut(stage)

		fireEvent.keyDown(screen.getByRole('dialog'), { key: '+' })

		expect(stage).toHaveAttribute('data-zoomed')

		fireEvent.error(photo)

		expect(stage).not.toHaveAttribute('data-zoomed')

		expect(screen.getByText('Empty sleeve')).toBeInTheDocument()
	})

	it('releases the thumbnail when the open panel changes to a different photo', () => {
		const thumbnail = document.createElement('img')
		const details = { thumbnail, content: 'Tracks', fallback: 'Empty sleeve' }

		const { rerender } = renderUI(
			<Lightbox photos={photos.slice(0, 1)} index={0} details={details} />,
		)

		expect(thumbnail.style.visibility).toBe('hidden')

		rerender(<Lightbox photos={photos.slice(1, 2)} index={0} details={details} />)

		expect(thumbnail.style.visibility).toBe('')

		expect(centerPhoto()).toHaveAttribute('src', '/b.jpg')

		// Opening another item during a return can reuse the mounted stage.
		const next = document.createElement('img')

		rerender(
			<Lightbox photos={photos.slice(1, 2)} index={0} details={{ ...details, thumbnail: next }} />,
		)

		expect(next.style.visibility).toBe('hidden')
	})

	it('keeps the details open without a photo', () => {
		renderUI(
			<Lightbox photos={[]} index={0} details={{ content: 'Tracks', fallback: 'Empty sleeve' }} />,
		)

		expect(screen.getByRole('dialog')).toHaveTextContent('Tracks')

		expect(screen.getByText('Empty sleeve')).toBeVisible()
	})
})
