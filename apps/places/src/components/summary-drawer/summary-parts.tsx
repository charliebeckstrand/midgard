import type { ReactElement, ReactNode } from 'react'
import { Icon } from 'ui/icon'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { ListItem } from 'ui/list'
import { Placeholder } from 'ui/placeholder'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Photo } from '../../types'
import { useDayText } from '../day-text'

/**
 * One fact about a record, with an icon that names the fact. The icon box is one
 * line high, so the icon stays on the first line when the text wraps. The fact
 * is centered on that line, so the middle of a fact that is not text, such as
 * a score, meets the middle of the icon.
 */
export function SummaryFact({ icon, children }: { icon: ReactElement; children: ReactNode }) {
	return (
		<Flex gap="sm" align="start" className="min-w-0">
			<Text as="span" tone="muted" className="flex h-lh shrink-0 items-center">
				<Icon icon={icon} />
			</Text>

			<div className="flex min-h-lh min-w-0 items-center wrap-break-word *:min-w-0">{children}</div>
		</Flex>
	)
}

/**
 * One record as a row of a list: its name, the lines under it, and an end slot
 * that sits in the middle of the two. A press opens the record.
 */
export function SummaryRow({
	name,
	meta,
	end,
	onOpen,
}: {
	name: string
	/** The lines under the name. They are spans, because the row is a button. */
	meta: ReactNode
	end?: ReactNode
	onOpen: () => void
}) {
	return (
		// The `onClick` marks the row interactive, which is where its
		// cursor, focus ring, and hover wash come from. The card variant's
		// wash is an opaque step, so a hovered row stays a surface over
		// the map rather than turning see-through to it. The content area
		// is a button, so Tab reaches each row and Enter opens it. Space opens
		// it too, but in a list that reorders, Space lifts the row.
		<ListItem as="button" type="button" onClick={onOpen}>
			{/* The end slot sits in the middle of the name and the lines under it. In a
			windowed list the row has a fixed height, and a row with fewer lines sits in
			its middle. The name stays on one line, so no row is taller than that height. */}
			<Flex as="span" justify="between" align="center" gap="sm" className="grow">
				<Stack as="span" gap="sm" className="min-w-0 text-left">
					<Text as="span" className="truncate font-medium">
						{name}
					</Text>

					{meta}
				</Stack>

				{end}
			</Flex>
		</ListItem>
	)
}

/**
 * A span of stored days on one line, such as `Oct 4 – 9, 2026`. The format
 * leaves out what the two days share, and a span of one day reads as that day.
 * It is a span, so it can go inside the button of a list row. A span that the
 * page read has the text of the server (see `useDayText`).
 */
export function DaySpan({ from, to }: { from: string; to: string }) {
	const text = useDayText().span(from, to)

	// A span that the page did not read has no text until hydration.
	if (text === undefined) {
		return <Placeholder as="span" pulse={false} className="inline-block h-[1lh] w-28 align-top" />
	}

	return <span>{text}</span>
}

/**
 * Photos in squares of 96 pixels. A press on a square raises its photo into a
 * `Lightbox`, which steps through the photos of the set.
 *
 * The squares and the viewer show the view of each photo, a copy that Mimir
 * makes at most 2048 px on its long side. A large original makes the browser
 * decode the photo again on each paint, and the page drops frames. The viewer
 * has a link that opens the original in a new tab.
 *
 * The size of a photo is not known before it loads. The `Lightbox` reads the
 * size from the thumbnail, and a placeholder pulses in the square until then.
 * A photo that does not load leaves a still placeholder, and the viewer steps
 * over it. The name of the record is the alt text because it is the one thing
 * known about the picture.
 *
 * Squares, stated on both axes, so every photo reads the same however it was
 * shot, and the row wraps them at any panel width. The fixed box also keeps
 * the text below in position while the photo loads. The trigger fills the box
 * with `object-fit: cover` and crops the overflow, which is what makes one size
 * honest for any aspect.
 */
export function SummaryPhotos({ photos, alt }: { photos: readonly Photo[]; alt: string }) {
	return (
		<Lightbox
			photos={photos.map((photo) => ({ src: photo.url, original: photo.originalUrl, alt }))}
			aria-label={`Photos of ${alt}`}
		>
			<Flex gap="sm" wrap>
				{photos.map((photo, index) => (
					<LightboxTrigger key={photo.key} index={index} className="size-24 shrink-0" />
				))}
			</Flex>
		</Lightbox>
	)
}
