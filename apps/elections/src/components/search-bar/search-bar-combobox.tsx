'use client'

import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Fragment, useId } from 'react'
import { Combobox } from 'ui/combobox'
import { Icon } from 'ui/icon'
import { SearchBarField } from './search-bar'

/** Props for {@link SearchBarCombobox}. */
export type SearchBarComboboxProps = {
	/** What the search finds, such as `Search states`. It is the name and the placeholder of the field. */
	label: string
	/** Opens the option of a value. */
	onPick: (value: string) => void
	/** The options are not there yet. */
	loading?: boolean
	/** The options did not load. */
	disabled?: boolean
	/** The options, which read the query with `useComboboxDeferredQuery`. */
	children: ReactNode
}

/**
 * A search in a `SearchBar` whose pick opens a place or a race. The field keeps
 * no value, so it is empty again after a pick. It has the icon of a search and
 * no chevron, because a press on any part of it opens the options.
 */
export function SearchBarCombobox({
	label,
	onPick,
	loading,
	disabled,
	children,
}: SearchBarComboboxProps) {
	const id = useId()

	return (
		<SearchBarField>
			<Combobox<string>
				id={id}
				aria-label={label}
				placeholder={label}
				value={null}
				onValueChange={(value) => {
					if (value !== null) onPick(value)
				}}
				loading={loading}
				disabled={disabled}
				// The icon is a label, so a press on it focuses the field, and the focus opens the
				// options. The padding gives the icon the same place as in a SearchBarInput.
				prefix={
					<label htmlFor={id} className="flex cursor-pointer items-center self-stretch pe-1">
						<Icon icon={<Search />} />
					</label>
				}
				// An empty suffix takes the place of the chevron.
				suffix={<Fragment />}
				// The frame fills the height of the bar, so a press above or below the text opens the options too.
				className="grid h-full"
			>
				{children}
			</Combobox>
		</SearchBarField>
	)
}
