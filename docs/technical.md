# Technical description

For people who want to know how it works, run it differently or change it.

## In short

- One Node.js program without any other package, about 3,500 lines with its pages, and no build step.
- One SQLite database file, through `node:sqlite`.
- Pages in plain HTML, CSS and JavaScript modules.
- A small Android TV app in Java around the system's web view.
- Browser and TV use the same code to draw a screen, so the preview matches.

![The portal publishes to the server, the server checks, saves and logs, then pushes to the TV page. The TV keeps copies for when the server is off](images/app.png)

The TV opens the live connection and holds it. Only for adding a TV does the server call the TV.

## Folders

| Folder | Contents |
|---|---|
| `server/` | The server. `index.js` answers requests, `db.js` is the only file that speaks SQL, `apk.js` brands and signs the TV app, `selftest.js` is behind the **Test** page |
| `shared/` | Used by server, portal and TV: drawing, checks, schedule, languages |
| `web/` | Pages of the portal and the TV, flags, and the unsigned TV app in `web/app` |
| `android/` | Source of the TV app and its build script |
| `deploy/` | Install text, Windows files, and the tests that really install both |
| `test/` | Tests with Node's own test runner |
| `brand/` | Name and logo |
| `docs/` | These guides, with the sources of their diagrams in `docs/diagrams`. The **Guide** page of the portal shows the same files |

## Settings of the server

Set as environment variables. The defaults are right for most people.

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `8090` | Port of the portal |
| `HOST` | `0.0.0.0` | `127.0.0.1` keeps it to this computer, no TV can connect then |
| `DATA_DIR` | `data` beside the program, `/data` in the image, `%LOCALAPPDATA%\Ratovista` on Windows | Where everything is stored |
| `TMPDIR` | chosen by the system, `/data` in the image | Room for making a backup |

`node server/index.js --reset-login` removes the password and ends.

## Network

| Port | From | To | For |
|---|---|---|---|
| 8090 TCP | Browsers and TVs | Server | Everything |
| 8099 TCP | Server | TV | Adding a TV. Open on the TV only while it shows a code |

The program itself makes no connection to the internet. There is no HTTPS. Requests are answered only for `localhost` or an address with numbers.

## Data

- `app.db` holds everything: rates, designs, pictures, log, password hash, signing key.
- The structure is brought up to date at the start. There is no way back, so the first start of another version first saves `before-update-OLD-to-NEW.backup` beside it. It is opened once to check it, and the last three are kept. If that fails, the start goes on, and the audit log and the **Test** page say so.
- Typed rates are accepted only from a page that knows the newest ones. Each answer carries a mark of the lists and typed rates, and the page sends it back with the next change.
- Publishing writes a full copy of what goes to the TV in one database step. Published copies and log entries cannot be changed: the database refuses it.
- Each log entry contains the SHA-256 of the one before. Somebody with access to the file could still rebuild the whole chain, so keep a report elsewhere.
- A backup is a complete, checked copy of the database.
- Limits: 50 designs, 100 pictures, 30 colour sets, and 1 GB for a backup that is restored.

## How a TV is added

![The TV shows a code, the server sends code and key to the TV once, then the TV connects to the server and gets the rates](images/add-a-tv.png)

1. The app shows its address and a random code of six digits, and waits on port 8099.
2. The portal sends code, a random key and its own port to `POST /pair` on the TV. Five wrong codes make a new one, and each costs a second.
3. The TV keeps the key and connects to the address the call came from. The server stores only the SHA-256 of the key.
4. The TV holds `GET /api/live` open (server-sent events). Each publication arrives there, and the TV reports what it shows.
5. The TV keeps the last pages, flags and rates, and goes on without the server.

## When the server is away

![The TV app waits to be added, is connected, or goes on alone with its last copies until the server answers](images/tv-states.png)

The server sends a sign of life every 15 seconds. After 40 seconds without one, the TV looks for the server again. A TV that was removed goes back to showing a code as soon as it reaches the server.

## Security

- Password: scrypt with a random salt. Five wrong tries lock an address for 5 minutes.
- Login: a random token in a cookie (`HttpOnly`, `SameSite=Strict`, 7 days), stored only as SHA-256.
- Changes are accepted only as JSON, and a backup only as a file with its own content type. Other websites can send neither without permission.
- A content security policy allows scripts from the server only.
- In the container: user 568, no capabilities, read-only except for the data folder.
- Known limits are in [SECURITY.md](../SECURITY.md).

## The TV app

Each portal makes its own copy: it writes name, logo and its own inner name into the app and signs it with a key made at the first start. That is why one portal cannot update the app of another, and why the backup matters.

Build it with the Android SDK: `node android/build.mjs`. The result is `web/app/tv.apk`, unsigned.

What it may do, and why:

| Permission | Reason |
|---|---|
| Internet, network state | Get the rates, and notice a VPN in the way |
| Start after boot, display over other apps | Come back after a power cut |
| Install packages, update without asking | Update itself, only with the same signature |

It has no access to camera, microphone, contacts, place or storage.

## Test

```
npm test
```

The **Test** page checks a running installation. It asks each connected TV what is on its screen, and waits up to 10 seconds for the answer. A backup over 1 GB counts as a problem, because it could not be restored.

GitHub runs the same tests for every change, inside the image and on Windows. It also installs, restarts, deletes, reinstalls and restores with real Docker, and unpacks, starts and updates the Windows ZIP file. How a version gets out is in [PUBLISHING.md](../PUBLISHING.md).

## Addresses for monitoring

`GET /healthz` answers `{"ok":true}` without a login. The rest of the interface serves the portal's own pages and can change with any version.
