'use client'

import { useState } from 'react'
import { Button } from 'ui/button'
import type { ToastInput } from 'ui/toast'
import { useToast } from 'ui/toast'

/**
 * How long a toast with Undo stays, in milliseconds. It is for a change that the
 * user can take back in another way too, such as with a second move or a
 * snapshot. With no other way, the toast has no time limit.
 */
export const UNDO_TIME = 8000

/** Props for {@link UndoButton}. */
type UndoButtonProps = {
	/** Takes the change back, and tells if that worked. */
	undo: () => Promise<boolean>
	/** Fires after the change is back. */
	onUndone: () => void
}

/** The button that takes a change back, once at a time. It stays after a failure, for a second try. */
function UndoButton({ undo, onUndone }: UndoButtonProps) {
	const [undoing, setUndoing] = useState(false)

	const press = async () => {
		setUndoing(true)

		if (await undo()) onUndone()
		else setUndoing(false)
	}

	return (
		<Button loading={undoing} onClick={() => void press()}>
			Undo
		</Button>
	)
}

/** A toast with Undo: its text, its color, its time, and what takes the change back. It is gray by default. */
export type UndoToast = Pick<ToastInput, 'title' | 'description' | 'severity' | 'duration'> &
	Pick<UndoButtonProps, 'undo'>

/** Gives a function that shows a change with a button that takes it back. */
export function useUndoToast() {
	const { toast, dismiss } = useToast()

	return ({ undo, ...input }: UndoToast) => {
		const id = toast({
			severity: 'neutral',
			...input,
			actions: <UndoButton undo={undo} onUndone={() => dismiss(id)} />,
		})
	}
}
