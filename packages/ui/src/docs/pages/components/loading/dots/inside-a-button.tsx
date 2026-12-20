import { Button } from 'ui/button'
import { LoadingDots } from 'ui/loading'

export default function InsideAButton() {
	return (
		<Button variant="soft" disabled aria-busy prefix={<LoadingDots />}>
			Saving
		</Button>
	)
}
