import { Check } from 'lucide-react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'

/** The ring around a picture that the user chose. */
export const PICKED_RING = 'outline-2 outline-offset-2 outline-blue-600 dark:outline-blue-500'

/** Props for {@link PickMark}. */
export type PickMarkProps = {
	/** Whether the user chose the cover. A cover that the user can choose has an empty circle. */
	picked: boolean
	/** The place and the size of the mark, such as `end-1.5 top-1.5 size-6`. */
	className?: string
}

/** The mark on a cover that the user chose, or can choose. It has no text, so the control around it tells the state. */
export function PickMark({ picked, className }: PickMarkProps) {
	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'rounded-full',
				// The dark fill and the dark edge keep the circle clear on a white cover.
				picked
					? 'bg-blue-600 text-white'
					: 'border-2 border-white bg-zinc-950/40 ring-1 ring-zinc-950/25',
				className,
			)}
		>
			{picked && <Icon icon={<Check />} size="sm" />}
		</Flex>
	)
}
