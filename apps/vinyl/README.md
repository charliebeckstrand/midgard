# Vinyl

Your record collection.

```bash
pnpm --filter vinyl dev
```

The app runs on port 3005.

The app does not deploy yet.
[`.do/app.yaml`](../../.do/app.yaml) has no `vinyl` component, so a push to `main` does not build it.
To deploy it, add a `vinyl` service, the `vinyl.ivoryimage.dev` domain, and its ingress rule, as for `places`.

```bash
pnpm --filter vinyl test
```

`withAuth` sends each `/auth/*` and `/api/*` path that the app does not serve to the gateway at `BIFROST_URL` (see [`.env.example`](.env.example)).
The sign-in pages and the account page at `/account` come from `shared`, as in the places app.

## The link preview

Each link of the app gives a message app the same preview: the name, the description, and `app/opengraph-image.png`.
A message app has no session, so the proxy sends it to the sign-in, and the preview reads no record of a person.
