import { Code } from 'ui/code'
import { CopyButton } from 'ui/copy-button'

const LINK = 'https://example.com/invite/7f3k9q'

export default function CopyButtonPlayground() {
	return (
		<>
			<Code>{LINK}</Code>
			<CopyButton text={LINK} aria-label="Copy invite link" />
		</>
	)
}
