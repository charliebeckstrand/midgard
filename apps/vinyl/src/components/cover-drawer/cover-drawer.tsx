'use client'

import { Check, Upload } from 'lucide-react'
import type { Ref } from 'react'
import { useEffect, useRef } from 'react'
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB, PHOTO_TYPES, PHOTO_TYPE_NAMES } from 'shared/photos'
import { cn } from 'ui/core'
import { Drawer, DrawerBody, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import type { FileRejection } from 'ui/file-upload'
import { FileUploadDrop } from 'ui/file-upload'
import { useHeldOnClose } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useToast } from 'ui/toast'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useCoveredPressings, useRelease } from '../../queries/catalog-queries'
import type { CatalogCover, VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { readerRegion } from '../../utilities/reader-region'
import { CoverArt } from '../cover-art'
import { LoadingGrid } from '../loading-grid'
import { Trail } from '../trail'
import type { CoverOption } from './cover-options'
import { coverOptions, sameCover } from './cover-options'
import type { CoverChoice } from './use-choose-cover'
import { useChooseCover } from './use-choose-cover'

/** Props for {@link CoverDrawer}. */
export type CoverDrawerProps = {
	/** The record to choose a cover for, or `undefined` to close the drawer. */
	record?: VinylRecord
	onClose: () => void
}

/** A cover to choose. A press chooses it. */
function CoverTile({
	option: { cover, lines },
	chosen,
	disabled,
	onChoose,
	ref,
}: {
	option: CoverOption
	chosen: boolean
	disabled: boolean
	onChoose: () => void
	ref?: Ref<HTMLButtonElement>
}) {
	return (
		<button
			ref={ref}
			type="button"
			aria-pressed={chosen}
			// The native attribute takes the focus away while a save runs.
			aria-disabled={disabled}
			onClick={() => disabled || onChoose()}
			className="min-w-0 scroll-m-4 rounded-xs text-start focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus-600 focus-visible:focus-hue dark:focus-visible:outline-focus-500"
		>
			<Stack gap="sm">
				<span className="relative">
					<CoverArt
						src={coverUrl(cover, 500)}
						className={cn(
							'aspect-square w-full',
							chosen && 'outline-2 outline-offset-2 outline-blue-600 dark:outline-blue-500',
						)}
					/>

					{chosen && (
						<Flex
							as="span"
							justify="center"
							align="center"
							className="absolute end-1.5 top-1.5 size-6 rounded-full bg-blue-600 text-white"
						>
							<Icon icon={<Check />} size="sm" />
						</Flex>
					)}
				</span>

				<span>
					{lines.map((line) => (
						<Text key={line} as="span" size="sm" tone="muted" className="block truncate">
							{line}
						</Text>
					))}
				</span>
			</Stack>
		</button>
	)
}

/** What a refused file says. The first picture of a drop is the cover, so a picture past it says nothing. */
const REFUSALS: Readonly<Record<FileRejection['reason'], string | undefined>> = {
	type: `Use a ${PHOTO_TYPE_NAMES}.`,
	size: `Use an image of ${MAX_PHOTO_MB} MB or less.`,
	count: undefined,
}

/** The last tile, which takes a picture of the user. A press opens the picker, and a drop gives the picture. */
function UploadTile({
	uploading,
	disabled,
	onUpload,
}: {
	uploading: boolean
	disabled: boolean
	onUpload: (file: File) => void
}) {
	const { toast } = useToast()

	const refuse = (rejected: FileRejection[]) => {
		const title = rejected.map(({ reason }) => REFUSALS[reason]).find(Boolean)

		if (title) toast({ severity: 'error', title })
	}

	return (
		<Field className="min-w-0">
			<Stack gap="sm">
				<FileUploadDrop
					accept={PHOTO_TYPES.join(',')}
					maxSize={MAX_PHOTO_BYTES}
					value={null}
					// The native attribute takes the focus away while a save runs.
					readOnly={disabled}
					onAccept={([file]) => file && onUpload(file)}
					onReject={refuse}
					// The tile is too narrow for the message, so a toast shows it, and the tile keeps no error.
					invalidMessage={null}
					invalid={false}
					className="aspect-square h-auto rounded-xs"
				>
					{uploading ? <LoadingGrid label="Uploading" /> : <Icon icon={<Upload />} size="lg" />}
				</FileUploadDrop>

				{/* A press on the text opens the picker too, as a press on the text of a cover chooses it. */}
				<Label>
					<Text as="span" size="sm">
						Upload cover
					</Text>
				</Label>
			</Stack>
		</Field>
	)
}

type CoversQuery = ReturnType<typeof useCoveredPressings> | ReturnType<typeof useRelease>

/** Whether an answer can still come. A record that the user wrote asks the catalog nothing, so its query is idle. */
function isAwaited({ isPending, fetchStatus }: CoversQuery): boolean {
	return isPending && fetchStatus !== 'idle'
}

/** What the drawer says while a cover can still come, and when it has none to show. */
function CoversNote({ query, isEmpty }: { query: CoversQuery; isEmpty: boolean }) {
	const { isError, failureCount } = query

	const isWaiting = isAwaited(query)

	if (isWaiting && failureCount === 0) return <LoadingGrid label="Loading covers" />

	if (!isWaiting && !isError && !isEmpty) return null

	return (
		<Text role="status" tone="muted">
			{isWaiting && 'MusicBrainz is busy. Trying again.'}

			{isError && (isEmpty ? "Couldn't load the covers." : "Couldn't load every cover.")}

			{!isWaiting && !isError && 'No covers for this album.'}
		</Text>
	)
}

/**
 * The content of the drawer: the covers of the album, and then the upload of a
 * picture. The title is a trail that leads back to the record.
 */
function CoverPanel({ record, onClose }: { record: VinylRecord; onClose: () => void }) {
	const { recordHref } = useCollectionAddress()

	const pressings = useCoveredPressings(record.releaseGroupId)

	// The list leaves out a pressing with no cover of its own, and one past its limit.
	const isUnlisted = pressings.data?.every(({ id }) => id !== record.releaseId) ?? false

	const release = useRelease(isUnlisted ? record.releaseId : undefined)

	/** The last read that can still give a cover. */
	const query = isUnlisted ? release : pressings

	// The cover on record waits for the list, so that it does not show alone and then move to its place.
	const isWaiting = isAwaited(pressings)

	const options = isWaiting
		? []
		: coverOptions(record, pressings.data ?? [], release.data?.cover, readerRegion())

	const isEmpty = options.length === 0

	const choose = useChooseCover(record.id)

	// The record is the one that opened the drawer, so a saved choice shows until the drawer closes.
	const chosen = choose.isPending || choose.isSuccess ? choose.variables : record.cover

	const chosenRef = useRef<HTMLButtonElement>(null)

	// The cover on record can be far down a long list.
	useEffect(() => {
		if (!isWaiting) chosenRef.current?.scrollIntoView({ block: 'nearest' })
	}, [isWaiting])

	const isChosen = (cover: CatalogCover) => !(chosen instanceof File) && sameCover(chosen, cover)

	const save = (choice: CoverChoice) => choose.mutate(choice, { onSuccess: onClose })

	return (
		<>
			<DrawerHeader closable>
				<DrawerTitle className="sr-only">Choose cover</DrawerTitle>

				<Trail
					className="text-base/7"
					steps={[
						{ label: record.title, link: { href: recordHref(record.id), onPick: onClose } },
						{ label: 'Choose cover' },
					]}
				/>
			</DrawerHeader>

			<DrawerBody>
				<Stack gap="xl">
					{!isWaiting && (
						<Columns columns={{ initial: 3, sm: 4, lg: 6 }} gap="lg" align="start">
							{options.map((option) => (
								<CoverTile
									key={option.cover.id}
									option={option}
									ref={isChosen(option.cover) ? chosenRef : undefined}
									chosen={isChosen(option.cover)}
									disabled={choose.isPending}
									onChoose={() => save(option.cover)}
								/>
							))}

							{/* The tile waits for the last cover, so that it does not move under a press. */}
							{!isAwaited(query) && (
								<UploadTile
									uploading={choose.isPending && chosen instanceof File}
									disabled={choose.isPending}
									onUpload={save}
								/>
							)}
						</Columns>
					)}

					<CoversNote query={query} isEmpty={isEmpty} />
				</Stack>
			</DrawerBody>
		</>
	)
}

/** The drawer that changes the cover of a record. A choice saves at once, and closes it. */
export function CoverDrawer({ record, onClose }: CoverDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit" footer={false}>
				{shown && <CoverPanel key={shown.id} record={shown} onClose={onClose} />}
			</DrawerPanel>
		</Drawer>
	)
}
