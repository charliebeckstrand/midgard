import type { ReactNode } from 'react'
import { cn } from 'ui/core'
import { Heading } from 'ui/heading'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import type { RecordCover } from '../../types'
import { coverPhoto } from '../../utilities/cover-photo'
import { COVER_EDGE, CoverArt } from '../cover-art'

/** The cover, which opens in the viewer. A record with none has an empty sleeve. */
function CoverViewer({ cover, title }: { cover?: RecordCover; title: string }) {
	if (cover === undefined) return <CoverArt className="aspect-square w-full" />

	return (
		<Lightbox photos={[coverPhoto(cover, title, 'url')]} aria-label="Cover" closable>
			<LightboxTrigger className={cn('aspect-square w-full rounded-xs', COVER_EDGE)} />
		</Lightbox>
	)
}

/** Props for {@link TracksBox}. */
type TracksBoxProps = {
	/** Whether the box has the height of its tracks on a phone. */
	fit: boolean
	children: ReactNode
}

/**
 * The tracks under their heading. On a phone and a tablet, they are the last part. On a wide
 * screen, they are beside the cover and not higher than it, so tracks that load after the
 * drawer opens do not move it. Two things do: a first title that is too high for the cover,
 * and a last track that alone does not fit under the others.
 *
 * On a phone, the box then has a height that does not come from the tracks
 * (`contain-size`). It holds the heading, one line, and the top of a second one, which
 * tells that the list goes on. A longer list scrolls with the body.
 */
function TracksBox({ fit, children }: TracksBoxProps) {
	return (
		<Stack
			gap="md"
			className={cn(
				'max-lg:order-last md:max-lg:col-span-full lg:@container',
				!fit && 'max-md:contain-size max-md:h-22',
			)}
		>
			<Heading level={3} className="text-base/6">
				Tracks
			</Heading>

			<div>{children}</div>
		</Stack>
	)
}

/** Props for {@link RecordView}. */
export type RecordViewProps = {
	title: string
	cover?: RecordCover
	/** The tracks, or why they do not show. With `null`, the details take their place. */
	tracks: ReactNode
	/** Whether `tracks` has the tracks from the start. On a phone, the body is then as high as they need. */
	tracksReady?: boolean
	/** The details: what tells the record apart, and its facts. */
	children: ReactNode
}

/**
 * The body of an album or a record: its cover, its tracks, and its details.
 *
 * On a wide screen, the tracks are beside the cover, and the details are on the
 * right. On a tablet, the details are beside the cover, and the tracks are under the two.
 * On a phone, the details are under the cover, so a long list of tracks does not hide them.
 */
export function RecordView({
	title,
	cover,
	tracks,
	tracksReady = false,
	children,
}: RecordViewProps) {
	const trackless = tracks === null

	return (
		<Columns columns={{ initial: 1, md: 2, lg: 3 }} gap="xl" align="start">
			<ColumnsItem span={{ initial: 1, lg: trackless ? 1 : 2 }} className="max-lg:contents">
				<Columns
					columns={{ initial: 1, lg: trackless ? 1 : 2 }}
					gap="xl"
					align="start"
					className="max-lg:contents"
				>
					<CoverViewer cover={cover} title={title} />

					{!trackless && <TracksBox fit={tracksReady}>{tracks}</TracksBox>}
				</Columns>
			</ColumnsItem>

			{children}
		</Columns>
	)
}
