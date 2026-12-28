'use client'

import { FileText } from 'lucide-react'
import { Button } from 'ui/button'
import { Card } from 'ui/card'
import { DialogBody, DialogFooter } from 'ui/dialog'
import { Field, Message } from 'ui/fieldset'
import { FileUploadButton } from 'ui/file-upload'
import { useA11yAnnouncements } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { ProgressBar } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useMatches } from '../../queries/catalog-queries'
import type { ImportedRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import type { ImportEntry } from '../../utilities/import-records'
import { importDraft, matchQuery } from '../../utilities/import-records'
import { formatRecordCount } from '../../utilities/record-count'
import { CoverArt } from '../cover-art'
import { REFUSED } from './file-picker'
import type { PickedFile } from './use-file-pick'
import { useFilePick } from './use-file-pick'

/** How many records the preview shows. They are enough to know the file by. */
const SHOWN = 4

/** The file, its number of records, and the button that takes another one. */
function FileCard({ file, onPick }: { file: PickedFile; onPick: (file: PickedFile) => void }) {
	const upload = useFilePick(onPick)

	return (
		<Field>
			<Card>
				<Flex align="center" gap="md">
					<Icon icon={<FileText />} />

					<div className="min-w-0 grow">
						<Text className="truncate font-medium">{file.name}</Text>

						<Text tone="muted">{formatRecordCount(file.total)}</Text>
					</div>

					<FileUploadButton {...upload} variant="plain">
						Change
					</FileUploadButton>
				</Flex>
			</Card>

			{upload.invalid && <Message severity="error">{REFUSED}</Message>}
		</Field>
	)
}

/** A record that the import adds. Its cover shows when the catalog finds it. */
function RecordRow({ record: { title, artist, cover } }: { record: ImportedRecord }) {
	const src = cover === undefined || cover.kind === 'photo' ? undefined : coverUrl(cover, 250)

	return (
		<li className="py-1.5">
			<Flex align="center" gap="md">
				<CoverArt src={src} className="size-10" />

				<div className="min-w-0">
					<Text className="truncate">{title}</Text>

					<Text tone="muted" className="truncate">
						{artist}
					</Text>
				</div>
			</Flex>
		</li>
	)
}

/** How far the search for the records is, and a second try when MusicBrainz stays busy. */
function MatchProgress({
	search,
	total,
}: {
	search: ReturnType<typeof useMatches>
	total: number
}) {
	const { matches, isError, failureCount, refetch } = search

	return (
		<Stack gap="sm">
			<Flex justify="between" align="center" gap="md">
				<Text role="status">
					{isError
						? 'MusicBrainz is busy.'
						: failureCount > 0
							? 'MusicBrainz is busy. Trying again.'
							: 'Finding covers'}
				</Text>

				{isError ? (
					<Button variant="soft" onClick={() => void refetch()}>
						Try again
					</Button>
				) : (
					<Text tone="muted" className="shrink-0 tabular-nums">
						{matches.length} of {total}
					</Text>
				)}
			</Flex>

			<ProgressBar aria-label="Finding covers" value={matches.length} max={total} color="blue" />
		</Stack>
	)
}

/** Props for {@link ImportPreview}. */
export type ImportPreviewProps = {
	file: PickedFile
	/** Fires with another file. */
	onPick: (file: PickedFile) => void
	/** Whether the records are on their way to the collection. */
	importing: boolean
	/** Adds the records. */
	onImport: (entries: ImportEntry[]) => void
	onClose: () => void
}

/** What a file adds to the collection: its first new records, and the number of the others. */
export function ImportPreview({ file, onPick, importing, onImport, onClose }: ImportPreviewProps) {
	const { records, others, total } = file

	const search = useMatches(records.map(matchQuery))

	const { matches, isMatching } = search

	const entries = records.map((record, index) => ({ record, match: matches[index] ?? null }))

	const count = formatRecordCount(records.length)

	const heldCount = total - others - records.length

	const bareCount = isMatching ? 0 : matches.filter((match) => match?.cover === undefined).length

	useA11yAnnouncements(isMatching || records.length === 0 ? undefined : `${count} ready`)

	return (
		<>
			<DialogBody>
				<Stack gap="lg">
					<FileCard file={file} onPick={onPick} />

					{records.length === 0 ? (
						<Text>Nothing new to add.</Text>
					) : (
						<ul>
							{entries.slice(0, SHOWN).map((entry) => (
								<RecordRow key={entry.record.row} record={importDraft(entry)} />
							))}
						</ul>
					)}

					<Stack gap="xs">
						{records.length > SHOWN && <Text tone="muted">And {records.length - SHOWN} more</Text>}
						{heldCount > 0 && <Text tone="muted">{heldCount} already in your collection</Text>}
						{others > 0 && <Text tone="muted">{others} not on vinyl</Text>}
						{bareCount > 0 && <Text tone="muted">{bareCount} without a cover</Text>}
					</Stack>

					{isMatching && <MatchProgress search={search} total={records.length} />}
				</Stack>
			</DialogBody>

			<DialogFooter>
				<Flex gap="sm" justify="end" full>
					<Button variant="plain" onClick={onClose}>
						Cancel
					</Button>

					<Button
						disabled={isMatching || records.length === 0}
						loading={importing}
						onClick={() => onImport(entries)}
					>
						Import {count}
					</Button>
				</Flex>
			</DialogFooter>
		</>
	)
}
