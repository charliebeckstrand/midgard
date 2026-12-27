import type { LucideIcon } from 'lucide-react'
import { cn } from 'ui/core'
import { Icon } from 'ui/icon'
import type { PlaceColor } from '../../types'

/** The tint and the ink of a tile in each color. */
const TILE_CLASSES: Readonly<Record<PlaceColor, string>> = {
	blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
	violet: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
	green: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
	rose: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
	amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
	sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
	red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
	zinc: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-700/60 dark:text-zinc-300',
}

/** The tint of a muted tile, which takes the place of the tint of its color. */
const MUTED_TINT = 'bg-zinc-100 dark:bg-zinc-700/60'

/** Props for {@link IndexTile}. */
export type IndexTileProps = {
	icon: LucideIcon
	color: PlaceColor
	/**
	 * Puts the ink of the color on a gray tint, for an icon that is the same on
	 * each row.
	 * @defaultValue false
	 */
	muted?: boolean
	/** The name of the icon, when the row does not say what it shows. */
	label?: string
}

/** The icon of a record on a tint of its color, or on gray, at the start of a row on a phone. */
export function IndexTile({ icon, color, muted = false, label }: IndexTileProps) {
	return (
		<span
			className={cn(
				'flex size-10 items-center justify-center rounded-lg',
				TILE_CLASSES[color],
				muted && MUTED_TINT,
			)}
		>
			<Icon icon={icon} size={20} label={label} />
		</span>
	)
}
