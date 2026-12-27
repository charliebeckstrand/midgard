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
import { useCoveredPressings } from '../../queries/catalog-queries'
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
			disabled={disabled}
			onClick={onChoose}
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

/** What the drawer says while it has no covers of the other pressings. */
function CoversNote({ query }: { query: ReturnType<typeof useCoveredPressings> }) {
	if (query.isError) return <Text tone="muted">Couldn't load the covers.</Text>

	if (query.failureCount > 0) return <Text tone="muted">MusicBrainz is busy. Trying again.</Text>

	return <Loading label="Loading covers" />
}

/** The content of the drawer: the covers of the album, and under them a picture of the user or no cover. */
function CoverPanel({ record, onClose }: { record: VinylRecord; onClose: () => void }) {
	const query = useCoveredPressings(record.releaseGroupId)

	const choose = useChooseCover(record.id)

	// A record that the user wrote has no album to read.
	const isRead = query.data !== undefined || record.releaseGroupId === undefined

	const options = coverOptions(record, query.data ?? [], readerRegion())

	const chosen = choose.isPending ? choose.variables : record.cover

	const save = (choice: CoverChoice) => choose.mutate(choice, { onSuccess: onClose })

	return (
		<>
			<DrawerHeader closable>
				<DrawerTitle>Choose cover</DrawerTitle>

				<DrawerDescription>{record.title}</DrawerDescription>
			</DrawerHeader>

			<DrawerBody>
				<Stack gap="xl">
					{options.length > 0 && (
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

					{!isRead && <CoversNote query={query} />}

					{isRead && options.length === 0 && <Text tone="muted">No covers for this album.</Text>}
				</Stack>
			</DrawerBody>

			<DrawerFooter>
				<Flex gap="sm" wrap>
					{record.cover !== undefined && (
						<Button variant="plain" disabled={choose.isPending} onClick={() => save(null)}>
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
