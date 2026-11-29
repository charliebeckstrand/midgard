/**
 * The verdict of a field on its typed text. `isValid` is true when the text is
 * complete and correct. `isPotentiallyValid` is true while the text can still
 * become valid, so a growing entry is not an error. DateInput and the parts of
 * CreditCardInput report it through `onValidityChange`.
 */
export type FieldValidity = {
	isValid: boolean
	isPotentiallyValid: boolean
}
