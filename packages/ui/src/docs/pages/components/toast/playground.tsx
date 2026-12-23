import { Button } from 'ui/button'
import { Toast, ToastProvider, useToast } from 'ui/toast'

function ShowToast() {
	const { toast } = useToast()

	return (
		<Button
			onClick={() => toast({ title: 'Event created', description: 'Friday, March 6 at 9:00 AM' })}
		>
			Show toast
		</Button>
	)
}

export default function ToastPlayground() {
	return (
		<ToastProvider>
			<ShowToast />
			<Toast />
		</ToastProvider>
	)
}
