import type { CodeProps } from 'ui/code'
import { Code } from 'ui/code'

export default function CodePlayground(props: CodeProps) {
	return <Code {...props}>pnpm install</Code>
}
