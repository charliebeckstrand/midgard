import { useState } from 'react'
import { SignaturePad } from 'ui/signature-pad'
import { SIGNATURE } from './signature.ts'

export default function Controlled() {
	const [value, setValue] = useState<string | null>(SIGNATURE)

	return <SignaturePad value={value} onValueChange={setValue} />
}
