# Install on Windows

For Windows 10 or 11, 64 bit. Nothing else has to be installed.

**Is a PC right for you?** TVs go on showing the last rates while the PC is off or asleep, but you cannot publish. For a shop, take a PC that is always on, or a [NAS](install-truenas.md).

## 1. Download and unpack

1. Open the [newest release](../../../releases/latest) and download `ratovista-windows.zip`.
2. Right-click the file and choose **Extract All**. Pick a place where it can stay, for example Documents. Do not start it from inside the ZIP file.

## 2. Start

1. Open the folder and double-click **Start Ratovista**.
2. The file is not signed, so Windows may warn you. Go on only if you downloaded it from this project page. The way on is usually behind **More info**, then **Run anyway**.
3. If Windows Firewall asks, allow **private networks** only. Without it, no TV and no phone can connect.
4. A black window opens. **This window is Ratovista.** Keep it open, close it to stop.
5. The browser opens. If not, type `http://localhost:8090`.
6. The black window shows a line `First start. Your code: ....-....`. You need this code now.

Go on with the [first setup](first-setup.md).

## 3. Start by itself

Double-click **Start with Windows**. From then on Ratovista starts when you log in to Windows. Do it again to switch it off.

Also check these settings of Windows:

- The PC must not go to sleep. Look under Settings, System, Power.
- The network must be set to **Private**. Look under Settings, Network and internet.
- Give the PC a fixed address in your router. If it changes, the TVs no longer find it.

## The address for TVs and phones

`localhost` works on this PC only. Other devices need the PC's address in the network. The **TVs** page shows it, for example `http://192.168.1.10:8090`.

If the page shows more than one address, take the one that starts like the address of your TV.

## Update

1. In Ratovista open **Backup** and press **Download backup**, and keep the file on another device. Ratovista also saves a copy by itself before it updates, but on the same disk.
2. Close the black window.
3. Unpack the new ZIP file to the same place and let it replace the files.
4. Double-click **Start Ratovista**.
5. Reload every portal page that was open during the update, also on other devices.

Your data is not touched. It is in a folder of its own. To open it, press Windows+R and type `%LOCALAPPDATA%\Ratovista`.

## Remove

1. If you use **Start with Windows**, double-click it once to switch it off.
2. Close the black window and delete the Ratovista folder.
3. To delete your rates and settings too, delete `%LOCALAPPDATA%\Ratovista`. That cannot be undone.
