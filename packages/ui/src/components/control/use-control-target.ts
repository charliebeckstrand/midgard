'use client'

import { useInsertionEffect, useLayoutEffect } from 'react'
import type { FormEmptyTest } from '../../primitives/form/form-empty'
import { useControlTargets } from './context'

/**
 * Registers the id of a control under the name of its field, with the nearest
 * registry of control ids, such as a form. A refused submit can then move
 * the focus to the control.
 *
 * @param name - The field name. Pass `undefined` to register nothing.
 * @param id - The id of the control. Pass `undefined` to register nothing.
 * @remarks The registration ends when the caller unmounts or an argument
 * changes. Outside a registry, the hook does nothing.
 * @internal
 */
export function useControlTarget(name: string | undefined, id: string | undefined): void {
	const targets = useControlTargets()

	useLayoutEffect(() => {
		if (!targets || !name || !id) return

		return targets.register(name, id)
	}, [targets, name, id])
}

/**
 * Tells the nearest registry of control ids, such as a form, that a `Message`
 * shows the issue of the field `name`. The message can have no control around it.
 * `FormError` then does not show that issue.
 *
 * @param name - The field name. Pass `undefined` to register nothing.
 * @param shows - Whether the message shows the issues of the field.
 * @internal
 */
export function useControlMessageTarget(name: string | undefined, shows: boolean): void {
	const targets = useControlTargets()

	useLayoutEffect(() => {
		if (!targets || !name || !shows) return

		return targets.registerMessage(name)
	}, [targets, name, shows])
}

/**
 * Tells the nearest registry of control ids, such as a form, that the field
 * `name` is required. The form then refuses an empty value of the field.
 *
 * @param name - The field name. Pass `undefined` to register nothing.
 * @param required - Whether the control is required.
 * @param isEmpty - Tells whether a value of the control is empty. Give a stable function.
 * @remarks A hidden `<Activity>`, such as the closed panel of a tab, keeps the
 * value of its fields, and a submit sends it. Thus a hidden field stays
 * required: an insertion effect also runs in a hidden tree, and its cleanup
 * runs only when the control unmounts or an argument changes.
 * @internal
 */
export function useControlRequiredTarget(
	name: string | undefined,
	required: boolean | undefined,
	isEmpty: FormEmptyTest,
): void {
	const targets = useControlTargets()

	useInsertionEffect(() => {
		if (!targets || !name || !required) return

		return targets.registerRequired(name, isEmpty)
	}, [targets, name, required, isEmpty])
}
