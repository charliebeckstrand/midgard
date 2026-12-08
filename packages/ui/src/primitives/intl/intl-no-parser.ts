// The message parser of FormatJS without its parser. A build that runs the
// message loader (`scripts/intl/loader.ts`) gives this module in place of
// `@formatjs/icu-messageformat-parser`, because the loader gives each message
// precompiled. The types
// and the guards stay, and `parse` throws. The list holds each value that the
// `no-parser` entry exports.
export {
	SKELETON_TYPE,
	TYPE,
	_Parser,
	createLiteralElement,
	createNumberElement,
	isArgumentElement,
	isDateElement,
	isDateTimeSkeleton,
	isLiteralElement,
	isNumberElement,
	isNumberSkeleton,
	isPluralElement,
	isPoundElement,
	isSelectElement,
	isStructurallySame,
	isTagElement,
	isTimeElement,
	parse,
} from '@formatjs/icu-messageformat-parser/no-parser.js'
