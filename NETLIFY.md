# Aishwary Farms on Netlify

Connect the repository to Netlify. The included `netlify.toml` builds with `npm run build`, publishes `dist`, and deploys the JavaScript function in `netlify/functions`. Deploy from the repository or through the Netlify CLI so the function is included.

In the Netlify site’s environment variables, configure these values for Functions. Keep secrets in Netlify’s environment settings.

| Variable | Value |
| --- | --- |
| `ADMIN_ORIGIN` | Production origin, such as `https://your-site.netlify.app`, with no path |
| `ADMIN_SESSION_SECRET` | Random secret of at least 43 characters |
| `NETLIFY_API_TOKEN` | Server-side Netlify token with access to this site |
| `NETLIFY_SITE_ID` | Optional override of Netlify’s `SITE_ID` |

Generate a session secret locally:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Redeploy after configuring the variables. Open `/login` and use the owner credentials. The server function stores only one-way email and salted password verifiers; the plain password is not included in the React bundle or source. The dashboard renews its short-lived access token every 60 seconds while open. The refresh session ends after eight hours. Changing the signing secret invalidates existing sessions.

The Netlify activity tab refreshes every 30 seconds while visible. It shows recent builds and deploys, published file count and total size where Netlify supplies sizes, and the current browser’s homepage response time. Bandwidth, quota consumption and account-wide activity are outside this view.

Open **Save destinations** in any website editor to connect GitHub and select the local project root or its `public` folder. GitHub uses a fine-grained Contents read/write token held in memory for the current dashboard session. The selected folder is remembered on supported browsers. The browser may request write permission again after a reload.

Use the editor's **Save** button to keep the draft in browser storage, commit the public content and media to GitHub, and update the selected project's `public/content.json` and media files. The Save results show the outcome for each destination. A connected Netlify production deploy applies the GitHub commit to the live site. Private family, account and inquiry records continue to use their authenticated workspace storage.

In **Gallery → Media library**, **Delete permanently** saves the updated draft to the browser and connected destinations in one action. Shared media shows affected references before removal. GitHub and the selected folder remove the original and its thumbnail. Select the project root to also remove matching copies from its `dist/assets` folder. Unconnected destinations appear in Save results and can be synced with **Save** after connection. When Netlify telemetry is configured, Save results confirms whether the deletion commit is the live production deploy. Deleted cover photos use the farm banner until a replacement is uploaded.

To enable daily cleanup, set `MEDIA_CLEANUP_GITHUB_TOKEN` in the Netlify Functions environment. Use a fine-grained token with Contents read/write for the publishing repository. The scheduled function deletes unreferenced files under `assets/thumb/`, `assets/media-cache/` and `assets/media-temp/` after it has tracked them as unused for at least 15 days. It checks both current content files before deleting and commits removals to `main`. Website originals and thumbnails used in either content file are retained. Thumbnail URLs revalidate so the browser refreshes them after a deployment.

Removal applies to the current branch and the new deploy. Earlier Git commits and Netlify deploy permalinks can still contain earlier copies. See GitHub's [repository history guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) and Netlify's [deploy deletion guidance](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/#manual-deploy-deletion-through-the-netlify-ui) for historical cleanup.

## Family tree

### Development and verification

Run `npm install`, then `npm run dev -- --host 127.0.0.1 --port 5173`.
Run `npm run test:family` for API and relationship validation, `npx playwright test` for desktop/mobile acceptance checks (Microsoft Edge must be installed), and `npm run build` for production. Browser checks start their own loopback server on port 5187 with temporary family data and isolated test credentials. They do not modify the real family store.

The existing database is a versioned JSON family document, not a relational SQL database. First access performs the version-1 import from the legacy Marathi family data; subsequent reads preserve saved members and ID-based links. No SQL migration command is needed. Keep `.netlify/family-*.json` when restarting local development. Local data does not automatically transfer to the Netlify store.

For configurable hashed owner credentials, Functions also accept `ADMIN_EMAIL_HASH` (SHA-256 of the lowercase email), `ADMIN_PASSWORD_SALT` (hex), and `ADMIN_PASSWORD_HASH` (PBKDF2 SHA-256, 310000 iterations, 32 bytes). Configure all three together.

Add Child preselects the clicked member in the mother field for recorded female members, otherwise the father field. The form makes this editable and leaves the other field blank. Linking a duplicate preserves existing parent links unless a replacement is selected. Parent corrections, including removing a parent, are available in Member Details.

The authenticated Family Tree and Members pages store people and parent/spouse links by member ID. Production uses the site-wide `@netlify/blobs` store. The owner and team accounts with the Admin role share access to the same family workspace. Netlify supplies the Blobs context to deployed Functions. On first authenticated access, the function seeds an empty store from the existing family data in `src/data.js`. No database migration is needed. Uploaded member photos and private details are available to authorized admins through the API.

The dashboard supports adding sons and daughters, adding a parent or spouse, linking existing parents and spouses, multiple spouse links, and deleting members. Deletion removes the member’s parent/spouse references from other records and clears its request history; children remain in the family with the deleted parent link unset. Newly created records include a server-generated creation date for dashboard summaries; imported legacy records keep their existing data and have no inferred creation date.

For local Vite development, family edits are persisted under `.netlify/` and are excluded from Git. To deploy, commit the Function changes and deploy the repository through Netlify with the included `netlify/functions` directory and installed `@netlify/blobs` dependency. Netlify provides the production Blobs context automatically; no local `.netlify/` directory or manual store initialization is needed. After deployment, sign in and verify the Family Dashboard and a family edit. The existing sign-in does not include password recovery, so no reset-password screen is provided.

## Team accounts and inquiries

Sign in as the owner and open **Team directory → Add member**. Add a **User** for access to their own sign-in page, or an **Admin** to manage the shared farm workspace and view inquiries. The owner can edit account roles and statuses, or set a new password. These changes expire the account's current sessions. Previous browser-local directory entries can still be viewed in Device Workspace and require a new hosted account to sign in.

The Home and Contact forms submit into **Inquiries**, where admins can view contact details, read the message, mark it read, and archive or reopen it. Deployed accounts and inquiries use the private `aishwary-workspace-v1` Netlify Blobs store. Local development uses `.netlify/family-workspace.json`.

For optional encrypted team directory sync, set these Functions variables and redeploy:

| Variable | Value |
| --- | --- |
| `TEAM_SYNC_REPOSITORY` | `owner/repository` for a separate private GitHub repository with an initialized default branch |
| `TEAM_SYNC_GITHUB_TOKEN` | Fine-grained token scoped to that repository with Contents read/write |
| `TEAM_SYNC_KEY` | Random 32-byte key encoded as 64 hex characters |

Generate the sync key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Store it as a secret. As the owner, use **Sync team to GitHub** to write `aishwary-team.encrypted.json`. This exports directory details with AES-256-GCM and excludes passwords, password hashes and inquiries. Public site publishing continues through the existing GitHub publishing editor.
