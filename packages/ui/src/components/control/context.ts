'use client'

import { createContext } from '../../core/create-context'
import type { Severity } from '../../core/severity'
import type { FormEmptyTest } from '../../primitives/form/form-empty'

/**
 * The surface that a Control's fields share: `default` (filled), `outline` (a
 * border with no fill), `soft` (a translucent wash with no border), or `bare`.
 * A `soft` field reads on a glass panel, because the wash tints what is behind
 * it. A `bare` field draws no border, no fill, and no focus ring, and it takes no padding, so its text sits at the edge of
 * its box. Put it only in a host that draws the frame and the focus ring
 * around it, as a Grid cell does around its editor.
 */
export type ControlVariant = 'default' | 'outline' | 'soft' | 'bare'

/** Control-level validation / status severity broadcast by `<Control severity>` / `<Field severity>`: an `error`, `warning`, or `success`. */
export type ControlSeverity = Severity

/**
 * Shape of the form-field cascade carried by {@link ControlContext}: the shared
 * inherited props plus the `<Field>` a11y wiring (slot ids, registrars, composed
 * `aria-labelledby` / `aria-describedby`).
 *
 * @see {@link useControl} for the consumer hook.
 */
export type ControlContextValue = {
	id: string
	/** The name of the form field, from `<Field name>`. It does not inherit: a nested Field or Control starts with none. */
	name?: string
	/** Set with `name`. A Message that takes the place of the default message of the Field calls it on mount. */
	claimMessage?: () => () => void
	autoComplete?: string
	disabled?: boolean
	readOnly?: boolean
	required?: boolean
	/** Validation / status severity from `<Control severity>` / `<Field severity>`; control-aware fields map it to the matching `data-*` validation color (and `error` additionally to `aria-invalid`). */
	severity?: ControlSeverity
	variant?: ControlVariant
	/** Composed `aria-describedby` for fields: registered Description / error or warning Message ids, or undefined when none are rendered. */
	describedBy?: string
	/** Composed `aria-labelledby`: the Label's id once it registers. Lets a portaled popup (a listbox) name itself from the field's Label. */
	labelledBy?: string
	/** Id the Label slot renders with. */
	labelId?: string
	/** Id the Description slot renders with. */
	descriptionId?: string
	/** Id the error Message slot renders with. */
	messageId?: string
	/** Slot registration: Label / Description / error or warning Message call these on mount, passing the id they render; `labelledBy` / `describedBy` only reference ids of rendered slots. */
	registerLabel?: (renderedId?: string) => () => void
	registerDescription?: (renderedId?: string) => () => void
	registerMessage?: (renderedId?: string) => () => void
	/**
	 * Whether the field finished its first commit. A slot reads it when it
	 * mounts: `false` in the first commit of the field, `true` in a later one. A
	 * polite `<Message>` that mounts later announces its text.
	 */
	isMounted?: () => boolean
}

const control = createContext<ControlContextValue | undefined>('Control', {
	default: undefined,
})

/**
 * The form-field cascade that `<Control>` provides, and `<Field>` on its
 * behalf. {@link useControl} reads it.
 */
export const ControlContext = control[0]

/**
 * Reads the form-field cascade of the enclosing `<Control>` or `<Field>`.
 * Carries id, autoComplete, disabled, readOnly, required, severity, and
 * variant: every prop a nested form field can inherit. It also carries the
 * `name` of the Field, which the control binds (`useControlName`). Also the data bridge
 * between `<Field>` (label, help, errors, validation) and the underlying
 * form field.
 *
 * Resolution lives at the field's call site: shared form-field props go
 * through `useControlProps`. The size is not in the context: a set `size`
 * makes the control a density scope, and each field takes its step in CSS.
 *
 * @returns The enclosing {@link ControlContextValue}, or `undefined` when no
 * `<Control>` / `<Field>` is mounted above the caller.
 * @see {@link useControlProps} for the shared resolution helper.
 */
export const useControl = control[1]

/**
 * A registry of the control ids of named fields, such as the registry of a
 * form. A control registers the id of its field under the name of the field.
 *
 * @internal
 */
export type ControlTargets = {
	/** Registers the control id of a field, and returns the function that removes it. */
	register: (name: string, id: string) => () => void
	/** Registers a required control of a field, and returns the function that removes it. An insertion effect can call both. */
	registerRequired: (name: string, isEmpty: FormEmptyTest) => () => void
	/** Registers a form-bound error `Message` of a field, and returns the function that removes it. */
	registerMessage: (name: string) => () => void
	/** Sets the refusal of a control that cannot read its text, by an id of the control. `undefined` ends it. */
	setRefusal: (
		control: string,
		refusal: { name: string; issue: string; shown: boolean; dropped: boolean } | undefined,
	) => void
	/** Holds the refusal of a control whose effects stopped, because an `<Activity>` hides it or it unmounts. */
	holdRefusal: (control: string) => void
	/** Ends each held refusal that `ends` accepts. */
	endHeldRefusals: (ends: (control: string) => boolean) => void
}

/**
 * The nearest registry of control ids, or `undefined` outside one.
 *
 * @remarks A `Form` provides one, so a refused submit can move the focus to the
 * control of an invalid field. A filter bar inside a `Form` provides
 * none, so its fields do not register with the form.
 * @internal
 */
export const [ControlTargetsContext, useControlTargets] = createContext<ControlTargets | undefined>(
	'ControlTargets',
	{ default: undefined },
)
