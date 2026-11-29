import { useState } from 'react'
import { Button } from 'ui/button'
import { ProgressBar } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

const COUNT = 5

export default function Steps() {
	const [value, setValue] = useState(3)

	return (
		<Stack gap="md">
			<ProgressBar steps={COUNT} max={COUNT} value={value} color="blue" aria-label="Onboarding" />
			<ProgressBar
				steps={{ count: COUNT, shape: 'rounded' }}
				max={COUNT}
				value={value}
				color="green"
				aria-label="Checklist"
			/>
			<Flex gap="sm">
				<Button onClick={() => setValue(0)}>Empty</Button>
				<Button onClick={() => setValue(COUNT)}>Fill</Button>
			</Flex>
		</Stack>
	)
}
