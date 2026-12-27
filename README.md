# Ratovista

**A currency exchange rate board for your TV, on your own server.** Type the rates in a browser, look at the preview, press **Publish**, and the TV shows them. Free and open source, made for exchange houses, money changers and bureaux de change.

![The rate board on a TV, with flags, buy and sell rates in English and Arabic](docs/images/tv.png)

- **On any screen:** the portal works in the browser of a PC, a tablet or a phone on the same network.
- **Foreign currency and remittance:** two lists of rates, with flags, buy and sell, and a warning for unusual changes.
- **Your own design:** colours, tables, posters, watermark, logo, day and night, special days in a calendar.
- **Two languages at once**, left to right and right to left, such as English and Arabic.
- **Your own Android TV app:** the portal puts your name and logo on it and updates it.
- **Keeps going:** if the server is off, the TV goes on showing the last rates.
- **On record:** an audit log keeps what was published and changed, by which login and when.
- **Guides inside:** step by step with pictures, on the **Guide** page of the portal.
- **Checks itself:** the **Test** page looks at the server and every connected TV, and saves a report.
- **Private:** no cloud, no tracking, no subscription, no account with us. Nothing is sent to the authors. See [PRIVACY.md](PRIVACY.md).

> **Only for a network of trusted devices.** The connection is not encrypted. Never open the port to the internet and never use it on a guest Wi-Fi. More in [SECURITY.md](SECURITY.md).

## Start here

You need a computer that stays on as the server, and a TV or TV stick with Android 8 or later on the same network.

**1. Install the server.** Choose one:

| You have | Guide | Good to know |
|---|---|---|
| A TrueNAS NAS | [Install on TrueNAS](docs/install-truenas.md) | Best for a shop, it is always on |
| A Windows 10 or 11 PC | [Install on Windows](docs/install-windows.md) | Quickest to try. The PC has to stay on |
| Another Linux computer | [Install with Docker](docs/install-docker.md) | For people who know Docker |

**2. Set it up.** [First setup](docs/first-setup.md): password, company name, currencies, first rates, and a list to go through before the first real day.

**3. Connect the TV.** [Connect a TV](docs/tv.md): install the app from your own portal, type the code.

Then: [Everyday use](docs/daily-use.md) · [Troubleshooting](docs/troubleshooting.md) · [Technical description](docs/technical.md) · [What is new](CHANGELOG.md)

Downloads are on the page of the [newest release](../../releases/latest).

## What it looks like

| | |
|---|---|
| ![Typing rates with a live preview](docs/images/rates.png) Rates, with a live preview | ![Choosing colours and tables](docs/images/design.png) Your own design |
| ![A calendar with special days](docs/images/schedules.png) Special days in a calendar | ![List of what was published and when](docs/images/audit.png) Audit log |

<img src="docs/images/phone-rates.png" alt="Typing rates on a phone" width="240"> <img src="docs/images/phone-design.png" alt="Changing the design on a phone" width="240">

All names and rates in the pictures are made up.

## Questions

**Does it get the rates by itself?** No. It shows what you type, and only after you press Publish.

**Can I use several TVs?** You can add several, and they all show the same. It was tried with one.

**Which TVs work?** TVs, sticks and boxes with Android 8 or later, such as Android TV and Google TV. Not Samsung Tizen, LG webOS, Apple TV or Roku, unless you plug in an Android TV stick. Fire TV was not tried.

**Is it in the Google Play store?** No. The app comes from your own portal. Android may ask for permission to install it. Google is introducing new rules for apps from outside the store. If they reach TVs, installing or updating could need extra steps.

**Can it play videos?** Not yet. Pictures work.

**What does it cost?** Nothing. It is under the MIT licence.

**Can I move from Windows to a NAS?** Yes. Download a backup and choose **Restore a backup instead** on the new server. Use one server for your TVs, not both.

## Update and backup

Download a backup in Ratovista first. The server also saves one by itself before it updates, but on the same disk. Then follow the update part of the guide for [TrueNAS](docs/install-truenas.md#update), [Windows](docs/install-windows.md#update) or [Docker](docs/install-docker.md).

Keep a backup on another device. It holds the key of your TV app, and without it the TVs refuse updates and the app has to be installed again.

## What was tested

- Automatic tests install each version with real Docker, restart it, delete it, install it again and restore a backup. They also unpack, start and update the ZIP file on Windows Server 2025.
- Version 0.6.0 was tried on a TrueNAS NAS with one real TV and TV app 0.2.2, on 2026-12-27: updating, publishing, all screens, and switching the TV off and on.
- **Not tried yet:** this version on a real NAS, other TVs, real phones and tablets (the layout was checked in a browser at those sizes), and the first start on Windows with the warnings of a downloaded file.

How we decide that a version is ready is in [PUBLISHING.md](PUBLISHING.md).

## Your responsibility

- Ratovista only shows what you type. It gets no rates from anywhere, makes no payments and gives no financial advice. **Check the rates on the screen yourself.**
- It comes without any warranty, as the [licence](LICENSE) says.
- Whoever runs it is responsible for the law that applies there, such as rules for showing prices, keeping records, advertising and informing staff about the audit log. Nobody has certified Ratovista for any of these.
- Use only names, logos and pictures you have the right to use.
- Ratovista is an independent project, not connected with or approved by GitHub, TrueNAS, Google, Android, Microsoft or Docker. The names belong to their owners.

## Rules and declarations

| | |
|---|---|
| [LICENSE](LICENSE) | What you may do, no warranty, no liability |
| [PRIVACY.md](PRIVACY.md) | What is stored, and what leaves your server |
| [SECURITY.md](SECURITY.md) | Known risks, and how to report a problem |
| [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) | Work of others and their licences |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Taking part |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | How we treat each other |
| [SUPPORT.md](SUPPORT.md) | Where to get help |
| [RULES.md](RULES.md) | The rules we keep to when publishing |
| [PUBLISHING.md](PUBLISHING.md) | How a version gets out, and the bar it has to pass |

## Licence

Free under the MIT licence, see [LICENSE](LICENSE). Work of others is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
