# Install with Docker

For any 64-bit Intel or AMD Linux computer with Docker and Docker Compose. The automatic tests install this way before every release. There is no image for ARM, such as a Raspberry Pi.

1. Make a folder for the data and give it to the user 568, which the program runs as:

```
sudo mkdir -p /srv/ratovista
sudo chown 568:568 /srv/ratovista
```

2. Download `install.yaml` from the [newest release](../../../releases/latest). Put your folder into the line marked **EDIT**, here `/srv/ratovista`.

3. Start it and read the first-start code:

```
docker compose -p ratovista -f install.yaml up -d
docker compose -p ratovista -f install.yaml logs
```

4. Open `http://` and the address of the computer with `:8090`, for example `http://192.168.1.10:8090`. Go on with the [first setup](first-setup.md).

**Update:** download a backup in Ratovista first, and reload every open portal page afterwards. Ratovista also saves a copy by itself before it updates, but on the same disk.

```
docker compose -p ratovista -f install.yaml pull
docker compose -p ratovista -f install.yaml up -d
```

**Stop and remove:** `docker compose -p ratovista -f install.yaml down`. The data folder stays.

## Without Docker

With [Node.js](https://nodejs.org) 22.13 or newer and no other packages:

```
node server/index.js
```

The settings it understands are in the [technical description](technical.md#settings-of-the-server).
