import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import { useIntl } from 'ui/primitives/intl'
import type { SignaturePadHandle } from 'ui/signature-pad'
import { SignaturePad } from 'ui/signature-pad'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'

export default function ImperativeHandle() {
	const { formatNumber } = useIntl()

	const pad = useRef<SignaturePadHandle>(null)

	const [status, setStatus] = useState('Not saved')

	function save() {
		const image = pad.current?.isEmpty() ? null : pad.current?.toDataURL()

		setStatus(
			image ? `Saved a PNG of ${formatNumber(image.length)} characters` : 'Sign before you save.',
		)
	}

	function clear() {
		pad.current?.clear()

		setStatus('Not saved')
	}

	return (
		<>
			<SignaturePad ref={pad} clearable={false} />
			<Flex gap="sm">
				<Button onClick={save}>Save</Button>
				<Button variant="plain" onClick={clear}>
					Clear
				</Button>
			</Flex>
			<Text>{status}</Text>
		</>
	)
}
