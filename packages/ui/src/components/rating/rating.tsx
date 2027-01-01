'use client'

import { Star } from 'lucide-react'
import type { ComponentProps, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useControlLock } from '../../primitives/control/context'
import { isUnset } from '../../primitives/form/form-empty'
import { useFormValue } from '../../primitives/form/use-form-value'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { defineMessage, defineMessages } from '../../primitives/intl/intl-messages'
import { TouchTarget } from '../../primitives/touch'
import type { RatingVariants, scale } from '../../recipes/kata/rating'
import { k } from '../../recipes/kata/rating'
import { clamp } from '../../utilities/clamp'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { rangeKeys } from '../../utilities/range-keys'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'

/** How much of one star fills at `value`: the whole star below it, none above, the remainder on it. @internal */
function starFill(value: number, star: number): number {
	return clamp(value - (star - 1), 0, 1)
}

const messages = defineMessages({
	label: {
		id: 'ui.rating.label',
		defaultMessage: 'Rating',
		description: 'The name of a row of stars that gives a score, when no label names it.',
	},
})

/** The default readout, such as "4 out of 5 stars". */
const valueTextMessage = defineMessage<{ value: number; count: number }>({
	id: 'ui.rating.valueText',
	defaultMessage: '{value, number} out of {count, plural, one {# star} other {# stars}}',
	description:
		'The score of a star rating that a screen reader speaks, such as "4 out of 5 stars". The value can have a decimal part, such as 4.5.',
})

/**
 * The naming attributes of the display form. The consumer's name labels the
 * image, and the readout follows it through `aria-labelledby`. An `aria-label`
 * joins by a reference to the row itself, through the row's resolved id. With
 * no name from the consumer, the readout is the whole name.
 *
 * @internal
 */
function displayNaming(
	name: { label: string | undefined; labelledBy: string | undefined },
	ids: { row: string; value: string },
	valueText: string,
): { 'aria-label'?: string; 'aria-labelledby'?: string } {
	if (name.labelledBy) return { 'aria-labelledby': `${name.labelledBy} ${ids.value}` }

	if (name.label) {
		return { 'aria-label': name.label, 'aria-labelledby': `${ids.row} ${ids.value}` }
	}

	return { 'aria-label': valueText }
}

