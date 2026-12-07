---
paths:
  - "packages/ui/src/docs/**"
---

## 13. Docs site

13.1 The docs site of `ui` (`packages/ui/src/docs`) shows text from four sources.
They are the labels that come from names, the shell and the kit, the demos, and the API reference.
The text follows [STE.md](../../../STE.md) where a rule fits a label.

13.2 Write each title, label, heading, tab, button, column header, and badge in sentence case: "Column manager", not "Column Manager".
A proper noun and an acronym keep their capitals, as in "PDF" and "JSON".
A value that a demo shows as a label starts with a capital letter: "Active", not "active".

13.3 End a full sentence with a period.
Do not end a fragment with a period.
A title, a label, a button, a placeholder, a badge, and a column header are fragments.
A confirm title is a question, so it ends with a question mark and keeps its articles: "Delete the report?".
Do not use an em-dash or an exclamation mark in visible text.
Use a period or parentheses in place of an em-dash.

13.4 Address the reader as "you", and do not use "we".
Start an instruction with its verb, and keep it to 20 words or fewer.
A validation message is an instruction, so it ends with a period: "Enter a name.", not "A name is required".

13.5 A page name is the name of its component.
An example title comes from the file name of the example, through `humanize`.
So name the file for the feature that the example shows, not for its data.
Write a state or a mode as one word or one compound, such as `controlled`, `disabled`, or `read-only`.
Write an added part as `with-` and the part, with no article, such as `with-icon`.
Make the part plural when the example shows more than one, as in `with-actions`.
Write a placement as `in-a-` or `inside-a-` and the container, such as `in-a-form`.
Do not repeat the name of the item: `with-descriptions`, not `item-descriptions`.
A tab label is a noun that names a feature, such as "Sorting" or "Editing".
Its folder is the same word in lowercase, because the label gives the slug of its URL.

13.6 A demo that shows the value of a control writes `Value:` and the value, or `Empty` when there is no value.
A demo that shows the last event writes `Last` and the name of the event, such as `Last result:`.
Before the first event, it writes `None`.
A demo writes no readout of the last action of a menu item, such as `Last action:`.

13.7 The data of a demo holds a date as a `Date` and an amount as a number.
The demo formats an amount at render with the formatters of `useIntl` from `ui/primitives/intl`.
It shows a date with `DateTime`, or it formats a date with `useDateFormat` where a slot takes a string.
Both wait for hydration, because the docs prerender each page in Node, and Safari can write other date text (§3.10, §3.13).
Fixed text that names a date uses the name of the month, as in "June 18".
Fixed text that names a time uses the form that `formatTime` gives in English, as in "9:00 AM".

13.8 The data of the demos is in `src/docs/data`, in one module for each domain, such as the people (`people.ts`) and the store (`commerce.ts`).
A demo takes its data from these modules, so each page shows the same people, orders, and places.
A page keeps the data of one domain, such as a store or a fleet of trucks.
The named people are Wade Cooper, Arlene McCoy, Devon Webb, Tom Cook, Tanya Fox, Hellen Schmidt, Ravi Shah, and Mia Chen (`profiles`).
`person(id)` gives a named person for an id up to 8, and a generated person for a larger id.
A generated person is "Person" and the id, such as "Person 12".
`createRandom` gives the values of generated data from a seed, so each render shows the same values.
An email address is the first name at `example.com`, such as `wade@example.com`.
A company, a product, and a place are fictional, so a demo names no real brand.
Write text that the domain can hold, not filler such as a pangram or "Box content".
A grid demo that selects or edits rows gives a `rowLabel`.
Then a screen reader names the person of a row, such as "Select Ada", not "Select row 3".
`grid-row-label-boundary.test.ts` holds the rule.

Mark each proper noun and each code of the data with `names` (`src/docs/kit/proper-names.ts`).
Examples are the name of a person, a company, or a project, and a reference such as `ORD-7291`.
A name is the same in each language.
A place that a language can give its own name, such as a city, is a word (§13.11).
The page smoke test fails on a text that a translated page shows as the English page does.
These texts pass: a name, the output of a formatter, and a message that the catalog keeps the same.
A text in code (`code`, `pre`, `kbd`, or `samp`) passes too.
So does a text in an element with `translate="no"`, or with the `lang` of another language.
Show a prop value or another literal of the code in `<Code>`.
A demo that shows another locale on purpose sets `lang` on its content.

