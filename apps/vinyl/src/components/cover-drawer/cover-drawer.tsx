'use client'

import { Check } from 'lucide-react'
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from 'shared/photos'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { FileUploadButton } from 'ui/file-upload'
import { useHeldOnClose } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Loading } from 'ui/loading'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCoveredPressings, useRelease } from '../../queries/catalog-queries'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { readerRegion } from '../../utilities/reader-region'
import { CoverArt } from '../cover-art'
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
}: {
	option: CoverOption
	chosen: boolean
	disabled: boolean
	onChoose: () => void
}) {
	return (
		<button
			type="button"
			aria-pressed={chosen}
			// The native attribute takes the focus away while a save runs.
			aria-disabled={disabled}
			onClick={() => disabled || onChoose()}
			className="min-w-0 rounded-xs text-start focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus-600 focus-visible:focus-hue dark:focus-visible:outline-focus-500"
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

/** What the drawer says while a cover can still come, and when it has none to show. */
function CoversNote({
	query: { isPending, isError, fetchStatus, failureCount },
	isEmpty,
}: {
	query: ReturnType<typeof useCoveredPressings> | ReturnType<typeof useRelease>
	isEmpty: boolean
}) {
	// A record that the user wrote asks the catalog nothing, so its query is idle.
	const isWaiting = isPending && fetchStatus !== 'idle'

	if (isWaiting && failureCount === 0) return <Loading label="Loading covers" />

	if (!isWaiting && !isError && !isEmpty) return null

	return (
		<Text role="status" tone="muted">
			{isWaiting && 'MusicBrainz is busy. Trying again.'}

			{isError && (isEmpty ? "Couldn't load the covers." : "Couldn't load every cover.")}

			{!isWaiting && !isError && 'No covers for this album.'}
		</Text>
	)
}

/** The content of the drawer: the covers of the album, and under them a picture of the user or no cover. */
function CoverPanel({ record, onClose }: { record: VinylRecord; onClose: () => void }) {
	const pressings = useCoveredPressings(record.releaseGroupId)

	// The list leaves out a pressing with no cover of its own, and one past its limit.
	const isUnlisted = pressings.data?.every(({ id }) => id !== record.releaseId) ?? false

	const release = useRelease(isUnlisted ? record.releaseId : undefined)

	const options = coverOptions(record, pressings.data ?? [], release.data?.cover, readerRegion())

	const isEmpty = options.length === 0

	const choose = useChooseCover(record.id)

	// The record is the one that opened the drawer, so a saved choice shows until the drawer closes.
	const chosen = choose.isPending || choose.isSuccess ? choose.variables : record.cover

	const save = (choice: CoverChoice) => choose.mutate(choice, { onSuccess: onClose })

	return (
		<>
			<DrawerHeader closable>
				<DrawerTitle>Choose cover</DrawerTitle>

				<DrawerDescription>{record.title}</DrawerDescription>
			</DrawerHeader>

			<DrawerBody>
				<Stack gap="xl">
					{!isEmpty && (
						<Columns columns={{ initial: 3, sm: 4, lg: 6 }} gap="lg" align="start">
							{options.map((option) => (
								<CoverTile
									key={option.cover.id}
									option={option}
									chosen={!(chosen instanceof File) && sameCover(chosen, option.cover)}
									disabled={choose.isPending}
									onChoose={() => save(option.cover)}
								/>
							))}
						</Columns>
					)}

					<CoversNote query={isUnlisted ? release : pressings} isEmpty={isEmpty} />
				</Stack>
			</DrawerBody>

			<DrawerFooter>
				<Flex gap="sm" wrap>
					{record.cover !== undefined && (
						<Button variant="plain" disabled={choose.isPending} onClick={() => save(undefined)}>
							No cover
						</Button>
					)}

					<FileUploadButton
						variant="outline"
						accept={PHOTO_TYPES.join(',')}
						maxSize={MAX_PHOTO_BYTES}
						value={null}
						disabled={choose.isPending}
						onAccept={([file]) => file && save(file)}
					>
						Use your own picture
					</FileUploadButton>
				</Flex>
			</DrawerFooter>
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
