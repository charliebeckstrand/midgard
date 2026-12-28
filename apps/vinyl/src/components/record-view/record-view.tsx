import type { ReactNode } from 'react'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import type { RecordCover } from '../../types'
import { coverPhoto } from '../../utilities/cover-photo'
import { CoverArt } from '../cover-art'

/** The cover, which opens in the viewer. A record with none has an empty sleeve. */
function CoverViewer({ cover, title }: { cover?: RecordCover; title: string }) {
	if (cover === undefined) return <CoverArt className="aspect-square w-full rounded-lg" />

	return (
		<Lightbox photos={[coverPhoto(cover, title, 500)]} aria-label="Cover" closable>
			<LightboxTrigger className="aspect-square w-full" />
		</Lightbox>
	)
}

/** Props for {@link RecordView}. */
export type RecordViewProps = {
	title: string
	cover?: RecordCover
	/** The tracks, or why they do not show. With `null`, the details take their place. */
	tracks: ReactNode
	/** The details: what tells the record apart, and its facts. */
	children: ReactNode
}

/**
 * The body of the drawer of a record: its cover, its tracks, and its details.
 *
 * On a wide screen, the tracks are beside the cover, at its center, and the
 * details are on the right. On a phone, the details are under the cover, so a
 * long list of tracks does not hide them.
 *
 * The tracks can load after the drawer opens. On a wide screen, they add no
 * height (`contain-size`), so the drawer and the cover do not move then. A list
 * that is longer than the cover starts at its top, and scrolls with the body.
 */
export function RecordView({ title, cover, tracks, children }: RecordViewProps) {
	const trackless = tracks === null

	return (
		<Columns columns={{ initial: 1, md: 3 }} gap="xl" align="start">
			<ColumnsItem span={{ initial: 1, md: trackless ? 1 : 2 }} className="max-md:contents">
				<Columns
					columns={{ initial: 1, md: trackless ? 1 : 2 }}
					gap="xl"
					align="center"
					className="max-md:contents"
				>
					<CoverViewer cover={cover} title={title} />

					{!trackless && (
						<div className="max-md:order-last md:flex md:flex-col md:justify-center-safe md:self-stretch md:contain-size">
							{tracks}
						</div>
					)}
				</Columns>
			</ColumnsItem>

			{children}
		</Columns>
	)
}
