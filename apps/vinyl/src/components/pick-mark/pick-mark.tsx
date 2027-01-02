import { Check } from 'lucide-react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'

/** The ring around a picture that the user chose. */
export const PICKED_RING = 'outline-2 outline-offset-2 outline-blue-600 dark:outline-blue-500'

/** Props for {@link PickMark}. */
export type PickMarkProps = {
	/** Whether the user chose the record. One that the user can choose has an empty circle. */
	picked: boolean
}

/**
 * The circle at the start of the title of a record while the user selects, with a check in it for a
 * record that the user chose. It has no text, so the control around it tells the state.
 */
export function PickMark({ picked }: PickMarkProps) {
	return (
		<Flex
			as="span"
			justify="center"
			align="center"
			aria-hidden="true"
			className={cn(
				'size-5 shrink-0 rounded-full',
				picked ? 'bg-blue-600 text-white' : 'border-2 border-zinc-500',
			)}
		>
			{picked && <Icon icon={<Check />} size="sm" />}
		</Flex>
	)
}
