# Ratovista

Exchange rates from your PC to your TV, on your own server. Type the rates in the browser, look at the preview, press **Publish**, and the TV shows them.

- **Your own design:** colours, tables, posters, watermark, logo, day and night, special days in a calendar.
- **Your own TV app:** the portal puts your name and logo on it and updates it.
- **Keeps going:** if the server is off, the TV goes on showing the last rates.
- **On record:** an audit log keeps what was published and changed, by which login and when.
- **Private:** no cloud, no tracking, no account with us. Nothing is sent to the authors. See [PRIVACY.md](PRIVACY.md).

It needs a server that is always on, such as a NAS, and a TV or TV stick with Android 8 or later on the same network.

> **Only for a network of trusted devices.** The connection is not encrypted. Never open the port to the internet and never use it on a guest Wi-Fi. More in [SECURITY.md](SECURITY.md).

**What was tested:** automatic tests install each version with real Docker, restart it, delete it, install it again and restore a backup. The TV app ran on one Android 11 TV device. Installing on TrueNAS itself is not tested yet, and neither are other TVs.

## Install on TrueNAS

For TrueNAS 24.10 or newer.

1. Make a dataset for the data, for example `apps/ratovista`, and give the user `apps` (number 568) the right to change it.
2. Take `install.yaml` from the newest release. Change the one line marked **EDIT** to your folder.
3. Open **Apps**, **Discover Apps**, the three dots, **Install via YAML**. Type the name `ratovista` in small letters, paste the text and save.
4. Open **Workloads**, **View Logs** and read the first-start code.
5. Press **Open Ratovista**, type the code and choose a password.

Always use the address with numbers, for example `http://192.168.1.10:8090`. Names are refused on purpose, so that no website can pretend to be your portal.

If the log says "Cannot write to the data folder", the user `apps` does not have the right to change the folder from step 1.

## Add a TV

1. In Ratovista open **TVs**. It shows the address of the TV app and how to install it.
2. Open the app on the TV. It shows an address and a code. Type both on the **TVs** page.

What the TV app asks for, and why: the network, to get the rates and to see whether a VPN is in the way. Starting by itself and showing over other apps, to come back after a power failure. Installing apps, only to update itself, and only with the same signature. It has no access to camera, microphone, contacts, place or storage.

It is not in the Google Play store. Android may ask for permission to install it. Google is introducing new rules for apps from outside the store. If they reach TVs, installing or updating could need extra steps.

Use only names and logos you have the right to use.

## Update

1. Download a backup under **Backup**. Without one there is no way back to an older version.
2. In TrueNAS click the **name** of the app. Under **Application Info** open the three dots and choose **Update**. TrueNAS looks for new versions about once a day.
3. If the TV app has changed, the **TVs** page offers the update for each TV.

TrueNAS always shows version 1.0.0. The real one is under **Settings** in Ratovista.

## Backup

Everything is in the one data folder. Deleting the app does not delete it. Still, download a backup now and then and keep it on another device: it holds the key of your TV app, and without it the TVs refuse updates and the app has to be installed again.

## Run it on a PC

With [Node.js](https://nodejs.org) 22.13 or newer, and no other packages:

```
node server/index.js
```

Forgotten the password? `node server/index.js --reset-login` removes it and keeps everything else.

`npm test` runs all tests.

## Your responsibility

- Ratovista only shows what you type. It gets no rates from anywhere, makes no payments and gives no financial advice. **Check the rates on the screen yourself.**
- It comes without any warranty, as the [licence](LICENSE) says.
- Whoever runs it is responsible for the law that applies there, such as rules for showing prices, keeping records, advertising and informing staff about the audit log. Nobody has certified Ratovista for any of these.
- Ratovista is an independent project, not connected with or approved by GitHub, TrueNAS, Google, Android or Docker. The names belong to their owners.

## Rules and declarations

| | |
|---|---|
| [LICENSE](LICENSE) | What you may do, no warranty, no liability |
| [PRIVACY.md](PRIVACY.md) | What is stored, and what leaves your server |
| [SECURITY.md](SECURITY.md) | Known risks, and how to report a problem |
| [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) | Work of others and their licences |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Taking part |
| [RULES.md](RULES.md) | The rules we keep to when publishing |

## Licence

Free under the MIT licence, see [LICENSE](LICENSE). Work of others is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
