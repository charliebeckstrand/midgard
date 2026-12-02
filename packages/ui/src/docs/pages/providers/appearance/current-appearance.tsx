import { useHydrated } from 'ui/hooks'
import { type MessageDescriptor, useIntl } from 'ui/primitives/intl'
import { motionModes, sidebarModes, themeModes, useAppearance } from 'ui/providers/appearance'
import { densityLevels } from 'ui/providers/density'
import { Text } from 'ui/text'
import {
	DENSITY,
	MOTION,
	SIDEBAR,
	THEME,
} from '../../../../providers/appearance/appearance-storage.ts'

type Option<T> = { message: MessageDescriptor; value: T }

/** The choices of the server render: the fallback of each choice. */
const DEFAULTS = {
	theme: THEME.fallback,
	density: DENSITY.fallback,
	motion: MOTION.fallback,
	sidebar: SIDEBAR.fallback,
}

export default function CurrentAppearance() {
	const intl = useIntl()

	const appearance = useAppearance()

	// The text is markup, so the server render and the hydration render show
	// the defaults, and the render after hydration shows the stored choices.
	const hydrated = useHydrated()

	const { theme, density, motion, sidebar } = hydrated ? appearance : DEFAULTS

	// The name of a mode in the language of the reader.
	const getLabel = <T,>(options: Option<T>[], value: T) => {
		const option = options.find((candidate) => candidate.value === value)

		return option && intl.formatMessage(option.message)
	}

	return (
		<>
			<Text>Theme: {getLabel(themeModes, theme)}</Text>
			<Text>Density: {getLabel(densityLevels, density)}</Text>
			<Text>Motion: {getLabel(motionModes, motion)}</Text>
			<Text>Sidebar: {getLabel(sidebarModes, sidebar)}</Text>
		</>
	)
}
