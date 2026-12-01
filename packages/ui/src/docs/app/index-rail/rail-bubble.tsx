import { cn, dataAttr } from 'ui/core'
import { Icon } from 'ui/icon'
import { useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import { sen } from '../../../recipes/kiso/index.ts'
import { sectionLabel } from '../app-messages.ts'
import { sectionIcon } from '../section-icon.tsx'
import type { RailEntry } from './model.ts'

/**
 * The bubble of a gesture or of a mouse on the index rail, at the side of the
 * rail. A dot has no letter, and a touch covers the mark under the finger, so
 * the bubble shows the `entry` of the gesture or of the mouse: the icon of its section, and its letter
 * or the name of its section. Its center is `at` px from the top of the track.
 *
 * The bubble is 0.5rem from the track with a fine pointer, as a tooltip is from
 * its trigger. With a coarse pointer it is 2rem from the track, so that the
 * finger on the rail does not cover it.
 */
export function RailBubble({
	entry,
	visible,
	at,
}: {
	entry: RailEntry | undefined
	visible: boolean
	at: number
}) {
	const intl = useIntl()

	return (
		<Flex
			as="span"
			align="center"
			justify="center"
			gap="sm"
			data-slot="index-rail-bubble"
			data-visible={dataAttr(visible && entry !== undefined)}
			style={{ top: at }}
			className={cn(
				'pointer-events-none absolute end-full me-2 h-12 min-w-12 -translate-y-1/2 scale-75 whitespace-nowrap rounded-full bg-zinc-900 ps-3 pe-4 font-semibold text-white opacity-0 shadow-lg transition-[opacity,scale] duration-150 ease-out data-visible:scale-100 data-visible:opacity-100 motion-reduce:transition-none pointer-coarse:me-8 dark:bg-white dark:text-zinc-900',
				entry?.letter === undefined ? 'text-base' : 'text-xl',
				sen.forced.outline,
			)}
		>
			{/* The icon tells the section of a letter, as `C` of the components from `C` of the modules. */}
			{entry && (
				<>
					<Icon icon={sectionIcon(entry.section)} size={20} />
					{entry.letter ?? sectionLabel(intl, entry.section)}
				</>
			)}
		</Flex>
	)
}
