# Vinyl

A record collection on [Discogs](https://www.discogs.com), with a page of its own.

```bash
pnpm --filter vinyl dev
```

The app runs on port 3005.

Each push to `main` deploys the app to `vinyl.ivoryimage.dev`, through the `vinyl` component of [`.do/app.yaml`](../../.do/app.yaml).

```bash
pnpm --filter vinyl test
```

To check the covers on a phone across page loads, run the WebKit test with a local image server.

```bash
pnpm turbo run build --filter='vinyl^...'
pnpm --filter vinyl exec playwright install webkit
pnpm --filter vinyl test:webkit
```

Anyone with a Discogs account can sign in, and the app then shows and edits the collection of that account.
It has no database, so each edit goes to Discogs, also in development.
`.env.example` names the secrets.
In development, the app runs without them, and only a sign-in with a personal access token works.

## The sign-in

The page `/login` has two ways in (`src/components/sign-in`).

- "Continue with Discogs" uses [OAuth 1.0a](https://www.discogs.com/developers).
  `/login/discogs` gets a request token and sends the user to Discogs, and `/login/discogs/callback` gets the token of the user (`src/server/discogs-oauth.ts`).
  The callback takes only the request token that the same browser started with, so a link cannot sign a person in to the account of another one.
- "Use a token" opens `/login/token`, which takes a personal access token.
  A user makes that token in the settings of Discogs.

Discogs tells whose token it is, and the app then keeps the token and the name of the account in a cookie (`src/server/session.ts`).
The cookie is encrypted with `VINYL_SESSION_KEY`, no script can read it, and it lasts for 90 days.
The server stores no token.
A token can do all that the API of Discogs lets its user do, because Discogs has no smaller permissions.

"Sign out" deletes the cookie.
Only the user can take the token back, in the settings of Discogs.
The app then signs the user out at the next request that Discogs refuses.
Readers share some reads of the catalog, so the app first asks Discogs about the token of the user itself (`isRevoked`).

## The collection

The home page, `/`, has no content (`app/route.ts`): it sends a guest to the sign-in, and a user to the collection at `/collection/{id}`.
The id is the name of the user on Discogs.
That page is the whole app for its owner, and [a page that only reads](#the-shared-collection) for each other reader.

The page reads the records and the folders on the server before it renders, so the first paint is the settled page.
It then has the name of the folder or of the artist in the title (`src/hooks/use-server-lists.tsx`), and the viewer of the record that the address opens.

The server keeps the lists for its owner in memory for three hours, so the page does not wait for Discogs (`src/server/collection.ts`).
The browser then reads them again when the page opens, and a change on Discogs then shows a moment after the page.
If two tabs refresh the same list at the same time, one server process can use one Discogs read for both.
While the server has a list, a page that loads during that read, or after one that failed, gets that list and does not wait.
Each edit makes the server drop the lists, so the next page after it waits for Discogs.
The browser reads the lists again each 30 minutes, because the terms of Discogs let no page show data that is older than six hours.

If a refresh of the records or folders fails, the page keeps the last list and shows one warning above the collection.
The owner or a visitor can select Retry to read only the lists that failed.
A local edit does not clear the warning.
The warning goes away when both lists recover, also after an automatic refresh.

A change of the open record alone leaves the wall or list in place, so the page skips the filter and the sort.
The address names a record that opens from the page, as `?record={id}`, so Back closes it (`src/components/collection/collection.tsx`).
A step in the history stops the browser of a phone for some frames, so the address changes only after the cover lands and the record is out.
On a close, it changes after the cover is back in its place.
Edit is the exception: the form that it opens is in the address at once.
With `&edit=true`, the form that edits the record is open over it, and Back closes the form first.
A visitor of a shared collection gets the record alone.
It can also name an artist, as `?artist={id}` with the id of Discogs, and then the page shows the records of that artist.
The name of an artist on an open record is that link, where the collection has a record of the artist.
In the same way, `?folder={id}` shows the records of a folder, and `?folder=none` those in no folder.

A record is in one folder, or in none.
The last step of the title opens a menu with each folder, except on the page of an artist.
After the name comes the number of its records, as "Jazz (3)", and with a filter the number of those that match.
On a phone, the title of a folder has no step before it, because the menu also leads to the whole collection.
A long name clips before its number.
The menu also opens the two dialogs of `src/components/folder-actions`.
One dialog names a folder, and the other lists the folders to rename and delete.
"New folder" in the title menu opens the new folder only if the address still matches the address at the start.
The folders are in the order of their names, because Discogs keeps no other order.
The menu of a record moves it to a folder.
A move and a deletion start at once, and their toast takes them back.
Changes of existing records run one at a time.
Each change uses the folder of the copy in the held list, not the folder of an old menu or form.
If the list has no copy, the request uses the earlier reference and Discogs can refuse it.
If a collection read runs when a change updates the held list, the shared query client starts that read again.
A deletion moves the records out first, because Discogs refuses to delete a folder that has a record.
When the deletion ends, the page shows the whole collection only if the address still shows the deleted folder.
Its Undo makes a new folder with a new id, because Discogs gives each folder its id.
A new record goes into the folder that the page shows.

The header stays at the top in each view, and has the title, the search, and the menu of the account.
The settings are in that menu.
The foot stays at the bottom, and has the credit of Discogs and the controls of the records: the selection, the sort, and the filter (`src/components/collection-controls`).
Each control is an icon, and its name tells its state.

The collection shows as a wall of pictures, or as a list.
The list is the same on each screen (`src/components/collection/record-list.tsx`).
The page scrolls in both views, so a tap on the status bar of a phone can return to the top.
Each record of the list keeps its button, accessible name, and space on the page.
The server draws the first group and the groups in view at the last scroll, including their pictures, text, and stars.
After hydration, the list also draws groups near the screen.
The setting "View" picks one of them.
The page names the views "Grid" and "List", and the cookie of the settings names them `wall` and `list`.
An older cookie names the list `grid`.
The setting "Thumbnail" picks what the two views show of each record: its cover, or [the disc itself](#the-drawing-of-a-record).
The setting "Thumbnail size" sets the size of that picture.
On the wall, a smaller picture puts more records in a row.
A press on the picture or on the row opens the same album viewer.
A row of the list has the title, the artist, and the stars, each on a line of its own.
A record with no stars has two lines.
The first record in view stays in view when the user changes the view (`src/hooks/use-kept-place.ts`).
A binary search finds the row at the header, then the page checks each card in that row because their heights can differ.
The covers that the reader last had in view load before the others, because a page that loads again opens at the same scroll (`src/hooks/use-covers-in-view.tsx`).
At the end of a scroll, the page uses a binary search to find the bottom of the view.
It checks the rows back to the top of the screen.
A cookie holds their place, so the server can name them.
With no cookie, the first covers load before the others.
`CoverArt` asks the browser to decode a visible picture with the page.
It checks for a failed image on mount and listens for later errors in the capture phase.
Thus Next does not set the image address again to repeat a missed error.
The viewer of a record loads in idle time.
A press on a record starts the load of the viewer as soon as the finger touches the wall or the list.
Only the click opens the record, so a scroll or a long press does not open it.
When the reader opens a record, the viewer can show it as soon as its code is ready.
It waits for no change of the address, and any later step in the history decides what it shows.
The viewer uses `Lightbox` from `ui`.
It raises the cover from the wall or the row and returns it there on close.
With no thumbnail, or with reduced motion, the cover fades in place.
A page that starts with an open record loads the code that it needs at once.
`src/utilities/record-sort.ts` sorts the records for both, and a record with no value for the sort comes last.
The year, the rating, the format, and the condition put the records under muted subtitles in both, such as a decade for the year (`src/utilities/record-sections.ts`).
The other sorts, such as the date added, show one list with no subtitle.
A menu sets the sort.
A dialog filters the collection by decade, genre, format, condition, and rating (`src/components/filter-dialog`).
The filter checks which fields have picks once for the list.
A record must match at least one pick in each of those fields.
The choices come from the records of the page and from the filter.
"Clear filters" shows only while a field has a pick.
The address holds the filter, as `?decade=1970&genre=jazz`, and `src/utilities/record-filter.ts` has its rules.
The year is the one when the album came out first, and the details of a record also show the date of its pressing.
The collection of Discogs gives only the year of the pressing, so the server reads the other one from the master of each album (`src/server/album-years.ts`).
It keeps the year for five hours in memory, apart from the lists, so an edit does not drop it.
The page of the owner asks for the years that are missing, 10 at a time (`src/queries/album-years-queries.ts`).
These reads and the tracks ahead of a reader share half of the requests of a minute.
A collection of 100 albums thus takes about five minutes, after a deployment and each time the years expire.
Until the server has the year of an album, and for an album with none, the year is that of the pressing.
A visitor gets the years that the server has, and asks for none, because all visitors share the requests of the app.
One cookie holds the view, the picture of a record and its size, and the sort (`src/utilities/collection-settings.ts`).
The server reads it, and renders the page as the user left it.

The user selects records to move or remove together, in the same way in the two views (`src/components/selection-bar`).
A button in the foot starts the selection and ends it.
A long press of a finger also starts it, with the record under the finger (`src/hooks/use-hold-to-select.ts`).
While the user selects, a press on a record selects it and does not open it.
Each record is then a checkbox, with a circle before its title and its artist (`src/components/pick-mark`).
A card at the bottom of the page has the first three covers, a count of the others, and the actions.
With no record selected, the card has only the button that ends the selection.
Where the page shows covers, those of the card have the same size, so the browser has most of them.
When the user selects each record of a page with more than three, the card has empty sleeves in place of the covers.
The card stands on the foot, so the filter stays in reach.
It slides in from the bottom of the screen, and out again.
The selection ends with "Done", with the button in the foot, or with a change of the filter, the folder, or the artist.
A successful move or removal ends only the selection that started it.
It stays when the user lets go of the last record.

The choice of the pressing is a row under the artist (`src/components/release-viewer/pressing-field.tsx`).
It shows only what tells the pressing apart, such as its color, and a press on it opens the list with the cover and the facts of each pressing.
Discogs can have many pressings with the same country, year, and number.
A name that more than one pressing has gets the facts that differ, such as `Reissue`, and the number of owners when no other fact differs (`src/utilities/pressing-names.ts`).
Discogs gives each result of a search its own cover, so the list needs no other request.
It is there from the start, also for an album with one pressing, so the page does not move when the other pressings load.
While they load, the open list ends with a loader.

If the read fails, a message in the row tells the user that the list can be incomplete.
Retry requests only the list of pressings.
The user can still select a pressing and add it to the collection.
If the new list omits the selected pressing, the list keeps that pressing with the matches of the search.

A release with no master on Discogs is an album of its own.
For that release, the page skips the request for other pressings and the list has no loader.

One press adds a pressing of the catalog, with no form.
The press does not wait for the page: `useAddRecord` reads what is not there yet, and then adds the record.
It does so also when the user leaves the album, and the button then still has its loader when the user comes back.
Discogs answers an add with only the id of the copy, and a read a moment later can miss it.
If a refresh already found the copy, the page keeps it.
Otherwise `src/utilities/release-record.ts` makes the record from the pressing and takes the rating from the list when the add ends.
If the last copy left the collection during the add, the page uses the rating from the start of the add.
After an add, the same button is Undo until the user leaves the album.
An album opens on the pressing that the collection has, when the search or the scan found it.
Beside the button, a link opens the copy of the user, also when that copy is another pressing.
After a scan that matches one album, an add goes back to the camera for the next sleeve.

The title and the artist are under the cover.
The buttons of the record are beside the close button.
The records of the album come out at the edge of the cover while it opens (`src/components/record-view/record-discs.tsx`).

On a phone, the album opens as one page.
The cover flies to the top of the screen, and half of the last record shows.
The tracks of all records are under the artist, and the facts follow them.
Only this part scrolls, so the cover and the title stay in view.

The record whose tracks are at the top of the list is bright, and a press on a record goes to its tracks (`src/components/record-view/use-disc-in-view.ts`).
The picture on the label makes one turn over the whole scroll, which is a scroll timeline in `app/globals.css`.
On a low screen the cover is smaller, so that the tracks have room.

On a wide or a short screen, a quarter of one record shows, and half of it beside its tracks.
Under the pointer or with the focus, it comes out halfway between the two.
Several records are out that far from the start, each with the same part in view, and they stay still under the pointer.
Only the light tells which one a press picks, because a record that moves takes the next one away from the pointer.
A press on a record shows its tracks, and the album moves to one side to make room for them.
A second press puts the record back, and so does Escape.
The button "Record details" opens a dialog with all the facts (`src/components/record-view/details-button.tsx`), and the tracks stay as they are behind it.

The menu of the owner edits, moves, or removes the record.
The form is a dialog (`src/components/edit-dialog`) with the album as its title, and it has the rating, the two conditions, and the notes.
The last three are the fields that Discogs gives each collection.
Discogs rates the release and not the copy, so two copies of a pressing have one rating.
It sends only the fields that the user changed since the form opened.
Discogs has no request that clears a condition, so the form can change a saved one but not clear it.
After a failed save, an open collection reads its list again, because Discogs can write some fields before the failure.

An edit of many records sends 10 in each request of the browser (`src/queries/in-parts.ts`), and Discogs gets one request for each record.
The limit of Discogs holds, so an edit of more than about 40 records takes longer than a minute.

## The tracks

The collection has no tracks.
The viewer of a record reads its pressing from the catalog, and the server keeps the answer for an hour.
If the read fails, a message takes the place of the tracks, and Retry reads them again.
Most tracks are in the browser before the reader opens the record (`src/hooks/use-tracks-ahead.ts`).
When the page is still, the hook reads the tracks of the records in view, two at a time.
The record under the mouse or with the focus goes first.
An open does not wait for these reads.
They take at most half of the requests of a minute, and the server answers the others with `204`.
The hook then rests for 15 seconds.
In the search, the row under the mouse or the highlight of the keyboard loads its tracks after a short rest (`src/components/record-search/use-search-ahead.ts`).
When a pressing lists no tracks, the viewer shows the tracks of its master on Discogs, if it has one.
When a pressing lists its tracks with no lengths, each track has the length of the track of the master with the same title (`src/utilities/track-lengths.ts`).
The server keeps these tracks for an hour from the start of the master read.
Other pressings of the same master can use that read, but they do not extend the hour.

`src/utilities/record-sides.ts` finds the records of an album and their sides in the positions of the tracks.
Two sides are on each record, so `C1` is on the second one.
When a position names no side, such as `1`, the album shows one record with all its tracks, because a wrong split is worse than none.
The sleeve shows one record while the tracks load, and the others come out when they are there.
On a wide or a short screen, a record with the keyboard focus comes 75% out, or to the margin of the page.
When its tracks show, it goes back to its place with the others, in the time of the album that moves.
The list has a heading for each side, and on a phone also one for the details, each with the same space above and below it.
Beside the cover, it is in the middle of the height of the screen, with the line of the close button clear above it and the same space clear below it.
It scrolls only when it does not fit, and it then fades at each edge with more tracks past it.
It scrolls on its own, so a swipe in the list does not close the viewer.
The longest duration sets the width of the last column, also for a row with no duration.

## The shared collection

The owner of a collection and its visitors have the same address, `/collection/{id}` (`app/collection/[id]/page.tsx`).
Anyone can open the link of the collection, also with no session.

The app reads the collection of a visitor with its own key, which sees only what Discogs shows to everyone.
Thus the page follows the privacy setting of the collection on Discogs.
The app also uses its key when the reader is signed in, so the kept lists never have what Discogs shows to one person only.
At the address of a private collection, or of none, a guest goes to the sign-in, and another user sees "not found".
Search engines do not list the page.

The page of a visitor uses the components of the collection, and `useSharedId` (`src/hooks/use-shared-id.tsx`) tells them that it is shared.
It then only reads: a visitor sorts, filters, searches, and opens the records, and has no action that changes them.
Its heading is "Collection", as for the owner and in the menu of the folders.
The title of its tab is "Collection | Vinyl", and that of the owner is "Vinyl" alone.
The server takes the conditions and the notes out of what it sends, because Discogs shows them to nobody but the owner.

The page and the paths that it reads need no session.
One of them gives the tracks, and only for a record of the collection, so a guest cannot send other requests to Discogs.
A visitor can name any collection, and all visitors share the requests of the app.
So the server reads at most ten collections in five minutes for one network (`src/server/reader-network.ts`), and a collection that it still keeps does not count.
Over that limit, the answer is that Discogs is busy.
For the tracks, a signed-in reader uses their own requests (`answerAnyone` in `src/server/routes.ts`).

## The catalog

The server of the app is the only reader of the [API of Discogs](https://www.discogs.com/developers), because it holds the tokens.
The browser asks the route handlers in `app/api`, which answer only a signed-in user, except for `app/api/collections`.
A write must come from a page of the app, which `sec-fetch-site` tells.
The browser loads the covers from Discogs, and the server stores none.

`src/server/discogs-client.ts` sends each request, except the two that get a token (`src/server/discogs-oauth.ts`).
Each function that asks Discogs takes the credential that signs the request (`src/server/account.ts`).
Discogs takes 60 requests in a minute with each token, and `request-window.ts` holds that limit for the process, with a queue for each token.
All guests share one more queue, that of the key of the app, so they do not slow down a user in their own collection.
The collection of another person comes through that queue too, also for a signed-in user.
The lists of the owner are also apart for each token, so a token that the user took back opens no list that a newer sign-in read.
It can open its own kept list for three hours at most.
After an edit on one device, a page on another one can thus show the earlier list for a moment.
Next builds the pages and the route handlers as two copies of a module, so `in-process.ts` keeps the limit and the lists outside both.
A request in the background starts only when no reader waits.
It leaves 10 requests of each minute free, so a record or a page still opens during an edit of many records.
A second instance of the app would have a limit of its own, so the app must run as one instance.
When Discogs is busy, the browser asks again every few seconds, and the search says so.
After the last try, the search has a row that asks again.

A person writes each field of Discogs, so `discogs-reader.ts` checks each one and leaves out a field that does not match.
It also takes the number out of a name such as `Harbor (2)`.
A search asks for vinyl releases only, and groups them by album.
It does not ask for albums, because Discogs gives an album the format of its main release, which can be a CD.
Each release is one pressing.

If no result names all the words, the search can try again without the last word.
Searches for the same text share a read until it ends, even if Discogs takes more than 10 seconds.
Only the shorter search can use a completed answer.
The server can reuse that answer for 10 seconds from the start of the read.
The search ranks the results by the full text and keeps each pressing once.
A separate request for one album returns at most 100 pressings, those that most people own first.

When the browser cancels a search, the server drops its requests from the queue and stops those in progress.
A shared read continues until its last reader leaves.
Each request that started still counts against the limit of Discogs.

The scanner opens from a button in the field of the search, and from a button of an empty collection.
The browser loads the code for Search and Scan in idle time or when the reader reaches a button.
A failed load shows a message only when the reader tries to open Search or Scan.
The next press or keyboard shortcut tries again.

One field takes a title, an artist, a barcode, or the number on the spine.
A switch beside the field changes the search between the collection and every record.
Each open starts with the collection, and neither search lists a record until the reader types.
Until the rows are there, the field has a ripple.
The rows change only when the reader stops typing (`src/components/record-search/use-settled-text.ts`).
A collection with no record starts with every record, and so does a barcode that the scan did not find.
The browser has the list of the collection, so that search takes the same kinds of text with no request (`src/utilities/search-records.ts`).
The first search with text keeps each title, artist and catalog number in lower case and without accents for later searches.
A search by the start of a catalog number uses the same text without spaces or hyphens.
A change to a record replaces it, so the search reads its new text.

A pick opens the album viewer over the search.
The results stay in place, so a close returns to the same query, scope and scroll position.
The catalog adds the choice of pressing and the actions of the collection to the viewer (`src/components/release-viewer`).
A pick of an owned copy then shows the record in the same viewer (`src/components/album-viewer`).
The address does not name a record that shows in the search, or its form.

People write the color of the vinyl in the free text of a format, such as `Red Marble`, and `src/utilities/vinyl-color.ts` finds the texts that name one.
Such a text is the fact "Color" of a record, which comes after the format, and another text is its note.
The fact shows the whole text, also what is in parentheses or square brackets.

## The drawing of a record

`src/components/vinyl-disc` draws a record from its size, always in black.
The text of a color is too free to draw the vinyl as it is.
A 12-inch record fills its square, and a 10-inch or 7-inch one is smaller, to the same scale.
In the viewer each record fills its sleeve, and its label has the cover.
Its label has the size of the label on such a record.
`bg-disc-grooves` in `app/globals.css` has the grooves, the gaps between the tracks, and the light on them.
`bg-disc-rim` has the light on the edge of the disc.

## The terms of Discogs

The [terms of the API](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use) ask for three things.

- The words "Data provided by Discogs." are directly next to the data, as a link to its page on Discogs with no `nofollow`.
  The app differs from this by choice: the credit is in one place, and it is not a link to the page of the data.
  The foot of the collection (`src/components/collection-foot`) stays on the screen in each view, and has the words as a button.
  They are also the title of its dialog.
  An open record, an album, and the results of the search have no credit of their own.
- A notice tells that Discogs does not endorse the app.
  It is the only text of that dialog.
- No page shows data that is older than six hours.

## The scanner

`src/components/barcode-scanner` reads the barcode from the camera.
The scanner is dark glass in both themes, and the page shows through it until the camera gives a picture.
Safari has no barcode reader of its own, so [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) decodes the picture in the browser, and no picture leaves the device.
The decoder loads on the first scan, from the app and not from the CDN that the library names by default.
A browser gives the camera only to a page on HTTPS or on `localhost`.

A scan that matches one album pauses the camera and fades the album in over the scanner.
A close or an add returns to the camera.
A scan that matches none, or more than one, goes on in the search.
The scanner has no way to the search of its own, because a close returns to the page with its search button.
When the reader leaves the scanner, the browser stops the lookup unless the search still needs it.

## The link preview

Each link of the app gives a message app a preview with the name of the app and `app/opengraph-image.png`.
A message app has no session, so the home page sends it to the sign-in.
The link of a shared collection opens its page, and the preview of that link names no record and no person.
