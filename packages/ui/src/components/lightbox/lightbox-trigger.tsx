'use client'

import type { CSSProperties, ComponentProps, Ref } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/lightbox'
import { disabledProps } from '../button/button-constants'
import { useButtonHeldFocus } from '../button/use-button-held-focus'
import { Placeholder } from '../placeholder'
import { useLightboxContext } from './context'
import { getSize, getThumbnail } from './lightbox-utilities'

// Keep the fallback local. It must not give a size to the photo.
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='

/** Props for {@link LightboxTrigger}: the index of its photo, and the `<button>` attributes. */
export type LightboxTriggerProps = {
	/**
	 * The index of the photo in the `photos` of the root.
	 * @defaultValue 0
	 */
	index?: number
	/**
	 * Load the thumbnail only while this media query matches. Use the same
	 * query that shows the button. Outside it, a local pixel takes its place.
	 * @defaultValue Load the thumbnail at every screen width.
	 */
	thumbnailMedia?: string
	/** The `ref` of the button. */
	ref?: Ref<HTMLButtonElement>
} & Omit<ComponentProps<'button'>, 'children' | 'ref' | 'type'>

/**
 * The button of a {@link LightboxTrigger}, which keeps its focus when it
 * disables. It is a component of its own, so the record of the focus goes with
 * the button when a placeholder takes its place.
 *
 * @internal
 */
function TriggerButton({ disabled = false, onFocus, onBlur, ...props }: ComponentProps<'button'>) {
	const { held, focusProps } = useButtonHeldFocus(disabled, onFocus, onBlur)

	return <button {...props} type="button" {...focusProps} {...(held && disabledProps)} />
}

/**
 * The thumbnail of one photo of a {@link Lightbox}. It is a button that shows
 * the photo, and a press on it opens the viewer at that photo. The photo then
 * rises from the thumbnail to the stage, and it goes back into the thumbnail
 * when the viewer closes. The thumbnail is empty while its photo is up.
 *
 * The image fills the button with `object-fit: cover`. Without a size class,
 * the button takes the aspect ratio of the photo, and the full width of its
 * line in a flex or grid parent that stretches it. A block parent does not
 * stretch a button, so give the button a width there. A photo with no `width` and `height` gets a square box, because its
 * aspect ratio is not known before it loads. A size class on the button, such
 * as `aspect-video w-32`, crops the photo to that box. The alternative text of
 * the photo names the button.
 *
 * The viewer reads the size of a photo with no `width` and `height` from its
 * thumbnail when the thumbnail loads. Until then, a placeholder pulses in the
 * button, and the button is disabled. A thumbnail that does not load leaves a still
 * placeholder in the box of the button, and no button. The alternative text
 * of the photo names the placeholder.
 *
 * A photo that gets a new address can load again. A button that has the focus
 * when it disables keeps the focus, as a `Button` does (WCAG 2.4.3). It is
 * `aria-disabled` and cancels each activation. When it loses the focus, it
 * takes the native `disabled`.
 *
 * The button stamps `data-open` while the viewer shows its photo, and
 * `data-disabled` while it is disabled.
 *
 * @remarks A click opens the viewer, as a press on a `DialogTrigger` does. A
 * thumbnail is often in a page that scrolls, so a touch that starts a scroll
 * must not open it.
 */
export function LightboxTrigger({
	index = 0,
	thumbnailMedia,
	className,
	onClick,
	ref,
	...props
}: LightboxTriggerProps) {
	const { photos, shown, current, show, register, getLoad, record } = useLightboxContext()

	const photo = photos[index]

	if (!photo) return null

	const source = getThumbnail(photo)

	const load = getLoad(source)

	const ready = getSize(photo, load) !== undefined

	// The server knows the box of a photo only from its size. A photo with none
	// gets a square box, so the thumbnail does not move the layout when it loads.
	// The placeholder of a failed thumbnail has no image, so the size also goes
	// to the box as an aspect ratio.
	const sized = Boolean(photo.width && photo.height)

	const aspect = sized
		? ({ '--lightbox-aspect': `${photo.width} / ${photo.height}` } as CSSProperties)
		: undefined

	// A thumbnail that did not load, or that loaded with no size and gives the
	// photo none, leaves the photo with no box for the viewer.
	if (load === 'failed' || (load !== undefined && !ready)) {
		return (
			<Placeholder
				pulse={false}
				role={photo.alt ? 'img' : undefined}
				aria-label={photo.alt || undefined}
				aria-hidden={ariaAttr(!photo.alt)}
				style={{ ...aspect, ...props.style }}
				className={cn(k({ sized }).trigger.base, className)}
			/>
		)
	}

	const isPixel = (image: HTMLImageElement) => thumbnailMedia && image.currentSrc === PIXEL

	const thumbnail = (
		<img
			ref={(image) => {
				if (!image) return

				// An image that loaded or failed before hydration fires no event for
				// React. A width of 0 is not proof of a failure, because an SVG can have no
				// size of its own. The browser rejects the decode of an image that failed.
				if (image.complete && !isPixel(image)) {
					const { naturalWidth: width, naturalHeight: height } = image

					const load = () => record(source, { width, height })

					if (width > 0) load()
					else image.decode().then(load, () => record(source, 'failed'))
				}

				return register(index, image)
			}}
			src={thumbnailMedia ? PIXEL : source}
			alt={photo.alt}
			width={photo.width}
			height={photo.height}
			draggable={false}
			onLoad={(event) => {
				if (isPixel(event.currentTarget)) return

				const { naturalWidth: width, naturalHeight: height } = event.currentTarget

				record(source, { width, height })
			}}
			onError={() => record(source, 'failed')}
			className={k({ raised: shown === index || !ready }).trigger.image}
		/>
	)

	return (
		<TriggerButton
			ref={ref}
			data-slot="lightbox-trigger"
			{...props}
			disabled={!ready || props.disabled}
			data-open={dataAttr(current === index)}
			data-disabled={dataAttr(!ready || props.disabled === true)}
			onClick={composeEventHandlers(onClick, () => show(index))}
			aria-haspopup="dialog"
			style={{ ...aspect, ...props.style }}
			className={cn(k({ interactive: true, sized }).trigger.base, className)}
		>
			{ready ? null : <Placeholder className={k().trigger.placeholder} />}
			{thumbnailMedia ? (
				<picture className="contents rounded-[inherit]">
					<source media={thumbnailMedia} srcSet={source} />
					{thumbnail}
				</picture>
			) : (
				thumbnail
			)}
		</TriggerButton>
	)
}
