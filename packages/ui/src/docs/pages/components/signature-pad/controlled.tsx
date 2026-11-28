import { useState } from 'react'
import { SignaturePad } from 'ui/signature-pad'
import { Text } from 'ui/text'

export default function Controlled() {
	const [signature, setSignature] = useState<string | null>(null)

	return (
		<>
			<SignaturePad value={signature} onValueChange={setSignature} />
			<Text>Value: {signature ? 'Signed' : 'Empty'}</Text>
		</>
	)
}
