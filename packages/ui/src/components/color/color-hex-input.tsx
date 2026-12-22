'use client'

import { Copy } from 'lucide-react'
import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react'
import { useIdScope } from '../../hooks/use-id-scope'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { isComposing } from '../../utilities/is-composing'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { ControlContext, useControl } from '../control/context'
import { CopyButton } from '../copy-button'
import { Label } from '../fieldset'
import { Input } from '../input'
import { ColorEyedropper } from './color-eyedropper'
import { colorMessages } from './color-messages'
import { hexToHsva, hsvaToHex } from './color-utilities'
import { useColorPanelContext } from './context'
import { useColorField } from './use-color-field'

/** A 3 or 4 digit shorthand hex, with an optional `#`. */
const SHORT_HEX = /^#?[0-9a-f]{3,4}$/i

/**
 * Hex entry with an eyedropper and a copy affordance, two-way bound to the
 * panel's color. The eyedropper comes before the copy button, so the copy
 * button keeps its place when the eyedropper shows after hydration.
 * A 6 or 8 digit hex commits as the reader types it. A 3 or 4 digit shorthand
 * commits on blur and on Enter, but not on a blur of the window.
 *
 * @remarks The hex input and its label are sub-parts, not the field control.
 * They opt out of an enclosing `<Control>` / `<Field>`, so they do not take
 * its label id, `required`, `aria-describedby` or validation state. They keep
 * its variant.
 *
 * @internal
 */
export function ColorHexInput() {
	const intl = useIntl()

	const { hsva, setHsva, alpha, disabled, readOnly } = useColorPanelContext()

	const control = useControl()

	const id = useIdScope().sub('hex')

	const hex = hsvaToHex(hsva, alpha).slice(1)

	const { draftProps, setDraft } = useColorField({ hex })

	const draft = draftProps('hex')

	// A 3 or 4 digit draft is also the start of a 6 or 8 digit hex, so only a
	// full hex commits while the reader types. A shorthand commits on blur
	// and on Enter.
	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		const raw = event.target.value

		setDraft('hex', raw)

		if (SHORT_HEX.test(raw.trim())) return

		const parsed = hexToHsva(raw)

		if (parsed) setHsva(parsed)
	}

	const commitShorthand = (raw: string) => {
		const parsed = SHORT_HEX.test(raw.trim()) ? hexToHsva(raw) : null

		if (parsed) setHsva(parsed)

		return parsed
	}

	const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
		if (!isWindowBlur(event)) commitShorthand(event.target.value)

		draft.onBlur(event)
	}

	// The default of Enter stays, so Enter submits an enclosing form.
	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key !== 'Enter' || isComposing(event)) return

		const parsed = commitShorthand(event.currentTarget.value)

		if (parsed) setDraft('hex', hsvaToHex(parsed, alpha).slice(1))
	}

	return (
		<ControlContext value={undefined}>
			<Label className="sr-only" htmlFor={id}>
				{intl.formatMessage(colorMessages.hex)}
			</Label>

			{/* A hex code reads left to right in each direction, as CodeBlock reads code. So an RTL
			    ancestor must not move the '#' prefix to the right or the copy button to the left. */}
			<div dir="ltr">
				<Input
					{...draft}
					id={id}
					onChange={handleChange}
					onBlur={handleBlur}
					onKeyDown={handleKeyDown}
					disabled={disabled}
					readOnly={readOnly}
					variant={control?.variant}
					data-slot="color-hex-input"
					prefix="#"
					spellCheck={false}
					autoComplete="off"
					className="font-mono uppercase"
					suffix={
						<>
							{!disabled && !readOnly && <ColorEyedropper />}

							<CopyButton
								text={`#${hex}`}
								icon={<Glyph icon={Copy} />}
								aria-label={intl.formatMessage(colorMessages.copyHex)}
							/>
						</>
					}
				/>
			</div>
		</ControlContext>
	)
}
