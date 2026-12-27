import { Disc3 } from 'lucide-react'
import { Heading } from 'ui/heading'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { StartFinder } from '../record-finder'

/** The page of a collection with no record. An empty sleeve stands in for the covers. */
export function EmptyCollection() {
	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="lg">
				<Flex
					justify="center"
					align="center"
					className="size-36 rounded-sm border border-zinc-950/10 bg-zinc-100 text-zinc-500 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-400"
				>
					<Icon icon={<Disc3 />} size={56} />
				</Flex>

				<Stack align="center" gap="sm" className="text-center">
					<Heading level={2} className="text-lg/7">
						Start your collection
					</Heading>

					<Text tone="muted" className="text-balance">
						Scan the barcode on a sleeve, or search by title.
					</Text>
				</Stack>

				<StartFinder />
			</Stack>
		</Flex>
	)
}
