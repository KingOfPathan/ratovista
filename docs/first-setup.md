# First setup

From an empty portal to rates on the TV, in about half an hour. Do the steps in this order.

![Steps 1 to 5 are done in the portal, step 6 at the TV and in the portal, and the backup of step 7 is kept on another device](images/first-setup-steps.png)

## 1. Set the password

![The first page with code and password](images/first-start.png)

1. Type the **first-start code**. On a NAS it is in the log of the app, on Windows in the black window.
2. Choose a password of at least 10 characters, type it twice, and press **Set password**.

There is one password for everybody who works with the portal. Keep it in a safe place.

Moving from another computer? Choose **Restore a backup instead**. Everything comes back, also the rates of that day, and TVs show them as soon as they connect. So check the rates first, then go on with step 6.

## 2. Company name and languages

![The Settings page](images/settings.png)

Open **Settings**.

1. Choose the two **languages**, one for the left and one for the right side of the TV.
2. Type your **company name**, the **line below the name** and the **notice at the bottom**, in both languages.
3. Add your **logo** if you have one. A PNG with a see-through background looks best.
4. Check the **time zone**. Day and night designs and the calendar follow it.
5. Press **Publish settings**.

The preview on the right shows what the TV will show.

## 3. Your list of currencies

![The Rates page](images/rates.png)

Open **Rates**. There are two lists: **Foreign currency** and **Remittance**.

- **Add currency** adds a row. Type a code such as `USD`, the rest fills in if it is known.
- **Edit** changes the name, flag or place of a row, or removes it.
- **Names and headings** changes all names and column headings in both languages.

Check the names in the other language. For most currencies only the English name fills in by itself.

## 4. Type the rates and publish

1. Type the rates. A new installation has none. They are saved as a draft while you type. **The TV does not change yet.**
2. A coloured field differs from what is on the TV.
3. Press **Publish rates**.
4. If something looks unusual, for example a change of more than 10 percent (the limit is in **Settings**) or a sell rate below the buy rate, the portal asks first. Look at the number again before you confirm.

![A missing or invalid rate must be corrected, an unusual one must be confirmed, then the TV shows the new rates](images/publish-rates.png)

**Not using remittance?** Leave that list completely empty. It is then not shown on the TV, and nothing else is needed. The same works for the other list.

Once a list has one rate, every row in it needs one. Remove the rows you do not use.

## 5. Choose a look

![The Design page](images/design.png)

Open **Design**. Choose ready-made colours or your own, how many rows are on a screen, and how long each screen stays. Then press **Publish this design**.

You can leave this for later. The first design works as it is.

## 6. Connect the TV

Follow [Connect a TV](tv.md).

## 7. Save a backup

Open **Backup**, press **Download backup**, and keep the file on another device. It holds the key of your TV app. Without it the TV app has to be installed again if the server is lost.

## Before the first real day

Go through this list once, standing in front of the TV:

- [ ] Every rate on the TV is right. Compare them one by one with your source.
- [ ] Names, logo and texts are right in both languages. Somebody who reads the second language has checked it.
- [ ] The top of the portal says that the TV is showing the latest.
- [ ] Publish a small change. It arrives within a few seconds.
- [ ] Pull the plug of the TV and put it back. The rates come back by themselves.
- [ ] Restart the server. The TV goes on showing the rates and connects again.
- [ ] A backup is on another device.
- [ ] A second person knows the password and how to publish.
- [ ] The server and the TV have fixed addresses, and port 8090 is not open to the internet.
- [ ] You know the rules that apply to you, for example for showing prices and informing staff about the audit log. See [Your responsibility](../README.md#your-responsibility).

Next: [Everyday use](daily-use.md).