/** Props for {@link Rating}: the controllable value triad, the `count` of stars, the `size` step, the recipe `color`, and the read-only display form. */
export type RatingProps = RatingVariants & {
	/** Controlled value. `undefined` leaves the rating uncontrolled; `null` keeps it controlled with no score (CONVENTIONS §7.3). */
	value?: number | null
	/** Initial value when uncontrolled and not form-bound. */
	defaultValue?: number
	/** Fires when the score changes, with the new score, or `null` once it is cleared. */
	onValueChange?: (value: number | null) => void
	/**
	 * Stars in the row, which is also the highest score.
	 * @defaultValue 5
	 */
	count?: number
	/**
	 * The smallest change a reader can set. At `0.5`, each star has two halves:
	 * the start half sets the half score, and the end half sets the whole star.
	 * The arrow keys move one half at a time. The halves follow the reading
	 * direction, so they mirror in a right-to-left row. The display form draws
	 * any fraction and does not read this prop.
	 * @defaultValue 1
	 */
	step?: 1 | 0.5
	/**
	 * Binds the value to the enclosing Form field of this name (CONVENTIONS §7.2).
	 * It is not the native grouping name. The stars group under an id of their
	 * own, so two ratings bound to different fields never merge into one native
	 * group.
	 */
	name?: string
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the row a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * Shows the score and takes no input. The row renders as one `role="img"`,
	 * because a reader has no reason to walk five radios that answer nothing. Its
	 * name is the consumer's name followed by the {@link getValueText} readout.
	 * With no name, the readout is the whole name. The image keeps the
	 * `aria-describedby` ids. It takes no validation attributes, because
	 * `aria-invalid` is not a supported attribute of `role="img"`.
	 *
	 * It also renders a fraction: a whole star for each point, a part star for the
	 * remainder. A reader sets only the scores that {@link step} allows.
	 *
	 * A locked scope, such as a `Form` while a submit runs, makes the row
	 * read-only but keeps the form that it had. An interactive row keeps its
	 * radios, and the group sets `aria-readonly`, so the focus stays on its star.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Disables the rating.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Marks the score as required. The interactive form sets `aria-required` on
	 * its radiogroup. The display form takes no input, so it does not set it.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	required?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context. The display form of a
	 * {@link readOnly} rating takes no validation attributes.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Lets a click or a Space press on the current score clear it. A star rating has no other way
	 * back to "unrated", because every star a reader can reach sets a score.
	 *
	 * The stars recede while the pointer rests on the one that would clear them,
	 * so that click previews its result like every other one does. Without it the
	 * clearing star is the only star on the row that answers the pointer with the
	 * row already drawn. It is worst at a score of one, where the pointer sits on
	 * the only filled star and nothing at all moves. A touch has no hover, so it
	 * shows no preview. A key that sets or clears the score removes the preview,
	 * so the stars draw the score of the key until the pointer goes onto a star
	 * again.
	 * @defaultValue true
	 */
	clearable?: boolean
	/**
	 * The readout, for the score in the display form's accessible name and for
	 * each star's own name in the interactive one. Say what the stars mean where they mean
	 * something particular: `` (v) => `${v} of 5: ${LEVELS[v]}` ``.
	 * @defaultValue A readout such as "4 out of 5 stars", in the language of the reader.
	 */
	getValueText?: (value: number, count: number) => string
	/** Id for the row; resolves through the explicit prop, then an enclosing `<Control>` / `<Field>`. */
	id?: string
	/**
	 * Names the row when no `<Field>` / `<Label>` wraps it. A
	 * `role="radiogroup"` is not named by an enclosing `<fieldset>` legend, so a
	 * bare Rating needs one of these. The display form puts the
	 * {@link getValueText} readout after this name.
	 * @defaultValue `'Rating'`, in the language of the reader.
	 */
	'aria-label'?: string
	/**
	 * Ids of the elements that name the row, merged after the label of the
	 * enclosing Field. It wins over `aria-label`. The display form puts the
	 * {@link getValueText} readout after this name.
	 */
	'aria-labelledby'?: string
	/**
	 * Consumer-supplied `aria-describedby`, merged ahead of the field's
	 * registered description / error ids. Both forms keep it: the radiogroup
	 * and the display form's `role="img"`.
	 */
	'aria-describedby'?: string
	/**
	 * Overrides the `data-slot` attribute.
	 * @defaultValue 'rating'
	 */
	'data-slot'?: string
} & Omit<ComponentProps<'span'>, 'defaultValue' | 'color' | 'children' | 'role'>

/** The compose options of the row handlers: the bookkeeping runs whatever the consumer does. */
const ungated = { checkForDefaultPrevented: false }

/**
 * A row of stars that shows a score. The score is out of
 * {@link RatingProps.count}.
 *
 * Interactive, it is a `role="radiogroup"` over one native `<input type="radio">`
 * per star. Arrow keys, focus, and the announced position therefore come from
 * the platform, rather than from key handlers of its own. It is `Slider`'s
 * bargain, for the same reason. `readOnly` and `disabled` drop the radios and
 * render one `role="img"`. A locked scope keeps them (see
 * {@link RatingProps.readOnly}). Its name is the consumer's name, then the
 * readout. The readout is necessary, because color and shape alone do not
 * carry a score (WCAG 1.4.1).
 *
 * Binds to an enclosing Form field by `name`. An uncontrolled rating goes back
 * to `defaultValue` on a native form reset, also while it is `readOnly` or
 * `disabled`, and `onValueChange` reports it. Resolves `id` / `disabled` /
 * `readOnly` / `required` / `invalid` from an enclosing `<Control>` or `<Field>`. The stars
 * take the step of the nearest density scope. A `<Label as="span">` in the
 * Field names the stars through `aria-labelledby`. No one element of the stars
 * is labelable, so a `<label for>` points at nothing.
 *
 * @remarks A click on the current score clears it while `clearable` holds. The
 * click is canceled rather than handled after the fact. A radio restores its
 * own checkedness when its activation is canceled. The clear therefore never
 * races the `change` that would otherwise set the same star again.
 *
 * The interactive form puts each star in a cell of at least 24 px on a fine
 * pointer and 44 px on a coarse pointer, so the hit area of each star takes the
 * floor of `TouchTarget` (WCAG 2.5.8). At a half step, each half is 24 px wide
 * on each pointer, so a star takes a cell of at least 48 px. The display form
 * takes no input, so its stars keep the size of the glyph.
 *
 * An interactive row that is wider than its container wraps after each five
 * stars, so ten stars take two rows of five on a phone. The display form does
 * not wrap.
 *
 * The display form draws a fractional score (an average of reviews is not a
 * whole number) by clipping a filled star over an empty one. It draws a whole
 * or an empty star as one glyph, so only the part star stacks two. The
 * interactive form sets a whole star, or a half star at a `step` of `0.5`.
 *
 * The native props and the `ref` go to the row `<span>` in the two forms. In
 * the interactive form, a pointer, key, or blur handler that you give runs
 * before the handler of the row.
 */
