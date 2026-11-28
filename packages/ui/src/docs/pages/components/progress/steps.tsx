import { ProgressBar } from 'ui/progress'

export default function Steps() {
	return <ProgressBar steps={5} max={5} value={3} color="blue" aria-label="Onboarding" />
}
