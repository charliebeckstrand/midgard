import type { FlexProps } from 'ui/structure/flex'
import { Flex } from 'ui/structure/flex'
import { items } from '../items.ts'

export default function FlexPlayground(props: FlexProps) {
	return (
		<div className="flex h-20 overflow-hidden rounded-lg border border-zinc-950/10 p-2 dark:border-white/10">
			<Flex
				className="rounded-md border border-dashed border-zinc-400 p-1 dark:border-zinc-600"
				{...props}
			>
				{items.map((item) => (
					<div
						key={item}
						className="flex h-7 items-center rounded-md bg-zinc-950/5 px-2 text-sm dark:bg-white/10"
					>
						{item}
					</div>
				))}
			</Flex>
		</div>
	)
}