export function Rating({
	value,
	defaultValue,
	onValueChange,
	count = 5,
	step = 1,
	name: nameProp,
	size,
	readOnly,
	disabled,
	required,
	invalid,
	color,
	clearable = true,
	getValueText: getValueTextProp,
	id,
	className,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	'data-slot': slot = 'rating',
	onPointerDown,
	onPointerCancel,
	onPointerLeave,
	onKeyDown,
	onKeyUp,
	onBlur,
	...props
}: RatingProps) {
	const name = useControlName(nameProp)

	const intl = useIntl()

	const getValueText =
		getValueTextProp ??
		((value: number, count: number) => intl.formatMessage(valueTextMessage, { value, count }))

	const {
		value: bound,
		controlled,
		resetRef,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<number>(name, { value, defaultValue, onValueChange })

	// The score under the pointer, which stands in for the value while the
	// pointer is over the row. A star rating that does not answer the pointer
	// makes the reader guess which star they are about to commit to.
	const [previewed, setPreviewed] = useState<number | null>(null)

	// Whether a press on the row started the click that is now in progress. A
	// commit with no press comes from a key: an arrow key or Space. The value then
	// moves away from the star under the pointer, so the preview of that star
	// goes. A press keeps the preview, so the score it sets recedes under the
	// pointer as the next click's result.
	const pressed = useRef(false)

	// The star that took the press of Space that is now down, or `null`.
	const spaceTarget = useRef<EventTarget | null>(null)

	const locked = useControlLock()

	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		required: resolvedRequired,
		// The row is a group, so a `<label for>` cannot name it. A Label registered
		// on the enclosing Field names the row, and an explicit `aria-labelledby`
		// merges after it. Only where neither stands does the row fall back to its
		// own `aria-label`. The interactive form never sets both naming attributes.
		// The display form sets both only to join the readout.
		'aria-labelledby': labelledBy,
		'aria-describedby': describedBy,
		validation,
	} = useControlProps({
		id,
		disabled,
		readOnly,
		required,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		labelable: false,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	// The row's id, in both forms. It is also the native grouping name, which is
	// this row's own and never the bound field's: two ratings bound to different
	// fields would otherwise share a group and clear each other.
	const scope = useControlScope(name, resolvedId, {
		required: resolvedRequired,
		disabled: resolvedDisabled,
		isEmpty: isUnset,
	})

	const current = bound ?? 0

	// A disabled row still shows its score and takes no pointer, so the preview
	// is gated on the input being live rather than dropped at the handler.
	const live = !resolvedReadOnly && !resolvedDisabled

	// Whether the row is live outside a lock. A locked scope makes the row
	// read-only for the length of a submit, and a swap to the display form would
	// unmount the focused radio. So a lock keeps the form that the row had, and
	// the radios refuse each commit (control/context.ts: "while each part keeps
	// the focus").
	const [unlockedLive, setUnlockedLive] = useState(live)

	if (!locked && unlockedLive !== live) setUnlockedLive(live)

	const radios = locked ? unlockedLive : live

	// The preview the pointer is asking for, or none. A dead row shows its score
	// and nothing else, so the gate sits here rather than on each reader below.
	const preview = live ? previewed : null

	// The lowest score is one step, so a preview is never `0` and the coalesce is
	// exact.
	const shown = preview ?? current

	// Whether the pointer rests on the star a click would clear. Every other star
	// previews the score it would set; this one has to preview the score it would
	// take away, and it cannot do that by drawing the row that is already there.
	const clearing = clearable && preview !== null && preview === current

	const stars = rangeKeys(count, 'star')

	const fives = rangeKeys(Math.ceil(count / 5), 'five')

	const rowClass = cn(k({ color }).base, k().group, className)

	// A touch has no hover, so it previews nothing. A tap also sends the
	// compatibility mouse events, with no leave after them, so the preview reads
	// the pointer type rather than listening for mouse events. Otherwise the tap
	// leaves the clearing preview on the score it sets.
	function handlePointerEnter(event: PointerEvent, star: number) {
		if (event.pointerType === 'touch') return

		setPreviewed(star)
	}

	// The commit ends the press. React runs a radio's `onClick` before its
	// `onChange` in the same click, so the click cannot end the press itself
	// when a change follows it.
	function commit(next: number | null) {
		if (!pressed.current) setPreviewed(null)

		pressed.current = false

		// The radios of a locked row keep the score.
		if (!live) return

		setValue(next)

		setTouched()
	}

	/** One star's stacked pair: the empty track, and the fill clipped to this star's share. */
	function glyphs(star: number) {
		const fill = starFill(shown, star)

		return (
			<>
				<Glyph icon={Star} className={cn(k().glyph, k().track)} />

				{fill > 0 && (
					<span
						data-slot="rating-fill"
						className={k({ clearing }).clip}
						style={{ width: `${fill * 100}%` }}
					>
						<Glyph icon={Star} fill="currentColor" className={k().glyph} />
					</span>
				)}
			</>
		)
	}

	// The press flag is a ref, so its writers are stable events. The compiler then
	// keeps the row compiled, though the row composes them in the render.
	const startPress = useStableEvent(() => {
		pressed.current = true
	})

	const endPress = useStableEvent(() => {
		pressed.current = false
	})

	// The browser clicks a control on the release of Space only when the press
	// started on that control. So the row keeps the star that took the press, and a
	// different key or a blur drops it. A chord is for the browser, whichever key goes up first.
	const startKey = useStableEvent((event: KeyboardEvent<HTMLElement>) => {
		pressed.current = false

		if (event.repeat) return

		const held = event.key === ' ' && !event.defaultPrevented && !hasBrowserModifier(event)

		spaceTarget.current = held ? event.target : null
	})

	const leaveStar = useStableEvent(() => {
		spaceTarget.current = null

		setTouched()
	})

	// Space on the current score clears it, as a click does. Chromium sends no click
	// for Space on a checked radio. A different browser can send one on the release
	// of the key, so the release clears the score, and the cancel stops that click.
	const endKey = useStableEvent((event: KeyboardEvent<HTMLElement>) => {
		if (event.key !== ' ' || spaceTarget.current !== event.target) return

		spaceTarget.current = null

		const star = event.target as HTMLInputElement

		if (!clearable || Number(star.value) !== current) return

		event.preventDefault()

		commit(null)
	})

	if (!radios) {
		const valueText = getValueText(current, count)

		const naming = displayNaming(
			{ label: ariaLabel, labelledBy },
			{ row: scope.id, value: scope.sub('value') },
			valueText,
		)

		return (
			<span
				{...props}
				onPointerDown={onPointerDown}
				onPointerCancel={onPointerCancel}
				onPointerLeave={onPointerLeave}
				onKeyDown={onKeyDown}
				onKeyUp={onKeyUp}
				onBlur={onBlur}
				id={scope.id}
				data-slot={slot}
				data-density={size}
				data-disabled={dataAttr(resolvedDisabled)}
				role="img"
				{...naming}
				aria-describedby={describedBy}
				className={rowClass}
			>
				{/* The readout that follows the consumer's name. A reference names the
				    row from it while it stays hidden. */}
				{naming['aria-labelledby'] && (
					<span id={scope.sub('value')} hidden>
						{valueText}
					</span>
				)}
				{/* A dead row has no radio, so this input keeps the native reset of an
				    uncontrolled rating. It has no name and submits nothing. A controlled
				    row gets no element, because a list draws many of them. */}
				{!controlled && <input type="hidden" ref={resetRef} />}
				{stars.map((key, index) => {
					const fill = starFill(current, index + 1)

					// A whole or an empty star is one glyph. Only the part star stacks a
					// clipped fill over its track. A list of rated rows draws many of
					// these, and the stack is most of their elements.
					if (fill === 1) {
						return (
							<Glyph
								icon={Star}
								key={key}
								data-slot="rating-star"
								fill="currentColor"
								className={k().glyph}
							/>
						)
					}

					if (fill === 0) {
						return (
							<Glyph
								icon={Star}
								key={key}
								data-slot="rating-star"
								className={cn(k().glyph, k().track)}
							/>
						)
					}

					return (
						<span key={key} data-slot="rating-star" className={k().star}>
							{glyphs(index + 1)}
						</span>
					)
				})}
			</span>
		)
	}

	// A click on the current score clears it. Canceling the activation is what
	// keeps the clear and the change from fighting: the radio restores its own checkedness,
	// and the `change` that would set this same score again never fires.
	function handleClick(event: MouseEvent<HTMLInputElement>, score: number) {
		if (!clearable || current !== score) return

		event.preventDefault()

		commit(null)
	}

	/**
	 * The label for one score, over the native radio that sets it. A whole step
	 * makes it the cell of the star, and a half step makes it one half of the
	 * star: a box of 24 px from the center of the star to one side. The hit area
	 * of the label floors at the minimums of `TouchTarget`.
	 */
	function choice(score: number, label: { slot: string; className: string }, children?: ReactNode) {
		return (
			<label
				key={score}
				data-slot={label.slot}
				data-value={score}
				className={label.className}
				onPointerEnter={(event) => handlePointerEnter(event, score)}
			>
				<TouchTarget>
					<input
						// The radio of the first score carries the reset. Every radio of the row
						// is in the same form, and a dead row renders no radios.
						ref={score === step ? resetRef : undefined}
						type="radio"
						data-slot="rating-input"
						name={scope.id}
						value={score}
						checked={current === score}
						aria-label={getValueText(score, count)}
						className={k().input}
						onChange={() => commit(score)}
						onClick={(event) => {
							handleClick(event, score)

							// A click on the checked radio fires no change, so the press ends here.
							if (current === score) pressed.current = false
						}}
					/>

					{children}
				</TouchTarget>
			</label>
		)
	}

	// A `<fieldset>` would impose form-field semantics and a min-content box on
	// this inline row, so the grouping is a named `role="radiogroup"`: the
	// treatment `RadioGroup` takes, and for the same reason.
	return (
		<span
			{...props}
			id={scope.id}
			data-slot={slot}
			data-density={size}
			role="radiogroup"
			aria-label={labelledBy ? undefined : (ariaLabel ?? intl.formatMessage(messages.label))}
			aria-labelledby={labelledBy}
			aria-describedby={describedBy}
			aria-readonly={ariaAttr(!live)}
			aria-required={ariaAttr(resolvedRequired)}
			{...validation}
			className={cn(rowClass, k().row)}
			// The consumer's handler runs first. The press flag and the preview are
			// bookkeeping of the row, so they run also after a handler that cancels.
			onPointerDown={composeEventHandlers(onPointerDown, startPress, ungated)}
			// A press can end with no click: the platform cancels it, or the pointer
			// goes up off the row. Such a press commits nothing, so it ends here. A key
			// always goes down before the commit that it causes, so a key commit never
			// takes a press that did not end.
			onPointerCancel={composeEventHandlers(onPointerCancel, endPress, ungated)}
			onKeyDown={composeEventHandlers(onKeyDown, startKey, ungated)}
			onKeyUp={composeEventHandlers(onKeyUp, endKey)}
			onPointerLeave={composeEventHandlers(onPointerLeave, () => setPreviewed(null), ungated)}
			onBlur={composeEventHandlers(onBlur, leaveStar, ungated)}
		>
			{fives.map((five, set) => (
				<span key={five} className={k().five}>
					{stars.slice(set * 5, set * 5 + 5).map((key, index) => {
						const star = set * 5 + index + 1

						// A half step splits the star into two labels, one radio each. The
						// start half comes first, so the native arrow keys walk the halves in
						// order.
						if (step === 0.5) {
							return (
								<span key={key} data-slot="rating-star" className={k({ step: 'half' }).cell}>
									<span className={k().star}>
										{choice(star - 0.5, {
											slot: 'rating-half',
											className: k({ side: 'start' }).half,
										})}

										{choice(star, { slot: 'rating-half', className: k({ side: 'end' }).half })}

										{glyphs(star)}
									</span>
								</span>
							)
						}

						return choice(
							star,
							{ slot: 'rating-star', className: k({ step: 'whole' }).cell },
							<span className={k().star}>{glyphs(star)}</span>,
						)
					})}
				</span>
			))}
		</span>
	)
}
