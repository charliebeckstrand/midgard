'use client'

import { useControl } from './context'

/**
 * The form-field name that a control binds: its own `name`, else the `name` of
 * the enclosing Field.
 *
 * @remarks A composite that gives its inner control no `name` renders it in
 * `ControlUnnamed`, so the two do not bind one field.
 * @internal
 */
export function useControlName(name: string | undefined): string | undefined {
	const field = useControl()?.name

	return name ?? field
}
