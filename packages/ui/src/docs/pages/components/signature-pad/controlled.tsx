import { useState } from 'react'
import { SignaturePad } from 'ui/signature-pad'

export default function Controlled() {
	const [signature, setSignature] = useState<string | null>(null)

	return <SignaturePad value={signature} onValueChange={setSignature} />
}
