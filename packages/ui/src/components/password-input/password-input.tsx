'use client'

import { Eye, EyeOff } from 'lucide-react'
import { useControllableFlag } from '../../hooks/use-controllable'
import { keepFocusOnPress } from '../../primitives/focus/focus-press'
import { useFormPrivateField } from '../../primitives/form/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { IconButton } from '../icon-button'
import type { InputProps } from '../input'
import { Input } from '../input'

const messages = defineMessages({
	show: {
		id: 'ui.passwordInput.show',
		defaultMessage: 'Show password',
		description:
			'The fixed name and tooltip of the toggle button that shows or hides the text of a password field. The pressed state tells if the text shows.',
	},
})

/** Props for {@link PasswordInput}: {@link InputProps} (less `type`/`suffix`) plus the reveal state and its toggle. */
export type PasswordInputProps = Omit<InputProps, 'type' | 'suffix'> & {
	/** Renders the suffix show/hide toggle. Pass `false` to suppress it. @defaultValue true */
	toggle?: boolean
	/**
	 * Shows the password as plain text. Use it with `onVisibleChange` to keep
	 * the reveal in the state of the caller, for example to show two fields
	 * from one switch. A disabled field masks the password while this is `true`.
	 * @defaultValue Uncontrolled, with `defaultVisible` as the first state.
	 */
	visible?: boolean
	/**
	 * Shows the password as plain text at mount, when `visible` is not set.
	 * @defaultValue false
	 */
	defaultVisible?: boolean
	/**
	 * Fires when the toggle asks to show or mask the password.
	 *
	 * A disabled field masks the password but keeps `visible`, so the mask does
	 * not fire this. A change of `visible` from the caller does not fire it.
	 */
	onVisibleChange?: (visible: boolean) => void
}

type ToggleProps = {
	visible: boolean
	onToggle: () => void
	label: string
	disabled?: boolean
}

/**
 * Suffix button for {@link PasswordInput} that toggles plaintext visibility.
 *
 * @remarks
 * Keeps a fixed `aria-label` and signals the state through `aria-pressed`, as
 * the APG toggle-button pattern tells. Screen readers do not reliably announce
 * a name change on the same control. The tooltip is the visible label of the
 * icon button, so it shows the same fixed text (WCAG 2.5.3). The icon shows
 * the state.
 * @internal
 */
function VisibilityToggle({ visible, onToggle, label, disabled }: ToggleProps) {
	return (
		<IconButton
			aria-label={label}
			tooltip
			icon={Eye}
			pressedIcon={EyeOff}
			animate={false}
			pressed={visible}
			onPressedChange={onToggle}
			// A press keeps the focus in the field, so the entry goes on.
			onMouseDown={keepFocusOnPress}
			// A locked scope, such as a submitting form, locks the reveal with the field.
			lockable
			disabled={disabled}
		/>
	)
}

/**
 * A password field with a button that shows or hides the password. A tooltip
 * labels the button. A press on it keeps the focus in the field. Suppress the button via `toggle={false}`. The field turns
 * off `autoCapitalize`, `autoCorrect`, and `spellCheck`, which act on the shown
 * password. A prop of the caller wins.
 */
export function PasswordInput({
	toggle = true,
	visible: visibleProp,
	defaultVisible,
	onVisibleChange,
	...props
}: PasswordInputProps) {
	const intl = useIntl()

	useFormPrivateField(useControlName(props.name))

	const [visible, setVisible] = useControllableFlag({
		value: visibleProp,
		defaultValue: defaultVisible,
		onValueChange: onVisibleChange,
	})

	// The toggle reads the resolution of the Input, so the two cannot diverge. A
	// disabled field disables the toggle and masks the value again, because the
	// value is out of play. A read-only field does neither: the value stays
	// visible but the user cannot edit it.
	const { disabled } = useControlProps({ disabled: props.disabled })

	const revealed = visible && !disabled

	return (
		<Input
			// The shown password is a text field, which a phone can capitalize or
			// correct, and a browser can spell-check.
			autoCapitalize="none"
			autoCorrect="off"
			spellCheck={false}
			{...props}
			// The events read the slot to mask the value while it shows as text, so
			// it comes after the spread (CONVENTIONS.md §3.9).
			data-slot="password-input"
			type={revealed ? 'text' : 'password'}
			suffix={
				toggle ? (
					<VisibilityToggle
						visible={revealed}
						onToggle={() => setVisible((prev) => !prev)}
						label={intl.formatMessage(messages.show)}
						disabled={disabled}
					/>
				) : undefined
			}
		/>
	)
}