An `aria-label` names the content, not the demo: "Monthly revenue", not "Line chart, animated".
A demo does not explain itself in its own text, because its title names the feature.
A demo that needs an action from the reader gives one short instruction.
When the action is different for a mouse and for a touch, the instruction uses `PointerHint` from the kit.
A demo that shows the key of a `$mod` shortcut uses `ShortcutHint` from the kit.
The hint shows ⌘ on an Apple platform and ⌃ (Control) elsewhere.
A demo shortcut does not use a key of the site, such as ⌘K for the search.

13.9 For each idea, use the word in the second column, and do not use the words in the last column.
The table covers the visible text and the prose of TSDoc, not the names in the code.
The visible text includes the catalogs of `ui` and of `shared`, which the apps show, so §13.3 and §13.4 hold their messages too.
`catalog-wording-boundary.test.ts` holds the last column in the English catalogs of `ui`, `shared`, and the docs:

| Idea | Word | Not |
|---|---|---|
| Take one option of a control | Select | Choose, Pick |
| Take an item out of a list or a group | Remove | Delete |
| Destroy an item | Delete | Remove |
| Stop an action and keep the state | Cancel | Abort |
| Shut a panel or a dialog | Close | Dismiss |
| Start or end a session | Sign in, Sign out | Log in, Log out, Login |
| An email address | Email | E-mail, Mail |
| The agreement of a service | Terms of service | Terms and conditions |
| A prop that gets a value | takes | accepts |
| No value in a value readout | Empty | None |
| No event before the first one | None | Empty |
| The opening of an event prop in TSDoc | Fires when | Called when, Runs when, Invoked when |
| The opening of a boolean prop in TSDoc | A verb in the third person that says what `true` does, such as "Shows" | Whether, Show |

A translation of `ui`, `shared`, or the docs gets a word list of its own in this section, for the same ideas.
Add the list with the translation.

13.10 The API reference shows the TSDoc of `ui`, and the kit text around it.
The TSDoc stays English in each language of the docs, and its text has `lang="en"`.
A page in another language shows a note under the heading of the API reference that tells the reader so.
The props of one idea use one wording in each component, such as the openings in §13.9.
A controlled or a default state names its state, such as "Controlled open state".
The kit text uses the same words as the TSDoc.

13.11 The text of a demo shows in the language of the reader.
`pnpm intl` writes a catalog entry for each literal of `pages/` and of `src/docs/data` that is text.
Such a literal is JSX text or a string as a JSX child.
It is also the value of a text attribute, a text prop, or a text property of an object.
A list or an arrow function in such a place gives text too, and so does the `return` of a component.
The names of text are the names that `intl-coverage-boundary.test.ts` reads.
A check and a summary give text too.
That text is the value of `error` and of `summarize`, and the message of each check of `validate` or each value of `fieldErrors`.
The docs plugin builds the copy of each module in each language with the translations in place, and "Show code" shows the copy.
Thus a demo holds plain literals, not messages.
Write the character in JSX text, not a character reference such as `&amp;`.
A template is text in the same places when each value is a name, a property, an item of a list, or a call.
Examples are `` `Edit ${row.name}` ``, `` `${value} of 5, ${levels[value]}` ``, and `` `${miles(span)} across` ``.
Its message holds an argument for each value, such as `Edit {name}`, `{value} of 5, {levels}`, or `{miles} across`.
Another template stays as written, so put such a value in JSX next to its text.
A word of the demo data, such as a status, comes from a call of `words` (`src/docs/data/words.ts`).
The data holds the key, and the demo shows the word.
Its message id holds the domain and the key, so the same English word can have another translation in another domain.
When you add or change a demo text, run `pnpm intl`.
With a translation in `src/docs/lang`, also add the text to it.
A text that is the same in each language, such as a file name or a shortcut, keeps its English text in the translation.
`demo-text-boundary.test.ts` holds the places of a demo text, and `docs-intl-catalog-boundary.test.ts` holds the catalog of the docs equal to the output of `pnpm intl`.

13.12 In a demo, the body text under a title is `<Text tone="muted">`.
Examples are the body of a Card, a Dialog, and a Sheet.

