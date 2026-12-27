# Install on TrueNAS

For TrueNAS 24.10 or newer. You need about 15 minutes, and no knowledge of Docker. Menu names are from TrueNAS 25.10, in other versions a button may sit elsewhere.

**Before you start:** the NAS has a storage pool, and you know its address, for example `192.168.1.10`. Give the NAS a fixed address in your router. If the address changes later, the TVs no longer find it.

## 1. Choose the pool for apps (only once per NAS)

Click **Apps**. If TrueNAS asks for a pool, select one and click **Save**. If you have used apps before, skip this step.

## 2. Make a folder for the data

1. Click **Datasets** and select your pool or the dataset you keep app data in.
2. Click **Add Dataset**. As **Name** type `ratovista`.
3. As **Dataset Preset** choose **Apps**. This gives apps (number 568) the right to change the folder.
4. Click **Save**.

Write down the path. TrueNAS shows it as **Path** under **Details** when the dataset is selected. It starts with `/mnt/`, then come the pool and the datasets. A dataset `ratovista` inside `apps` on the pool `tank` is:

```
/mnt/tank/apps/ratovista
```

Capital letters matter.

## 3. Get the install text

1. Open the [newest release](../../../releases/latest) and download `install.yaml`.
2. Open it with a text editor such as Notepad.
3. Find the one line marked **EDIT** and put your path from step 2 there. Change nothing else, not even the spaces at the start of the line:

```
        source: /mnt/tank/apps/ratovista    # EDIT: your folder for the data
```

## 4. Install

1. In TrueNAS open **Apps**, then **Discover Apps**.
2. Click the three dots at the top right, then **Install via YAML**.
3. As **Name** type `ratovista`, in small letters.
4. Delete whatever is in **Custom Config** and paste the whole text there.
5. Click **Save**. The first time takes a few minutes, because the NAS downloads the program.

It worked when the app says **Running**.

## 5. Get the first-start code

1. Click the app `ratovista` in the list of installed apps.
2. Under **Workloads** click the **View Logs** icon.
3. Look for the line `First start. Your code: ....-....` and write the code down.

The code proves that you own the server. It changes at every start until a password is set.

## 6. Open the portal

Press **Open Ratovista**, or type the address of your NAS with `:8090` in a browser:

```
http://192.168.1.10:8090
```

Use the address with numbers. Names such as `nas.local` are refused on purpose, so that no website can pretend to be your portal.

Go on with the [first setup](first-setup.md).

## If something goes wrong

| What you see | What to do |
|---|---|
| "bind source path does not exist" or similar | The path in the EDIT line is not right. Compare every letter with step 2 |
| The log says "Cannot write to the data folder" | The folder does not allow number 568. Edit the permissions of the dataset, give the user or group `apps` **Modify**, and start the app again |
| "port is already allocated" or similar | Another app uses 8090. In the install text change the first `8090` under `ports`, and the one under `x-portals`, for example to `8091`. Then use that number in the address |
| TrueNAS refuses the name | Small letters and digits only, starting with a letter |
| The page does not open | Is the app **Running**? Are PC and NAS on the same network? Did you type `http://` and not `https://`? |

More: [Troubleshooting](troubleshooting.md).

## Update

1. In Ratovista open **Backup** and press **Download backup**, and keep the file on another device. Ratovista also saves a copy by itself before it updates, but on the same disk.
2. In TrueNAS click the **name** of the app. Under **Application Info** open the three dots and choose **Update**.
3. If the TV app has changed, the **TVs** page in Ratovista shows an **Update** button beside each TV.
4. Open **Test** in Ratovista and press **Run the test**. It should say that no problem was found.
5. Reload every portal page that was open during the update, also on other devices.

TrueNAS looks for new versions about once a day. It always shows version 1.0.0 for apps installed this way. The real version is at the bottom of **Settings** in Ratovista.

**To stay on one version**, replace `stable` in the install text with the number, for example `0.7.0`.

## Remove

Delete the app in TrueNAS. Your data stays in the dataset. To delete the data too, delete the dataset. That cannot be undone.
