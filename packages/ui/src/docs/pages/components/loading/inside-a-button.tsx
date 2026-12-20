import { Button } from 'ui/button'
import { Loading } from 'ui/loading'

const variants = ['spinner', 'dots', 'grid', 'ripple'] as const

export default function InsideAButton() {
	return variants.map((variant) => (
		<Button key={variant} variant="soft" disabled aria-busy prefix={<Loading variant={variant} />}>
			Saving
		</Button>
	))
}
