import { MapIcon } from 'lucide-react'
import { Icon } from 'ui/icon'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { countryLabel } from '../../utilities/country-labels'

/** Props for {@link RegionPicker}. */
type RegionPickerProps = {
	/** The regions that hold a row. */
	regions: readonly string[]
	/** The picked region, or `null` for all of them. */
	value: string | null
	onValueChange: (region: string | null) => void
}

/**
 * The region filter in the toolbar of an index. It shows only where there is a
 * choice to make: with every row in one region it would narrow to what is
 * already shown.
 *
 * "All regions" rather than the bar's "All states", because the index names the
 * column "Region" and answers in its own vocabulary.
 */
export function RegionPicker({ regions, value, onValueChange }: RegionPickerProps) {
	if (regions.length < 2) return null

	return (
		<Listbox<string>
			aria-label="Region"
			placeholder="All regions"
			clearable
			prefix={<Icon icon={<MapIcon />} />}
			// The toolbar is a size container. It stacks its row under `@lg`, and
			// there the filter fills the row, as the search above it does.
			className="w-full @lg:w-52"
			displayValue={countryLabel}
			value={value}
			onValueChange={onValueChange}
		>
			{regions.map((name) => (
				<ListboxOption key={name} value={name}>
					<ListboxLabel>{countryLabel(name)}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
