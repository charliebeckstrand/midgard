'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { ControlContext, useControl } from './context'

/**
 * Hides the name of the Field from the inner control of a composite, such as
 * the text input of a Combobox. The composite binds the name, and the inner
 * control keeps each other key of the cascade.
 *
 * @internal
 */
export function ControlUnnamed({ children }: { children: ReactNode }) {
	const control = useControl()

	const value = useMemo(() => control && { ...control, name: undefined }, [control])

	return <ControlContext value={value}>{children}</ControlContext>
}
