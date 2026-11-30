import { Trash } from 'lucide-react'
import { useState } from 'react'
import { HoldButton } from 'ui/hold-button'
import { Icon } from 'ui/icon'
import { Text } from 'ui/text'

export default function Destructive() {
	const [deleted, setDeleted] = useState(false)

	if (deleted) return <Text tone="success">Item deleted</Text>

	return (
		<HoldButton color="red" onHoldComplete={() => setDeleted(true)}>
			<Icon icon={<Trash />} />
			Hold to delete
		</HoldButton>
	)
}
