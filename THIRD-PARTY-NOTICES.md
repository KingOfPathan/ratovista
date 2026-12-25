# Work of others in Ratovista

Ratovista's own code, icons, letters and logo are under the MIT licence, see `LICENSE`.

## In the source code and in the image

- **Flags** in `web/flags`: from [flag-icons](https://github.com/lipis/flag-icons), MIT licence, Copyright (c) 2013 Panayiotis Lipiridis. The full text is in `web/flags/LICENSE`.

## Only in the ZIP file for Windows

- **Node.js** as `node.exe`, unchanged from <https://nodejs.org>. Its licence and those of the parts inside it are in `app/licenses/node.txt`. Source: <https://github.com/nodejs/node>

## Only in the image for the NAS

- **Node.js** runs the program. Its licence and those of the parts inside it are in the image at `/app/licenses/node.txt`. Source: <https://github.com/nodejs/node>
- **Debian** programs and libraries form the small system around it. Each has its own licence, some of them the GPL or LGPL. The texts are in the image under `/usr/share/doc/*/copyright` and `/usr/share/common-licenses`.
  All names and versions are in `/app/licenses/debian-packages.txt`, and beside each release as `debian-packages.txt`. The source of each version is at <https://snapshot.debian.org>.

To read them: `docker run --rm IMAGE cat /app/licenses/node.txt`

## The TV app

It holds only Ratovista's own code and pictures and uses what Android brings along.

## Names

Ratovista is an independent project. It is not connected with or approved by GitHub, TrueNAS, Google, Android, Microsoft, Windows, Node.js, Docker or Debian. These names belong to their owners and are used only to say what Ratovista works with.
