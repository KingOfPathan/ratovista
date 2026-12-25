// Puts a brand into the TV app and signs it, so a portal can make its own app without Google's tools (D-053).
// Formats: ZIP, Android binary XML, and APK Signature Scheme v2, https://source.android.com/docs/security/features/apksigning/v2
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const u64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const sha = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest(); };

// --- The key of this portal. Android takes an update only with the key of the installed app.
const der = (tag, ...parts) => {
  const body = Buffer.concat(parts), n = body.length;
  return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), body]);
};
export function makeKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const algorithm = der(0x30, Buffer.from('06082a8648ce3d040302', 'hex')); // ecdsa-with-SHA256
  const name = der(0x30, der(0x31, der(0x30, Buffer.from('0603550403', 'hex'), der(0x0c, Buffer.from('TV app')))));
  const serial = randomBytes(8); serial[0] = serial[0] & 0x7f | 0x40; // positive, without a leading zero
  const valid = der(0x30, der(0x17, Buffer.from('250101000000Z')), der(0x18, Buffer.from('21250101000000Z')));
  const body = der(0x30, der(0xa0, der(0x02, Buffer.from([2]))), der(0x02, serial), algorithm, name, valid, name, publicKey.export({ type: 'spki', format: 'der' }));
  const cert = der(0x30, body, algorithm, der(0x03, Buffer.from([0]), sign('sha256', body, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: cert.toString('base64') };
}

// --- ZIP
function readZip(zip) {
  const end = zip.lastIndexOf(Buffer.from('504b0506', 'hex')), files = [];
  for (let n = zip.readUInt16LE(end + 10), at = zip.readUInt32LE(end + 16); n--;) {
    const size = zip.readUInt32LE(at + 20), nameLength = zip.readUInt16LE(at + 28), local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    files.push({ name: zip.toString('utf8', at + 46, at + 46 + nameLength), method: zip.readUInt16LE(at + 10), crc: zip.readUInt32LE(at + 16),
      size: zip.readUInt32LE(at + 24), packed: zip.subarray(start, start + size) });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}
const pack = (name, data, method = 8) => ({ name, method, crc: crc32(data), size: data.length, packed: method ? deflateRawSync(data) : data });
const unpack = f => f.method ? inflateRawSync(f.packed) : f.packed;
function writeZip(files) {
  const entries = [], list = [];
  let at = 0;
  for (const f of files) {
    const name = Buffer.from(f.name), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(f.method, 4); head.writeUInt16LE(0x21, 8); // the first day a ZIP can hold
    head.writeUInt32LE(f.crc, 10); head.writeUInt32LE(f.packed.length, 14); head.writeUInt32LE(f.size, 18); head.writeUInt16LE(name.length, 22);
    // Android reads unpacked files in place and wants them to start at a multiple of 4.
    const gap = f.method ? 0 : (4 - (at + 30 + name.length) % 4) % 4, local = Buffer.from(head);
    local.writeUInt16LE(gap, 24);
    entries.push(Buffer.from('504b0304', 'hex'), local, name, Buffer.alloc(gap), f.packed);
    list.push(Buffer.from('504b01021400', 'hex'), head, Buffer.alloc(10), u32(at), name);
    at += 30 + name.length + gap + f.packed.length;
  }
  const count = Buffer.alloc(4); count.writeUInt16LE(files.length, 0); count.writeUInt16LE(files.length, 2);
  const directory = Buffer.concat(list);
  return { entries: Buffer.concat(entries), directory, end: Buffer.concat([Buffer.from('504b050600000000', 'hex'), count, u32(directory.length), u32(at), Buffer.alloc(2)]) };
}

// --- The manifest. Texts stand once in a list at its start, everything else points there.
function editManifest(xml, texts, versionCode) {
  if (xml.readUInt16LE(0) !== 3 || xml.readUInt16LE(8) !== 1 || xml.readUInt32LE(24) & 0x100) throw new Error('Unknown manifest format');
  const poolSize = xml.readUInt32LE(12), count = xml.readUInt32LE(16), start = 8 + xml.readUInt32LE(28), offsets = [], strings = [], left = new Set(Object.keys(texts));
  let at = 0;
  for (let i = 0; i < count; i++) {
    const p = start + xml.readUInt32LE(36 + i * 4), old = xml.toString('utf16le', p + 2, p + 2 + xml.readUInt16LE(p) * 2);
    left.delete(old);
    const text = Buffer.from(Object.hasOwn(texts, old) ? texts[old] : old, 'utf16le'), length = Buffer.alloc(2);
    length.writeUInt16LE(text.length / 2);
    offsets.push(u32(at)); strings.push(length, text, Buffer.alloc(2)); at += text.length + 4;
  }
  if (left.size) throw new Error(`Not in the manifest: ${[...left]}`);
  const list = Buffer.concat([...offsets, ...strings, Buffer.alloc((4 - at % 4) % 4)]), pool = Buffer.from(xml.subarray(8, 36)), rest = Buffer.from(xml.subarray(8 + poolSize));
  pool.writeUInt32LE(28 + list.length, 4);
  // The numbers of the attribute names come next, then the elements. The first one is <manifest>.
  let code = -1, done = false;
  for (let p = 0; p < rest.length && !done; p += rest.readUInt32LE(p + 4)) {
    const type = rest.readUInt16LE(p);
    if (type === 0x180) for (let i = 0; i < (rest.readUInt32LE(p + 4) - 8) / 4; i++) if (rest.readUInt32LE(p + 8 + i * 4) === 0x0101021b) code = i;
    if (type !== 0x102) continue;
    const first = p + 16 + rest.readUInt16LE(p + 24), size = rest.readUInt16LE(p + 26);
    for (let i = 0; i < rest.readUInt16LE(p + 28); i++) if (rest.readInt32LE(first + i * size + 4) === code) { rest.writeUInt32LE(versionCode, first + i * size + 16); done = true; }
    break;
  }
  if (!done) throw new Error('No version in the manifest');
  const out = Buffer.concat([xml.subarray(0, 8), pool, list, rest]);
  out.writeUInt32LE(out.length, 4);
  return out;
}

// --- Signature
const sized = (...parts) => { const b = Buffer.concat(parts); return Buffer.concat([u32(b.length), b]); };
const ECDSA_SHA256 = u32(0x0201);
export function digestOf(parts) {
  const all = [];
  for (const part of parts) for (let i = 0; i < part.length; i += 1 << 20) { const c = part.subarray(i, i + (1 << 20)); all.push(sha(Buffer.from([0xa5]), u32(c.length), c)); }
  return sha(Buffer.from([0x5a]), u32(all.length), ...all);
}
function signApk({ entries, directory, end }, { key, cert }) {
  const secret = createPrivateKey(key), open = createPublicKey(secret).export({ type: 'spki', format: 'der' });
  const signed = Buffer.concat([sized(sized(ECDSA_SHA256, sized(digestOf([entries, directory, end])))), sized(sized(Buffer.from(cert, 'base64'))), sized()]);
  const value = sized(sized(sized(signed), sized(sized(ECDSA_SHA256, sized(sign('sha256', signed, secret)))), sized(open)));
  const pair = Buffer.concat([u64(value.length + 4), u32(0x7109871a), value]), size = u64(pair.length + 24);
  const block = Buffer.concat([size, pair, size, Buffer.from('APK Sig Block 42')]), last = Buffer.from(end);
  last.writeUInt32LE(entries.length + block.length, 16);
  return Buffer.concat([entries, block, directory, last]);
}

export const BASE_NAME = 'Ratovista';
const BASE_ID = 'app.ratovista.tv';
// The inner name by which Android knows the app. Each portal has its own, made from its key, so that its owner can register it with Google (D-055).
// Never change how it is made: Android would see another app, and every TV would need a new installation.
export const appId = ({ cert }) => `${BASE_ID}.p${sha(Buffer.from(cert, 'base64')).toString('hex').slice(0, 15)}`;
// base is the unsigned app from android/build.mjs. Pictures are PNG, or nothing to keep the ones in it.
export function brandApk(base, { baseVersion, version, versionCode, name, icon, banner, signing }) {
  const files = readZip(base).map(f => {
    if (f.name === 'AndroidManifest.xml') return pack(f.name, editManifest(unpack(f), { [baseVersion]: version, [BASE_NAME]: name, [BASE_ID]: appId(signing) }, versionCode));
    const picture = f.name.endsWith('/icon.png') ? icon : f.name.endsWith('/banner.png') ? banner : null;
    return picture ? pack(f.name, picture, 0) : f;
  });
  return signApk(writeZip(files), signing);
}
