# Troubleshooting

First look at three things: is the server running, are all devices on the same network, and what does the **TVs** page say?

If the portal opens, the **Test** page checks the server and every connected TV for you.

## The portal does not open

| Cause | What to do |
|---|---|
| Wrong address | It starts with `http://`, not `https://`, has numbers, and ends with `:8090` |
| "Not allowed" | You typed a name such as `nas.local`. Use the numbers |
| Server not running | NAS: look at the app in TrueNAS. Windows: is the black window open? |
| Works on the server PC, not on a phone | Windows Firewall blocks it. Allow Ratovista or `node.exe` for private networks. The phone must use your Wi-Fi, not mobile data or a guest Wi-Fi |
| "Port 8090 is already used by another program" | Ratovista may already be running, or another program uses the port |

## Forgotten password

Nobody can read it, but you can remove it. Rates, designs and TVs stay.

- **Windows:** close the black window. Open the Ratovista folder, click into the address bar, type `cmd`, press Enter, then type `"Start Ratovista.cmd" --reset-login`. Start Ratovista again and use the new code.
- **Docker:** `docker compose -p ratovista -f install.yaml run --rm ratovista node server/index.js --reset-login`, then restart it. The new code is in the log.
- **TrueNAS:** under **Workloads** open the **Shell** of the app, type `node server/index.js --reset-login`, and restart the app. The new code is in the log.

## "Too many wrong tries"

Wait 5 minutes. A restart of the server also ends it.

## The Rates page shows other rates than the TV

Press **Take the rates from the TV** below **Publish rates**. It fills in what is on the TV now. Before version 0.7.0, press **Fill in** beside the newest entry under **Published before**.

"The rates or the app were changed since this page was opened": reload the page. Another page has newer rates, or the app was updated meanwhile.

## Rates cannot be published

- "Some rates need fixing": the marked fields are empty or not a number. Use a point, not a comma, and no spaces.
- Does your phone show only a comma? That comes from its region setting. Use a PC, or change the region.
- An empty field counts as a mistake as soon as its list has any rate. Look at both **Foreign currency** and **Remittance**. A list without any rate is fine, it is just not shown.
- "Shows only lists that have no rates": the design named in the message would leave the TV empty. To change from one list to the other: open **Design**, **Screens**, show both lists and publish the design, then publish the rates, then hide the list you no longer use.
- The same message when you bring back a backup: publish rates for both lists first, then try again.

## The TV shows old rates

1. Did you press **Publish rates**? Typing alone changes nothing on the TV.
2. Look at the **TVs** page. "Offline" means the TV does not reach the server, and it goes on showing the last rates it got.
3. Has the address of the server changed? Then disconnect on the TV with the Back button and add it again.
4. Restart the TV.

## The TV does not start with the rates after a power cut

Switch on **Display over other apps** for the app in the settings of the TV. See [Connect a TV](tv.md#3-let-it-come-back-by-itself).

## The wrong design is on the TV

The calendar decides. Open **Schedules** and look at today. Also check the time zone in **Settings** and the clock of the TV.

## Names are cut or letters are missing

Long names are cut at the end so that the table stays readable. Shorten them under **Names and headings**. If letters show as boxes, the TV has no font for that language.

## The TV refuses an update

The app on the TV comes from another server, or the server was set up new without a backup. Remove the app on the TV, install it from the **TVs** page and add the TV again.

## Start over

**Backup**, **Reset everything** brings back the original designs and lists. The audit log, TVs and password stay. For a completely empty portal, stop it and delete the contents of the data folder. That cannot be undone.

## Still stuck?

Open an [issue](../../../issues). It is public, so leave out passwords, backups, codes, company names and your real addresses. For a security problem follow [SECURITY.md](../SECURITY.md) instead.
