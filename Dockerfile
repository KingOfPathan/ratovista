# Ratovista for the NAS. Only the Node program itself is taken from Node's image, so npm and yarn are not in ours.
# Both images are fixed by checksum. Renew the checksums at each release.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS node

FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
# upgrade: the fixed image is older than some security fixes
RUN apt-get update \
 && apt-get upgrade -y \
 && apt-get install -y --no-install-recommends libstdc++6 libatomic1 \
 && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/LICENSE /app/licenses/node.txt

WORKDIR /app
COPY LICENSE THIRD-PARTY-NOTICES.md package.json ./
COPY server ./server
COPY shared ./shared
COPY web ./web
COPY docs ./docs
RUN dpkg-query -W -f '${Package} ${Version} source: ${source:Package} ${source:Version}\n' > licenses/debian-packages.txt

ENV NODE_ENV=production DATA_DIR=/data TMPDIR=/data
USER 568:568
# The build stops here if the database or the TV app is missing, so an incomplete image is never published
RUN node -e "import('/app/server/db.js').then(d => { d.openStore(':memory:').close(); require('fs').accessSync('/app/web/app/tv.apk'); require('fs').accessSync('/app/web/flags/LICENSE'); require('fs').accessSync('/app/docs/daily-use.md'); })"

EXPOSE 8090
CMD ["node", "server/index.js"]
