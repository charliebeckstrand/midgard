import { useState } from 'react'
import { Alert } from 'ui/alert'

export default function Controlled() {
	const [open, setOpen] = useState(true)

	return (
		<Alert
			severity="success"
			title="Changes saved"
			description="Your profile is up to date."
			closable
			open={open}
			onOpenChange={setOpen}
		/>
	)
}
