import { Loading } from 'ui/loading'

const variants = ['spinner', 'dots', 'grid', 'ripple'] as const

export default function Variants() {
	return variants.map((variant) => <Loading key={variant} variant={variant} />)
}
