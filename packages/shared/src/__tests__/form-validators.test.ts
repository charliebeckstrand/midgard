import { describe, expect, it } from 'vitest'
import {
	email,
	matches,
	minLength,
	newPasswordRules,
	validationMessages,
} from '../auth/form-validators'
import { englishIntl } from './helpers/intl'

const en = englishIntl()

const mismatch = en.formatMessage(validationMessages.passwordMismatch)

describe('email', () => {
	it.each(['ada@example.com', 'a.b+c@mail.example.org'])('passes %s', (value) => {
		expect(email(en)(value, {})).toBeUndefined()
	})

	it.each(['', 'ada', 'ada@example', '@example.com', 'ada @example.com'])('fails %j', (value) => {
		expect(email(en)(value, {})).toBe('Enter a valid email address.')
	})
})

describe('minLength', () => {
	it('passes a value at the minimum length', () => {
		expect(minLength(en, 8)('12345678', {})).toBeUndefined()
	})

	it('fails a shorter value with the default message', () => {
		expect(minLength(en, 8)('1234567', {})).toBe('Enter at least 8 characters.')
	})

	it('uses a given message', () => {
		expect(minLength(en, 8, 'Too short')('', {})).toBe('Too short')
	})
})

describe('matches', () => {
	it('passes when the value equals the other field', () => {
		expect(matches('password', mismatch)('secret', { password: 'secret' })).toBeUndefined()
	})

	it('fails when the value differs from the other field', () => {
		expect(matches('password', mismatch)('secre', { password: 'secret' })).toBe(
			'Enter the same password again.',
		)
	})
})

describe('newPasswordRules', () => {
	const rules = newPasswordRules(en)

	it('takes a password of 8 characters, and refuses a shorter one', () => {
		expect(rules.password('12345678', {})).toBeUndefined()

		expect(rules.password('1234567', {})).toBe('Enter at least 8 characters.')
	})

	it('requires the repeated password to match the password', () => {
		expect(rules.confirmPassword('12345678', { password: '12345678' })).toBeUndefined()

		expect(rules.confirmPassword('1234567', { password: '12345678' })).toBe(
			'Enter the same password again.',
		)
	})
})

describe('validators in a locale', () => {
	it('words a minimum of one in the singular', () => {
		expect(minLength(en, 1)('', {})).toBe('Enter at least 1 character.')
	})
})
