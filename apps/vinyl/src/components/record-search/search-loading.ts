import type { CommandPaletteLoadingOptions } from 'ui/command-palette'

/** The look of the field while the rows of a search are still to come: a ripple in the Aurora colors. */
export const SEARCH_LOADING: CommandPaletteLoadingOptions = {
	variant: 'ripple',
	color: 'aurora',
	label: 'Searching',
}
