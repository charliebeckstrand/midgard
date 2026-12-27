'use client'

import { Check } from 'lucide-react'
import { useId, useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/color-panel'
import { keyByOccurrence } from '../../utilities/key-by-occurrence'
import { colorMessages } from './color-messages'
import { colorHueName, hexToHsva, hsvaToHex } from './color-utilities'
import { useColorPanelContext } from './context'

type ColorSwatchesProps = {
	/** Hex presets to render. */
	swatches: readonly string[]
}

/**
 * Preset color chips as a radio group; the chip that matches the current color is checked.
 *
 * @remarks
 * Each chip is a label around a native radio, so the browser gives the group
 * one Tab stop and the arrow keys. The checked chip draws a check mark, so the
 * current preset does not show by its hue only. A custom color checks no chip.
 * An empty value also checks no chip, so a press of the black chip chooses black.
 * When the list repeats a color, only the first chip of that color is checked.
 * The radios have no form owner, so an enclosing native form does not submit
 * the checked chip. A preset that is not hex paints its chip, but the chip sets
 * no color and is never checked. In development, the component warns of each
 * such preset.
 *
 * @internal
 */
export function ColorSwatches({ swatches }: ColorSwatchesProps) {
	const intl = useIntl()

	const { hsva, empty, setHsva, disabled, readOnly } = useColorPanelContext()

	const name = useId()

	// Parse once per preset list, not once per render: an area or slider drag
	// re-renders the panel every frame and the hexes never change with it. A
	// color that the list repeats takes its occurrence in its key, so each key is unique.
	const parsedSwatches = useMemo(
		() =>
			keyByOccurrence(swatches).map(({ key, value }) => {
				const parsed = hexToHsva(value)

				// The hex of the parse, for the match below.
				return { key, swatch: value, parsed, hex: parsed && hsvaToHex(parsed, true) }
			}),
		[swatches],
	)

	// A preset that is not hex fails with no signal, so warn in development. The
	// text changes only with the rejected presets, so a new array of the same
	// presets does not warn again.
	const nonHexWarning = useMemo(() => {
		const rejected = parsedSwatches.flatMap(({ swatch, parsed }) =>
			parsed ? [] : [JSON.stringify(swatch)],
		)

		return rejected.length > 0
			? `ColorPanel: \`swatches\` takes hex colors only (#rgb, #rgba, #rrggbb, #rrggbbaa). These presets do not parse: ${rejected.join(', ')}. Their chips paint, but they set no color and are never checked.`
			: ''
	}, [parsedSwatches])

	useDevWarning(nonHexWarning !== '', nonHexWarning)

	// One radio of a group can be checked, so a repeated color checks its first chip only.
	// Two colors match when their hexes match, alpha included, so a hue or a
	// saturation that does not show has no effect. The current color converts one
	// time for each render. An empty value paints black, but black is not chosen.
	const currentHex = empty ? null : hsvaToHex(hsva, true)

	const checkedKey = parsedSwatches.find(({ hex }) => hex === currentHex)?.key

	return (
		<div
			data-slot="color-swatches"
			role="radiogroup"
			aria-label={intl.formatMessage(colorMessages.swatches)}
			// ARIA defines `aria-readonly` on the group. The panel refuses the write,
			// and React keeps the checked radio.
			aria-readonly={ariaAttr(readOnly)}
			className={k().swatches}
		>
			{parsedSwatches.map(({ key, swatch, parsed }) => (
				<label
					key={key}
					data-slot="color-swatch"
					className={k().swatch.base}
					style={{ backgroundColor: swatch }}
				>
					<input
						type="radio"
						// The `name` of ColorPanel binds a ui Form, not a native form, so a
						// native form must not submit these radios. An empty `form` gives each radio no form owner. The radios stay one
						// group, because they have the same name and no form owner.
						form=""
						name={name}
						value={swatch}
						// The name is a coarse name of the color and the hex code. A preset
						// that is not hex has no color to name, so its name is the preset. A
						// translation keeps the hex code as it is.
						aria-label={
							parsed
								? intl.formatMessage(colorMessages.swatch, {
										hue: colorHueName(parsed),
										hex: swatch.toUpperCase(),
									})
								: swatch
						}
						translate="no"
						checked={key === checkedKey}
						disabled={disabled}
						className="sr-only"
						onChange={() => parsed && setHsva(parsed)}
					/>
					{key === checkedKey && (
						<>
							<Glyph
								icon={Check}
								data-slot="color-swatch-halo"
								className={k().swatch.halo}
								strokeWidth={6}
							/>
							<Glyph
								icon={Check}
								data-slot="color-swatch-check"
								className={k().swatch.check}
								strokeWidth={3}
							/>
						</>
					)}
				</label>
			))}
		</div>
	)
}
