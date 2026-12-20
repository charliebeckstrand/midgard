import { Button } from 'ui/button'
import { useToast } from 'ui/toast'

export default function InfiniteDuration() {
	const { toast } = useToast()

	return (
		<Button
			onClick={() =>
				toast({
					title: 'Connection lost',
					description: 'Your changes save when the connection returns.',
					severity: 'warning',
					duration: Infinity,
				})
			}
		>
			Show toast
		</Button>
	)
}
