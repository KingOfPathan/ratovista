# Security

## Reporting a problem

Please do not open a public issue. Use **Security**, **Report a vulnerability** on the project page on GitHub. Leave out passwords, backups, real names and addresses.

Only the newest version gets fixes. This is a spare-time project, so there is no promised time for an answer.

## What Ratovista is made for

- A local network of trusted devices. The connection is plain HTTP, so somebody on the same network with the right tools could read the password.
- **Never open the port to the internet, and do not use it on a guest Wi-Fi.**
- The Windows files are not signed. Take them only from the project page on GitHub.
- There is one login. Whoever has the password can change everything.
- A backup holds the password as a hash and the signing key of your TV app, and is not encrypted. Keep it private, and restore only backups you made yourself.
- The audit log shows changes made through the app. Somebody with access to the files on the server could rebuild the whole log. Only a report kept somewhere else shows that.
