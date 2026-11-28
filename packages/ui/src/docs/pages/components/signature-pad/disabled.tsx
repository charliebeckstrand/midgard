import { SignaturePad } from 'ui/signature-pad'
import { SIGNATURE } from './signature.ts'

export default function Disabled() {
	return <SignaturePad disabled defaultValue={SIGNATURE} />
}
