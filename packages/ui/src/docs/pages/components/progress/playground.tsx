import type { ProgressBarProps } from 'ui/progress'
import { ProgressBar } from 'ui/progress'

export default function ProgressPlayground(props: ProgressBarProps) {
	return <ProgressBar aria-label="Upload progress" {...props} />
}
