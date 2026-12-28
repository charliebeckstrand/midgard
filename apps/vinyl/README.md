# Vinyl

Your record collection.

```bash
pnpm --filter vinyl dev
```

The app runs on port 3005.

Each push to `main` deploys the app to `vinyl.ivoryimage.dev`, through the `vinyl` component of [`.do/app.yaml`](../../.do/app.yaml).

```bash
pnpm --filter vinyl test
```

`withAuth` sends each `/auth/*` and `/api/*` path that the app does not serve to the gateway at `BIFROST_URL` (see [`.env.example`](.env.example)).
The sign-in pages and the account page at `/account` come from `shared`, as in the places app.

## The collection

The home page, `/`, has no content (`app/route.ts`): it sends a guest to the sign-in, and a user to their collection at `/collection/{id}`.
That page is the whole app for its owner, and [a page that only reads](#the-shared-collection) for each other reader.

Mimir, in asgard, stores the records of each user, and its paths under `/api/vinyl` go through the gateway.
The page reads the list on the server before it renders, so the first paint is the settled page.
It then has the name of the folder or of the artist in the title (`src/hooks/use-server-lists.tsx`), and the drawer of the record that the address opens.
The list has no tracks, and the browser reads them after the page shows (see [The tracks](#the-tracks)).
The address names a record that opens from the page, as `?record={id}`, so Back closes it (`src/hooks/use-collection-address.ts`).
It can also name an artist, as `?artist={id}` with the id of MusicBrainz, and then the page shows the records of that artist.
The name of an artist on an open record is that link, where the collection has a record of the artist.
In the same way, `?folder={id}` shows the records of a folder, and `?folder=none` those in no folder.

A record is in one folder, or in none.
The last step of the title opens a menu with each folder, except on the page of an artist.
After the name comes the number of its records, as "Jazz (3)", and with a filter the number of those that match.
On a phone, a long name clips before its number.
The menu also opens the two dialogs of `src/components/folder-actions`.
One dialog names a folder, and the other lists the folders to order, rename, and delete.
The menu of a record moves it to a folder.
A move and a deletion happen at once, and their toast takes them back.
A deletion keeps the records, and its Undo makes a new folder with a new id, because Mimir gives each folder its id.
A new record goes into the folder that the page shows.

The header and the bar under it stay at the top in each view.
On a phone, the settings are in the menu of the account, so the title has room.

The collection shows as a wall of covers, or as a list, which is the rows of a Grid (`src/components/record-grid`).
The page names the views "Covers" and "List", and the cookie of the settings names the list `grid`.
On a phone, a row of the list has the title, the artist, and the stars, each on a line of its own.
A record with no stars has two lines.
The first covers of the wall load before the others.
The code of the Grid and of the drawer of a record loads in idle time, so the page does not wait for it.
A page that starts in the Grid, or with an open record, loads the code that it needs at once.
`src/utilities/record-sort.ts` sorts the records for both, and a record with no value for the sort comes last.
The date added, the year, the rating, the format, and the condition put the records under muted subtitles in both, such as a decade for the year (`src/utilities/record-sections.ts`).
A menu sets the sort, and in the Grid of a wide screen the headers do.
A drawer filters the collection by decade, genre, format, condition, and rating (`src/components/filter-drawer`).
A record matches when it has one of the picks of each field.
The choices come from the records of the page and from the filter.
"Clear filters" shows only while a field has a pick.
The address holds the filter, as `?decade=1970&genre=jazz`, and `src/utilities/record-filter.ts` has its rules.
The label, the folder, the number, the format, the condition, and the price start as hidden columns.
One cookie holds the view, the sort, the columns, and the size of the covers in the Grid (`src/utilities/collection-settings.ts`).
It also holds whether the user closed the note in "Restore".
The server reads it, and renders the page as the user left it.

The user selects records to move or remove together, in the same way in the two views (`src/components/selection-bar`).
A long press of a finger selects a record (`src/hooks/use-hold-to-select.ts`), and so does the circle on a cover under a mouse.
In the menu "More" of the page, "Select" starts with no record, and "Select all" takes each record of the page.
While the user selects, a press on a record selects it and does not open it.
The cover has the mark (`src/components/pick-mark`).
On a wide screen, the Grid has checkboxes in place of the mark.
A card at the bottom of the page has the first three covers, a count of the others, and the actions.
Its covers have the size of those on the page, so the browser has most of them.
When the user selects each record of a page with more than three, the card has empty sleeves in place of the covers.
The card slides in from the bottom of the screen, and out again.
The selection ends with "Done", with a move or a removal of the records, and with a change of the filter, the folder, or the artist.
It stays when the user lets go of the last record.

The menu "More" downloads the records of the page as CSV or Excel, and that of the selection downloads the selected ones (`src/components/records-menu`).
The file keeps the order of the page, and has each field that the user can read or edit, also those that the Grid hides (`src/utilities/export-columns.ts`).
Its last two columns are the ids of the release in MusicBrainz and in Discogs.
It has no pictures and no tracks.

The first fact of an album of the catalog is the choice of its pressing (`src/components/release-drawer/pressing-field.tsx`).
It is there from the start, also for an album with one pressing, so the page does not move when the other pressings load.
While they load, the open list ends with a loader.
One press adds a pressing of the catalog, with no form.
The press does not wait for the page: `useAddRecord` reads what is not there yet, and then adds the record.
It does so also when the user leaves the album, and the button then still has its loader when the user comes back.
`src/utilities/release-draft.ts` copies what MusicBrainz tells about it, because the collection must not change or go empty when MusicBrainz does.
After an add, the same button is Undo until the user leaves the album.
After a scan that matches one album, an add goes back to the camera for the next sleeve.
A record that the catalog does not have comes only from an import, and it has no artist link, because MusicBrainz gives it no id.

An open record shows its facts and its photos, and its menu edits or removes the record.
On a phone, the facts end with the genres and the rating, and "Show more" has the others (`src/components/record-view/record-facts.tsx`).
For a record with no stars, the row "Rating" is the first item of "Show more".
It stays there while the record is open, so the first press on a star does not move the stars.
"Show more" always hides two or more items: when it would hide one, that item shows and the button does not.
An album of the catalog has the genres after these, because they load last.
Their row is there from the start, so they add no row over the tracks.
A press on a star of the row "Rating" saves at once.
The form is in `src/components/edit-drawer`, and each field is optional.
It has only the fields about the copy of the user, because the facts of the album come from the catalog or from an import.
Mimir replaces a record as a whole, so `useSaveRecord` reads the record before each save and sends the fields that do not change.
The form gives it only the fields that the user changed since the form opened.
The photos of the user are apart from the cover, and `shared/photos` uploads them.
"Choose cover" opens `src/components/cover-drawer`, and a choice there saves at once.
It has the covers of the vinyl pressings in the first 100 releases of the album, and that of the pressing on record.
The last tile uploads a picture of the user, which then becomes the cover.

## The tracks

The collection keeps the tracks of its records, so MusicBrainz can be busy when a user opens one.
One request gives those of all the records, and the page keeps the answer (`src/queries/tracks-queries.ts`).
The drawer of a record then opens with its tracks.

An add from the catalog stores the tracks with the record.
An import stores none, and MusicBrainz lists some pressings without them.
For these records, the page reads the tracks from the catalog and saves them, one record after the other (`src/components/track-fill`).
It does so only while the user can see the page, and each request of a reader goes first.
A record that fails waits until the page shows again.

The tracks are those of the pressing.
For a record that has only its album, or whose pressing lists no tracks, they are those of another release of the album.
A vinyl release comes first, then an official one, then the earliest, out of the first 25 releases.
A record that MusicBrainz does not know has none.

On a wide screen, the tracks are beside the cover and spread over its height (`src/components/record-view`).
When two or more do not fit, "Show more" has the last line.
When only the last one does not fit, it goes past the cover.
Fewer than five tracks that fit keep their small gaps, and start at the top.
On a phone, the tracks are the last part of the album, and each one shows.
In each row, the place of the length is as wide as the longest one of the list, so a title never goes into it.

A drawer can open before its tracks are there, for example from a link to a record, and then they do not move it.
On a wide screen, their column is not higher than the cover.
It is higher when a first title is too high for the cover, or when only the last track does not fit.
On a phone, their box has a height of its own, and a longer list scrolls.
An album of the catalog always has this box.

A shared page reads the tracks in the same way.
It saves none, and asks the catalog only for the record that the visitor opens.

## The shared collection

The owner of a collection and its visitors have the same address, `/collection/{id}` (`app/collection/[id]/page.tsx`).
Anyone can open the link of a public collection, also with no session.
Mimir gives each collection its id, which is not the id of the user.
In the collection of the user, "Share" is at the end of the menu "More".
It gives the link to the share sheet of the device, or copies it where there is none (`src/utilities/share-link.ts`).

A collection is public until its owner makes it private in the settings, in the tab "Collection" (`src/components/sharing-field`).
The menu of a private collection has no "Share".
Its link shows "not found" to another user, and works again when the collection is public again.
A guest goes to the sign-in first, because the guest can be the owner.
Search engines do not list the page.

The page of a visitor uses the components of the collection, and `useSharedId` (`src/hooks/use-shared-id.tsx`) tells them that it is shared.
It then only reads: a visitor sorts, filters, searches, and opens the records, and has no action that changes them.
Its heading is "Collection", as for the owner and in the menu of the folders.
The title of its tab is "Collection | Vinyl", and that of the owner is "Vinyl" alone.
Mimir does not send the price, the store, the date of the purchase, the notes, or the photos, so the page cannot show them.
It does send the folders, the conditions, the ratings, and a cover that the owner uploaded.

The proxy asks for no session on the page and on the paths that it reads (`proxy.ts`).
One of them gives the tracks of the catalog, and only for a record of a public collection, so a guest cannot send other requests to MusicBrainz.

## The import

The menu "More", and the page of an empty collection, import a CSV file (`src/components/import-dialog`).
The file is the collection that [Discogs exports](https://www.discogs.com/users/export), or one that this app exported.
The browser reads the file (`src/utilities/collection-file.ts`), and the file does not leave it.
The import leaves out a CD, and a record that the collection already has (`src/utilities/import-records.ts`).

`src/server/catalog-matches.ts` finds the records in MusicBrainz, 50 in each answer.
MusicBrainz links many of its releases to the same release of Discogs, and so the number of Discogs in the file finds the exact pressing.
For a record with no such link, the title and the artist find its album.
What the user wrote in the file stays, and MusicBrainz replaces the other fields.
A record that MusicBrainz does not know keeps the fields of the file, and has no cover.

Before an import adds anything, Mimir takes a snapshot of the records and the folders.
An import does not start when its snapshot fails.
An import into a collection with no record takes no snapshot, because there is nothing to restore.
Its toast then stays until the user closes it, because Undo is the one way back.

"Restore", in the same places as "Import", lists the last five snapshots, and puts one back or deletes it (`restore-dialog.tsx`).
It asks before each of the two.
Nothing takes a deletion back, and it does not change the collection.
A restore first takes a snapshot of what it replaces, so its toast takes it back too.
On the page of an empty collection, "Restore" shows only when a snapshot has a record.
An import, a restore, and the deletion of a snapshot run one at a time (`src/queries/snapshots-queries.ts`).

An import makes each folder that the user does not have, and its toast takes the whole import back.
A large file takes more than one request, so an import that fails can have added a part.
Then the toast takes back that part, and a new import of the file adds only the other records.
It stores no tracks, because the file has none, and the page fills them in after it.

## The catalog

[MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) gives the records, and the [Cover Art Archive](https://coverartarchive.org) gives their covers.
Both are free for an app that earns no money, and need no key.
The server of the app is the only reader of the records, because MusicBrainz takes one request each second from one address.
The browser asks the route handlers in `app/api/catalog`.
The handlers answer only a signed-in user, except for the tracks of a shared collection.

The archive redirects each cover twice, and no browser keeps the redirects, so the covers came late on each visit.
Thus the small copies come from `app/covers`, which passes them on, and the browser keeps each one for 30 days.
The server stores no picture.
A cover that changes in the archive can show the old picture for that time.
The large copy of the viewer comes from the archive itself.

`src/server/catalog.ts` reads the records, and `src/server/musicbrainz-client.ts` sends each request.
One queue in the process holds the limit of MusicBrainz, and the newest request goes first (`request-queue.ts`).
A request in the background starts only when no reader waits.
MusicBrainz is often busy and then answers `503`, so a request tries three times.
After that, the browser asks again every few seconds, and the search says that MusicBrainz is busy.
The server keeps a search for hours and a record for days.
Each request names the app and its address in its `User-Agent`, as MusicBrainz asks.
A second instance of the app would have a queue of its own, so the app must run as one instance.

A person writes each field of MusicBrainz, so `musicbrainz-reader.ts` checks each one and leaves out a field that does not match.
A search asks for vinyl releases only, and groups them by album.
Each release is one pressing.
The studio albums are first, and of these the one with the most pressings.
MusicBrainz gives no count of owners, and the count of the pressings is the nearest sign of the record that a person means.

Few old records have a barcode in MusicBrainz, and nearly all have a catalog number.
Thus one field takes a title, an artist, a barcode, or the number on the spine (`src/utilities/catalog-query.ts`).
A switch beside the field changes the search from every record to the collection.
The browser has the list of the collection, so that search takes the same kinds of text with no request (`src/utilities/search-records.ts`).

A pick shows in the search, in the place of the results, with "Search >" before its title and its artist.
"Search" goes back to the same results, at the same scroll place.
An album of the catalog comes from `src/components/release-drawer`, and a record of the collection from `src/components/record-drawer`.
Each has the same parts in the search as in its drawer (`src/components/album-panel`).
The address does not name a record that shows in the search.

MusicBrainz has no field for the color of the vinyl.
People write it in the note of a release, such as `transparent red, orange/black splatter`, and `src/utilities/vinyl-look.ts` reads it from there.
A note that names no color gives an outline of a disc, because the vinyl can have any color.

## The scanner

`src/components/barcode-scanner` reads the barcode from the camera.
Safari has no barcode reader of its own, so [`zxing-wasm`](https://github.com/Sec-ant/zxing-wasm) decodes the picture in the browser, and no picture leaves the device.
The decoder loads on the first scan, from the app and not from the CDN that the library names by default.
A browser gives the camera only to a page on HTTPS or on `localhost`.

A scan that matches one album opens it over the scanner, and an add there goes back to the camera.
A scan that matches none, or more than one, goes on in the search.

## The link preview

Each link of the app gives a message app a preview with the name of the app and `app/opengraph-image.png`.
A message app has no session, so the proxy sends it to the sign-in.
The link of a shared collection opens its page, and the preview of that link names no record and no person.
