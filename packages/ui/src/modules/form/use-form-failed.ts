'use client'

import { useState } from 'react'
import { useFormFailures, useFormResets } from '../../primitives/form/context'

/**
 * Whether a submit of the enclosing form has failed since the caller mounted,
 * with no reset after it.
 *
 * @internal
 */
export function useFormFailed(): boolean {
	const failures = useFormFailures()

	const resets = useFormResets()

	const [failed, setFailed] = useState(false)

	// The counts change in render, so the state follows them in render.
	const [seen, setSeen] = useState({ failures, resets })

	if (failures !== seen.failures || resets !== seen.resets) {
		setSeen({ failures, resets })

		// When both change in one render, the failure came last.
		setFailed(failures !== seen.failures)
	}

	return failed
}
