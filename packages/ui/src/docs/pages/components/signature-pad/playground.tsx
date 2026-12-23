import { SignaturePad } from 'ui/signature-pad'
import { SIGNATURE } from './signature.ts'

export default function SignaturePadPlayground() {
	return <SignaturePad defaultValue={SIGNATURE} />
}
