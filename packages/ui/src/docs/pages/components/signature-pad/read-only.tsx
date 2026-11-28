import { SignaturePad } from 'ui/signature-pad'
import { SIGNATURE } from './signature.ts'

export default function ReadOnly() {
	return <SignaturePad readOnly defaultValue={SIGNATURE} />
}
