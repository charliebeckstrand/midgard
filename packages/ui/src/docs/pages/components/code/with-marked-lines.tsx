import { CodeBlock } from 'ui/code'

const SNIPPET = `
import { Button } from 'ui/button'

export function Example() {
	return <Button color="blue">Save</Button>
}
`

export default function WithMarkedLines() {
	return <CodeBlock code={SNIPPET} markedLines={[1, [3, 5]]} />
}
