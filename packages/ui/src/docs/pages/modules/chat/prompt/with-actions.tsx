import { CircleDashed } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { ChatPrompt } from 'ui/modules/chat'

export default function WithActions() {
	const [value, setValue] = useState('')

	return (
		<ChatPrompt
			value={value}
			onValueChange={setValue}
			onSubmit={() => setValue('')}
			actions={
				<Button variant="plain">
					<Icon icon={<CircleDashed />} />
					Route planner
				</Button>
			}
		/>
	)
}
