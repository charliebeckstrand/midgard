'use client'

import { Field, Label } from '../../components/fieldset'
import { Swatch } from '../../components/swatch'
import { cn } from '../../core/cn'
import { focusToneClass } from '../../core/focus/root'
import { useIntl } from '../../primitives/intl/context'
import { appearanceMessages } from './appearance-messages'
import { ChoiceListbox } from './choice-listbox'
import { useAppearance, useFocusScope } from './context'
import type { FocusLook } from './focus-look'

/** The ink of a swatch: the focus colors of its look, as a focus ring paints them. */
const INK = 'text-focus-600 dark:text-focus-500'

/**
 * The swatch of `look`: a dot in the colors that the focus ring takes, in
 * light and in dark. A CSS color paints the ring on light and on dark, so its
 * dot takes the color itself, inline. In `color`, a CSS color with the name of
 * a palette slot, such as `'red'`, would paint the slot. A preset gives the
 * dot its class. The aurora class marks an ancestor of the dot, because the
 * `focus-hue` utility turns the hue only under that class. The ancestor takes the
 * swatch slot, because the row of an option spaces its direct children.
 */
function focusSwatch(look: FocusLook) {
	if ('color' in look) return <Swatch shape="circle" style={{ color: look.color }} />

	if (look.tone === 'aurora') {
		return (
			<span data-slot="swatch" className={cn(focusToneClass('aurora'), 'flex')}>
				<Swatch shape="circle" className={cn(INK, 'focus-hue')} />
			</span>
		)
	}

	return <Swatch shape="circle" className={cn(focusToneClass(look.tone), INK)} />
}

/**
 * The Focus picker of {@link AppearanceSettings}. It offers "Default" and the
 * presets of the `focus` of the nearest `AppearanceProvider`, each with a dot
 * in the colors of its focus ring. Without presets, it offers "Default",
 * "Aurora", and the built-in presets. A built-in look has a translated name,
 * and a preset of the app has the name that the app gives.
 *
 * The dialog of `AppearanceSettings` shows this picker. Give it elsewhere,
 * such as on a settings page, to let the reader pick the focus ring there.
 *
 * @remarks Throws outside an `AppearanceProvider`.
 */
export function AppearanceFocusField() {
	const { focus, setFocus } = useAppearance()

	const scope = useFocusScope()

	const intl = useIntl()

	const options = scope.options.map((option) => ({
		value: option.value,
		label: option.message ? intl.formatMessage(option.message) : (option.name ?? option.value),
		swatch: focusSwatch(option.look),
	}))

	return (
		<Field>
			<Label>{intl.formatMessage(appearanceMessages.focus)}</Label>
			<ChoiceListbox options={options} value={focus} onValueChange={setFocus} />
		</Field>
	)
}
