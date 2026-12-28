'use client'

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from 'ui/menu'
import { useSharedId } from '../../hooks/use-shared-id'
import type { RecordSort, SortDirection, SortKey } from '../../utilities/record-sort'
import { PRIVATE_KEY } from '../../utilities/record-sort'

/** The words of a direction, such as "A to Z". */
type Directions = Readonly<Record<SortDirection, string>>

const TEXT: Directions = { asc: 'A to Z', desc: 'Z to A' }

const DATE: Directions = { asc: 'Oldest first', desc: 'Newest first' }

const RANK: Directions = { asc: 'Lowest first', desc: 'Highest first' }

type SortChoice = {
	label: string
	directions: Directions
	/** The direction of the first pick. */
	first: SortDirection
}

/** Each key of the menu, in its order. */
const CHOICES: Readonly<Record<SortKey, SortChoice>> = {
	added: { label: 'Date added', directions: DATE, first: 'desc' },
	title: { label: 'Title', directions: TEXT, first: 'asc' },
	artist: { label: 'Artist', directions: TEXT, first: 'asc' },
	year: { label: 'Year', directions: DATE, first: 'asc' },
	label: { label: 'Label', directions: TEXT, first: 'asc' },
	number: { label: 'Number', directions: TEXT, first: 'asc' },
	format: {
		label: 'Format',
		directions: { asc: 'Smallest first', desc: 'Largest first' },
		first: 'desc',
	},
	condition: {
		label: 'Record condition',
		directions: { asc: 'Worst first', desc: 'Best first' },
		first: 'desc',
	},
	paid: { label: 'Price', directions: RANK, first: 'desc' },
	rating: { label: 'Rating', directions: RANK, first: 'desc' },
}

const KEYS = Object.keys(CHOICES) as SortKey[]

/** The keys of a shared page. */
const SHARED_KEYS = KEYS.filter((key) => key !== PRIVATE_KEY)

/** Props for {@link SortMenu}. */
export type SortMenuProps = {
	sort: RecordSort
	onSort: (sort: RecordSort) => void
	className?: string
}

/** The menu that orders the collection. Its button is an icon on a phone, and the order in words on a wider screen. */
export function SortMenu({ sort, onSort, className }: SortMenuProps) {
	const keys = useSharedId() !== undefined ? SHARED_KEYS : KEYS

	const { label, directions } = CHOICES[sort.by]

	const direction = directions[sort.direction]

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="flush" aria-label={`Sort: ${label}, ${direction}`} className={className}>
					<Icon icon={sort.direction === 'asc' ? <ArrowUpNarrowWide /> : <ArrowDownWideNarrow />} />

					<span className="max-sm:hidden">{sort.by === 'added' ? direction : label}</span>
				</Button>
			</MenuTrigger>

			<MenuContent title="Sort">
				{keys.map((by) => (
					<MenuItem
						key={by}
						checked={by === sort.by}
						onAction={() => by === sort.by || onSort({ by, direction: CHOICES[by].first })}
					>
						<MenuLabel>{CHOICES[by].label}</MenuLabel>
					</MenuItem>
				))}

				<MenuSeparator />

				{(['asc', 'desc'] as const).map((to) => (
					<MenuItem
						key={to}
						checked={to === sort.direction}
						onAction={() => onSort({ by: sort.by, direction: to })}
					>
						<MenuLabel>{directions[to]}</MenuLabel>
					</MenuItem>
				))}
			</MenuContent>
		</Menu>
	)
}
