# Privacy

As of 2026-12-27, version 0.7.0. This describes what the program does. It is not legal advice.

**In short:** Ratovista runs on your own server. It has no account with us, no tracking, no advertising and no usage statistics. We, the authors, receive nothing from your installation and cannot see it.

## What is stored, and where

Everything is in the data folder on your server. On Windows that is `%LOCALAPPDATA%\Ratovista`.

| What | Why | How long |
|---|---|---|
| Rates, designs, pictures, company name, settings | To show them on the TV | Until you change or delete them. What was published stays on record, and an old logo stays in the data folder |
| The password, only as a scrypt hash | Login | Until you change or remove it |
| Logins | So you stay logged in | 7 days, or until you log out |
| TVs: name, room, location, app version, when last seen | To manage them | Until you remove the TV |
| Audit log: time, login name, network address of the device, what was done, names and places of TVs. Failed logins too | To show later who changed what | **Without limit.** The portal cannot delete entries, on purpose |
| The signing key of your TV app | So that only your portal can update it | As long as the data folder exists |

Before a restore, a reset or an undo, the server also saves one copy of its data as `before-change.backup` in the same folder, so that the step can be undone. It holds the same things as a backup, also what you deleted or changed since, and stays until the next such step replaces it. Delete the file on the server if you want it gone.

Before an update the server saves a backup as `before-update-OLD-to-NEW.backup` in the same folder. It keeps the last three. They too hold what you deleted since, and you can delete the files on the server.

The TV keeps a copy of the last screens, so that it can go on without the server. A browser in which you open **Open TV page** does the same, until you delete the website data of that browser.

## Cookies

One keeps you logged in, one tells the server which TV is asking. Both are needed for the program to work, and neither goes to anybody else. There is no cookie banner because nothing here is used for tracking.

## What leaves your server

- To your TVs: what they show, the TV app and its updates.
- To you: backups, reports and Excel files, only when you download them. **A backup is not encrypted** and holds the password hash and the signing key.
- To you: the report of the **Test** page, only when you save it. The app puts no rates, names, network addresses or passwords in it. Your comments are in it as you typed them. It does hold the versions of the app and the system, the kind of browser, the size of the window, and how many entries and TVs there are.
- To us: nothing.

The connection inside your network is not encrypted, see [SECURITY.md](SECURITY.md).

## What we do not control

- **GitHub**, when you visit the project page, download a release or fetch the image. Its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) applies. Whatever you write in an issue there is public.
- **Android, Windows, your browser and TrueNAS** have their own rules. The TV app shows its page with Android System WebView, a part of Android. It can send diagnostic data to Google if the user of the device agreed to that in Android.

## If you run Ratovista for a business

You decide what is stored and who has access. The audit log can hold personal data of your staff, such as a name and the address of a computer. Whether you must inform them, how long you may or must keep it, and who may ask for it depends on the law where you are. Please check that yourself.

To delete everything: remove the app, then the data folder, your backups and the app on each TV.
