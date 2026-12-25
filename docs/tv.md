# Connect a TV

You need a TV, TV stick or TV box with **Android 8 or later**, for example Android TV or Google TV, on the same network as the server. Samsung (Tizen), LG (webOS), Apple TV and Roku do not run the app. A stick with Android TV in the HDMI socket makes them work. Fire TV was not tried.

![The TVs page](images/tvs.png)

## 1. Install the app on the TV

The app comes from your own portal, not from a store.

1. In the portal open **TVs**. Under **On a new TV** is an address such as `http://192.168.1.10:8090/app.apk`.
2. On the TV open a web browser or a downloader app and type that address. If the TV has neither, install one from its app store first.
3. Open the downloaded file. Android asks once whether that browser or downloader may install apps. Allow it, then open the file again.
4. Choose **Install**, then **Open**.

Google Play Protect may warn you because it does not know the app. Go on only if the address was that of your own server.

## 2. Add it in the portal

The TV shows an **address** and a **code** of six digits.

1. In the portal, on the **TVs** page, type both under **Add a TV**, and give the TV a name, for example Front counter.
2. Press **Add TV**. The rates appear on the TV.

The TV shows only rates that were published. Nothing there yet? Fill in both lists under **Rates** and press **Publish rates**.

## 3. Let it come back by itself

From Android 10 on, the app asks for the setting **Display over other apps**. Android needs it so that the app can open by itself after a power cut. Choose **Open the setting**, switch it on for this app and press Back. If you gave the app your own name, look for that name.

Then test it: pull the plug, put it back and wait a minute or two.

Also look into the settings of the TV:

- Switch off the screen saver and the sleep timer.
- Switch off the energy setting that turns the TV off after some hours without the remote.
- If you use a stick, let the TV start with that HDMI input.

## 4. Check it

- The **TVs** page says **Showing the latest**.
- **Identify** shows the name of the TV on its screen. Useful with several TVs.

## The Back button on the remote

It opens a small menu: **Keep showing**, **Close the app** or **Disconnect from the server**. After disconnecting, the TV shows a code again.

## Update the TV app

If there is a new app, the **TVs** page shows **Update** beside the TV. The app must be open on the TV.

- The first time, Android asks whether Ratovista may install updates. Allow it on the TV.
- On Android 11 and older, somebody has to press **Install** on the TV with the remote. From Android 12 on it can work without that.

## Your own name and logo on the app

On the **Brand** page type a name, choose a colour, logo and icon, and press **Apply brand**. Then press **Update** beside each TV.

## If it does not work

| What you see | What to do |
|---|---|
| "No answer from that address" | Is the app open and showing its code? Are TV and server on the same network, not on a guest Wi-Fi? Some routers keep Wi-Fi devices apart ("AP isolation"), switch that off |
| "The TV did not accept that code" | After several wrong tries the TV shows a new code. Type the one it shows now |
| The TV mentions a VPN | In the VPN app allow the local network, or leave Ratovista out of the VPN |
| The download does not start | Type `http://` and not `https://`, and do not forget `:8090` |
| "App not installed" | Another Ratovista from a different server may be there. Remove it first |
| "Offline since ..." on the TVs page | Is the TV on and the app open? Did the address of the server change? Then disconnect on the TV and add it again |

More: [Troubleshooting](troubleshooting.md).
