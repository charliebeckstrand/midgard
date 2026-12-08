import type { SignaturePadProps } from 'ui/signature-pad'
import { SignaturePad } from 'ui/signature-pad'
import { SIGNATURE } from './signature.ts'

export default function SignaturePadPlayground(props: SignaturePadProps) {
	return <SignaturePad defaultValue={SIGNATURE} {...props} />
}
