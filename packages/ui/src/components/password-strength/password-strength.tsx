'use client'

import { Check, Dot } from 'lucide-react'
import type { ComponentProps } from 'react'
import { useId, useLayoutEffect } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useA11yLiveRegion } from '../../hooks/a11y/use-a11y-live-region'
import { Glyph } from '../../primitives/glyph/glyph'
import { IntlMessage } from '../../primitives/intl'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage, defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageDescriptor } from '../../primitives/intl/types'
import { k } from '../../recipes/kata/password-strength'
import { useControl } from '../control/context'
import { Icon } from '../icon'
import type { PasswordRule, PasswordStrengthChange, StrengthLevel } from './use-password-strength'
import { usePasswordStrength } from './use-password-strength'

const messages = defineMessages({
	ruleLength: {
		id: 'ui.passwordStrength.ruleLength',
		defaultMessage: 'At least 8 characters',
		description: 'A password rule: the password has 8 characters or more.',
	},
	ruleUppercase: {
		id: 'ui.passwordStrength.ruleUppercase',
		defaultMessage: 'One uppercase letter',
		description: 'A password rule: the password has an uppercase letter.',
	},
	ruleNumber: {
		id: 'ui.passwordStrength.ruleNumber',
		defaultMessage: 'One number',
		description: 'A password rule: the password has a digit.',
	},
	ruleSymbol: {
		id: 'ui.passwordStrength.ruleSymbol',
		defaultMessage: 'One symbol',
		description: 'A password rule: the password has a character that is not a letter or a digit.',
	},
	empty: {
		id: 'ui.passwordStrength.empty',
		defaultMessage: 'Empty',
		description: 'The strength of a password field with no text.',
	},
	weak: {
		id: 'ui.passwordStrength.weak',
		defaultMessage: 'Weak',
		description: 'The lowest strength of a password.',
	},
	fair: {
		id: 'ui.passwordStrength.fair',
		defaultMessage: 'Fair',
		description: 'The second strength of a password, of four.',
	},
	good: {
		id: 'ui.passwordStrength.good',
		defaultMessage: 'Good',
		description: 'The third strength of a password, of four.',
	},
	strong: {
		id: 'ui.passwordStrength.strong',
		defaultMessage: 'Strong',
		description: 'The highest strength of a password.',
	},
	meter: {
		id: 'ui.passwordStrength.meter',
		defaultMessage: 'Password strength',
		description: 'The name of the meter that shows the strength of a password.',
	},
	met: {
		id: 'ui.passwordStrength.met',
		defaultMessage: 'met',
		description: 'Read after a password rule that the password passes.',
	},
	notMet: {
		id: 'ui.passwordStrength.notMet',
		defaultMessage: 'not met',
		description: 'Read after a password rule that the password does not pass.',
	},
})

/** The text of the live region: the subject, then the name of the level. */
const statusMessage = defineMessage<{ level: string }>({
	id: 'ui.passwordStrength.status',
	defaultMessage: 'Password strength: {level}',
	description:
		'The status message that a screen reader reads when the strength changes. The level is the name of the strength, for example "Fair".',
})

/**
 * Default rule set: at least 8 characters and at least one uppercase letter,
 * digit, and symbol. The rules read Unicode classes, so a letter of any script
 * is a letter and not a symbol, and a digit of any script is a digit. The
 * symbol rule reads a combining mark as part of its letter. The label of each
 * rule shows in the language of the reader.
 */
export const defaultPasswordRules: readonly PasswordRule[] = [
	{
		id: 'length',
		label: <IntlMessage message={messages.ruleLength} />,
		test: (value) => value.length >= 8,
	},
	{
		id: 'uppercase',
		label: <IntlMessage message={messages.ruleUppercase} />,
		test: (value) => /\p{Lu}/u.test(value),
	},
	{
		id: 'number',
		label: <IntlMessage message={messages.ruleNumber} />,
		test: (value) => /\p{Nd}/u.test(value),
	},
	{
		id: 'symbol',
		label: <IntlMessage message={messages.ruleSymbol} />,
		test: (value) => /[^\p{L}\p{M}\p{Nd}]/u.test(value),
	},
]

/** The levels of the meter, from weak to strong. */
const strengthLevels = ['weak', 'fair', 'good', 'strong'] as const

