'use client'

import { Heading } from 'ui/heading'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useSharedId } from '../../hooks/use-shared-id'
import { StartImport, StartRestore } from '../import-dialog'
import { StartFinder } from '../record-finder'
import { VinylDisc } from '../vinyl-disc'

/** A blank sleeve with its record half out, as in the share preview of the app. The record slides out once. */
function BlankSleeve() {
	return (
		<div aria-hidden="true" className="relative h-44 w-66">
			<div className="absolute top-1.5 right-0 rounded-full shadow-lg duration-1000 ease-out motion-safe:transition-transform motion-safe:starting:-translate-x-20">
				<VinylDisc note="black" className="size-41" />

				{/* The light on the grooves. */}
				<div className="absolute inset-0 rounded-full bg-conic-[from_-40deg,transparent_6%,var(--color-white)_12%,transparent_18%_56%,var(--color-white)_62%,transparent_68%] opacity-20" />
			</div>

			<div className="absolute inset-y-0 left-0 w-44 rounded-sm bg-linear-to-br from-zinc-50 to-zinc-200 shadow-xl ring-1 ring-black/5 ring-inset dark:from-zinc-700 dark:to-zinc-800 dark:ring-white/10" />
		</div>
	)
}

/** How the user adds the first record. */
function FirstSteps() {
	return (
		<Stack align="center" gap="lg" className="text-center">
			<Stack align="center" gap="xs">
				<Heading level={2} className="text-xl/8">
					Start your collection
				</Heading>

				<Text tone="muted">Scan a sleeve, or search for a record.</Text>
			</Stack>

			<Stack align="center" gap="sm">
				<StartFinder />

				<StartImport />

				<StartRestore />
			</Stack>
		</Stack>
	)
}

/** The page of a collection with no record. A shared page only tells that there is none. */
export function EmptyCollection() {
	const isShared = useSharedId() !== undefined

	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="xl">
				<BlankSleeve />

				{isShared ? <Text tone="muted">No records yet.</Text> : <FirstSteps />}
			</Stack>
		</Flex>
	)
}
