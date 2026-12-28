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
import type { ImportResult } from '../../queries/import-queries'
import { useImportRecords } from '../../queries/import-queries'
import { leaveOutHeld, leaveOutKnown, matchQuery } from '../../utilities/import-records'
import { formatRecordCount } from '../../utilities/record-count'
import { REFUSED } from './file-picker'
import type { PickedFile } from './use-file-pick'
import { useFilePick } from './use-file-pick'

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

						<Text tone="muted">{formatRecordCount(file.records.length + file.others)}</Text>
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
	/** Fires when the collection has the records, also after the dialog closes, and with a part of them after a failure. */
	onAdded: (result: ImportResult) => void
	onClose: () => void
}

/** What a file adds to the collection: how many records are new, and how many are not. */
export function ImportPreview({ file, onPick, onAdded, onClose }: ImportPreviewProps) {
	const { records, others, held } = file

	const send = useImportRecords(onAdded)

	const wanted = leaveOutKnown(records, held)

	const search = useMatches(wanted.map(matchQuery))

	const { matches, isMatching } = search

	const found = new Map(wanted.map((record, index) => [record, matches[index]]))

	const entries = records.map((record) => ({ record, match: found.get(record) ?? null }))

	// A match can tell that the collection has the record under another name.
	const fresh = leaveOutHeld(entries, held)

	const count = formatRecordCount(fresh.length)

	const heldCount = records.length - fresh.length

	const bareCount = isMatching ? 0 : fresh.filter(({ match }) => !match?.cover).length

	useA11yAnnouncements(isMatching || fresh.length === 0 ? undefined : `${count} ready`)

	return (
		<>
			<DialogBody>
				<Stack gap="lg">
					<FileCard file={file} onPick={onPick} />

					<Stack gap="xs">
						{fresh.length > 0 ? (
							<Text tone="muted">{fresh.length} new</Text>
						) : (
							!isMatching && <Text>Nothing new to add.</Text>
						)}
						{heldCount > 0 && <Text tone="muted">{heldCount} already in your collection</Text>}
						{others > 0 && <Text tone="muted">{others} not on vinyl</Text>}
						{bareCount > 0 && <Text tone="muted">{bareCount} without a cover</Text>}
					</Stack>

					{isMatching && <MatchProgress search={search} total={wanted.length} />}
				</Stack>
			</DialogBody>

			<DialogFooter>
				<Flex gap="sm" justify="end" full>
					<Button variant="plain" onClick={onClose}>
						Cancel
					</Button>

					<Button
						disabled={isMatching || fresh.length === 0}
						loading={send.isPending}
						// The callback of this call does not fire once the dialog closes, so it cannot close a later one.
						onClick={() =>
							send.mutate(
								{ entries, added: { recordIds: [], folderIds: [] } },
								{ onSuccess: onClose },
							)
						}
					>
						Import {count}
					</Button>
				</Flex>
			</DialogFooter>
		</>
	)
}