13.13 The docs app uses React, Vite, TypeScript, and CSS as they are, with as few parts as possible.
Make it fast through correct code and bug fixes, not through a trick.
A link that blocks the render, such as `rel="expect"`, is a trick.
A script that runs before the paint is a trick (§3.13).
The docs bundle a set of the grammars and themes of Shiki (`src/docs/plugin/shiki-set.ts`).
Each language that a fence or a `CodeBlock` of the docs names is in the set, because the build shows another language as plain text.
`shiki-set-boundary.test.ts` holds the rule.

13.14 A component page lists its sections in one order.
The Playground comes first, and the API table comes last.
The features of the component come after the Playground, in the order of the author: the most common feature first.
The examples of the states come after the features, in this order:

1. Controlled (`controlled`).
2. Disabled (`disabled`).
3. A disabled part, such as `disabled-item` or `disabled-option`.
4. Read-only (`read-only`).
5. Validation (`validation`).
   An `in-a-form` example that validates fills this place, and so does the `invalid-message` example of DateInput.
6. In a form (`in-a-form` or `in-a-field`).

A component page shows no Skeleton and no Glass example.
The Skeleton page and the Glass page show them.
A page shows a state when its component has the state.
A text field, a choice field, a disclosure, and an overlay show Controlled.
The Controlled example is the instance of the playground with one `useState`, at the start value of the playground or empty.
The state has the name of its prop (`value`, `checked`, or `open`).
The example gives the state and its change event, and nothing more.
The page shows it in `ExampleControlled`, not in `Example`.
Its Actions show each call of the change event on each load, not only under `?debug`, and `None` before the first call.
Thus the example shows no readout of its own.
The Actions write the event of a form control with the state of the control, such as `onChange("<change: Weekly>")`.
A feature example that controls the state does not replace it, because the reader looks for the title.
A field shows Disabled, Read-only, and Validation when it takes them.
The page shows Disabled and Read-only in `ExampleState`, which renders the playground with `disabled` or `readOnly` set.
Write the state as an example file only when one prop on the playground instance does not show it.
An example is a list that must reorder.
Also write it when the instance is a landmark with a name, because two landmarks of a page cannot have the same name.
The playground of a field starts at a value, so that its states show one.
When the type of the value changes with a field of the playground, such as `multiple` or `range`, the playground has no start value.
Write its states as example files with a value.

Each written example of a state has one shape.
It shows the instance of the playground, with its name and its data.
A written Disabled or Read-only example adds the state, and only the part that the playground cannot give, such as a value or another name.
A disabled part shows the data of the playground with one item disabled.
A Validation example shows one Field with `severity="error"`, a Label, the control, and a Message that is an instruction (§13.4).
The Fieldset page shows the other severities.
An In a field example shows a Field with a Label, a Description, and the control.
An In a form example puts that field in a Form, with a submit button.
A state example holds no Description that tells why the state is set.

Components that share examples, such as Alert and Banner, list them in the same order.
`demo-order-boundary.test.ts` holds the order, the frame, the one state of each Controlled example, and the one error field of each Validation example.
`state-presence-boundary.test.ts` holds the presence of Controlled, Disabled, and Read-only, from the API data of the component of each playground.
Review holds the presence of Validation and of the other states.

13.15 An example shows one case of one feature, at fixed props.
It holds no control whose only job is to drive the demo.
Examples are a button that fills a bar, sets a random value, or simulates a load.
The playground shows a range of values or a change of a value, so an example shows no gallery of the values of one prop.
When the reader must drive the case, such as a form that loads, the example takes the value as a prop.
The page then gives a control for that prop in the `controls` of `Example`, which the frame shows over the instance.
A control of the pattern stays, such as the trigger of an overlay, the submit of a form, or the bulk actions of a Grid.
The frame gives Reset (`remount="reset"`) to an example that changes its state, and Replay (`remount="replay"`) to an example that animates when it mounts.
A component with a playground shows Animated in `ExampleState` with `state="animate"`.
A component with no playground shows it in a written `animated.tsx`, with `remount="replay"`.
`demo-remount-boundary.test.ts` holds that an example writes no Reset or Replay of its own, and that each written Animated example has Replay.
Review holds the other demo-only controls.

13.16 A chart in a chat demo that keeps its aspect ratio is in a `ResizablePanel` with `defaultSize={50}` and `minSize={30}`.
Thus the reader can make it narrower than the column.
A chart with `aspectRatio={false}` is exempt.
A chart that a citation target draws in its `render` is also exempt.
`chat-chart-frame-boundary.test.ts` holds the rule.
