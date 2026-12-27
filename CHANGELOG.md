# Changes

## 0.7.0 (2026-12-27)

- Repaired: a portal page that was left open, for example during an update, could put its old rates back into the Rates page. The TV was not affected. Such a page is now refused and asks to be loaded again. It can no longer publish old rates either.
- A Rates page that is open while the rates change elsewhere shows the new ones by itself, unless something is being typed.
- New button **Take the rates from the TV**. It fills in what is on the TV now, so nothing has to be typed again.
- The server saves a backup by itself before each update, starting with the update to this version, and keeps the last three. They are on the **Backup** page.
- The **Test** page has room for a comment under each question and for an overall review. Both are in the report.
- The TV app is the same as before, so TVs need no update.

## 0.6.0 (2026-12-26)

- New **Test** page in the portal. The server checks its database, log, published rates, a backup, and the free space, and asks each connected TV what it shows. Rates, designs and settings stay as they are, and nothing changes on the screen of the TV.
- It then asks what only a person can see, and saves everything as a text file. The file holds no rates, names, network addresses or passwords, and is sent nowhere by itself.
- The audit log keeps the version number at each start of the app.
- The TV app is the same as before, so TVs need no update.

## 0.5.0 (2026-12-26)

- New **Guide** page in the portal with all guides and their pictures: everyday use, first setup, connecting a TV, troubleshooting, installing and updating, and the technical description. It works without internet and always fits the installed version.
- New diagrams in the first setup and in the technical description.
- The menu scrolls in a very low window, so **Log out** stays in reach.
- The TV app is the same as before, so TVs need no update.

## 0.4.1 (2026-12-25)

- A list without any rate no longer stops publishing. It is left off the TV, so a shop without remittance has nothing to fill in there. A list with only some rates is still refused.
- Emptying a list that is on the TV must be confirmed.
- A design, schedule or backup that would leave the TV without any list is refused, with the name of the design.
- **Fill in** under **Published before** also empties a list that was empty at that time.
- The last typing is kept when publishing is refused or you go back at the question.
- A rate typed in the moment after pressing **Publish rates** does not go out with it, and a pasted value that is too long is refused instead of cut.
- A refused restore no longer replaces the copy for **Undo**.

## 0.4.0 (2026-12-25)

- The portal works on phones and tablets: pages behind a menu button on a phone, the Publish button always in reach, the preview stays in view while you design, and buttons are large enough for a finger.
- On a narrower window the arrows in the rates list are gone. The place in the list is under **Edit**.
- A new installation starts with empty rates. Before, it had made-up ones that could be published by mistake.
- Typed rates are no longer lost when another page is published right afterwards, and logging out no longer brings back older rates.
- The Rates page also says so when only a name, flag, heading or the order differs from the TV, or a row was removed.
- If the server gives no answer, the page no longer claims that nothing was published.
- The code for the first start cannot replace existing data after a password reset.
- In the calendar, changing the year also changes the chosen day.
- Looking back in the audit log uses the time zone that was set at that time.
- New guides with pictures for beginners: installing on TrueNAS, on Windows and with Docker, first setup, connecting a TV, everyday use and troubleshooting. Also a technical description.
- How a version gets published, and the bar it has to pass, is written down.
- The TV app is the same as before, so TVs need no update.

## 0.3.0 (2026-12-25)

- New: Ratovista for Windows 10 and 11 as a ZIP file, `ratovista-windows.zip`. Unpack it and double-click, nothing else to install. A backup from Windows can be restored on a NAS, and the other way round.
- If the port is already in use, the program says so in plain words.

## 0.2.1 (2026-12-25)

- New documents: privacy, taking part, and the rules we keep to when publishing. The README says what was tested and what the user is responsible for.
- Safer releases: the published image itself is installed and tested first, and a failed step can no longer go unnoticed.
- The program itself is unchanged.

## 0.2.0 (2026-12-25)

The first version for a NAS.

- Rates in several tables, with a warning for unusual changes, and earlier versions to go back to.
- Own designs with a live preview, posters, watermark, colour sets, day and night, and a calendar for special days.
- An Android TV app that comes with the portal, carries your own name and logo, and is updated from the portal.
- Two languages on the screen, left to right and right to left.
- Audit log with Excel file and report, backup and restore.
- Install text for TrueNAS. The app runs without administrator rights and can change only its data folder.