/** The name of each level. */
const levelMessages = {
	empty: messages.empty,
	weak: messages.weak,
	fair: messages.fair,
	good: messages.good,
	strong: messages.strong,
} satisfies Record<StrengthLevel, MessageDescriptor>

/**
 * Props for {@link PasswordStrength}. The root `<div>` takes the rest. The meter
 * renders its own content, so it takes no children.
 */
export type PasswordStrengthProps = Omit<ComponentProps<'div'>, 'children'> & {
	/** Password evaluated against `rules`; read-only, the meter never writes back. */
	value: string
	/**
	 * Rules evaluated against `value`; their pass ratio sets the level.
	 * @defaultValue {@link defaultPasswordRules}
	 */
	rules?: readonly PasswordRule[]
	/**
	 * Renders the per-rule checklist below the meter. In a `Field` or a
	 * `Control`, the checklist is also a description of the field.
	 * @defaultValue true
	 */
	checklist?: boolean
	/**
	 * Fires when the strength changes, and on the first render. See
	 * {@link PasswordStrengthChange} for the payload.
	 *
	 * @remarks
	 * Fired from an effect after commit, gated so an unchanged level doesn't
	 * re-fire; see {@link usePasswordStrength}.
	 */
	onStrengthChange?: (strength: PasswordStrengthChange) => void
}

/**
 * A strength meter and a rule checklist for a password. It checks the `value`
 * against a set of `rules`. Renders a native `meter` with the level as its
 * value text, beside a decorative four-segment bar. A live region announces
 * each change as "Password strength: <level>", and the component reports the
 * level via `onStrengthChange`.
 *
 * @remarks
 * Put the meter in the `Field` of the password input. The rule checklist then
 * joins the `aria-describedby` of the input, as a `Description` does, so a
 * screen reader reads the rules and the state of each rule on the field. Outside
 * a `Field` or a `Control`, the checklist describes nothing.
 */
export function PasswordStrength({
	value,
	rules = defaultPasswordRules,
	checklist = true,
	onStrengthChange,
	className,
	...props
}: PasswordStrengthProps) {
	const intl = useIntl()

	const { results, level } = usePasswordStrength({ value, rules, onStrengthChange })

	const liveLabel = useA11yLiveRegion({ className: k({ level }).label })

	const activeCount = level === 'empty' ? 0 : strengthLevels.indexOf(level) + 1

	const label = intl.formatMessage(levelMessages[level])

	const rulesId = useId()

	// The rules are the instructions of the field, so the checklist registers
	// as a description while it renders (WCAG 3.3.2).
	const registerDescription = useControl()?.registerDescription

	useLayoutEffect(
		() => (checklist ? registerDescription?.(rulesId) : undefined),
		[checklist, registerDescription, rulesId],
	)

	return (
		<div data-slot="password-strength" {...props} className={cn(k().base, className)}>
			{/* A native meter cannot draw the segments, so it carries the value for AT, and the segment row is decorative. */}
			<meter
				value={activeCount}
				min={0}
				max={strengthLevels.length}
				aria-valuetext={label}
				aria-label={intl.formatMessage(messages.meter)}
				className="sr-only"
			/>
			<div aria-hidden="true" className={k().meter}>
				{strengthLevels.map((strengthLevel, index) => (
					<div
						key={strengthLevel}
						data-slot="password-strength-segment"
						data-active={dataAttr(index < activeCount)}
						className={k({ level: index < activeCount ? level : 'empty' }).segment}
					/>
				))}
			</div>
			{/* The live region reads the full status, so the level word has a
			    subject when the user hears it alone. The visible text is only
			    the level word. */}
			<div {...liveLabel}>
				<span className="sr-only">{intl.formatMessage(statusMessage, { level: label })}</span>
				<span aria-hidden="true">{label}</span>
			</div>
			{checklist && (
				<ul id={rulesId} className={k().rules}>
					{results.map(({ rule, passed }) => (
						<li
							key={rule.id}
							data-slot="password-strength-rule"
							data-passed={dataAttr(passed)}
							className={k().rule.base}
						>
							<Icon
								icon={passed ? <Glyph icon={Check} /> : <Glyph icon={Dot} />}
								className={k({ passed }).rule.icon}
							/>
							<span className={k({ passed }).rule.text}>{rule.label}</span>
							{/* Otherwise only the (decorative) icon and color convey pass/fail. */}
							<span className="sr-only">
								{', '}
								{intl.formatMessage(passed ? messages.met : messages.notMet)}
							</span>
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
