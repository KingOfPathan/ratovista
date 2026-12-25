// Ready-made looks for the UAE's occasions: colours, greeting and artwork.
// The artwork is drawn by us and takes the design's colours. No flag, state emblem or famous building in it: their use in advertising is restricted (D-042).
// Kept to older browser features, because the TV draws this too.
const look = (name, when, colours, spark, en, ar) => ({ name, when, spark, greeting: { en, ar },
  theme: { background: colours[0], text: colours[1], accent: colours[2], onAccent: colours[3], band: colours[4] } });
export const OCCASIONS = {
  ramadan: look('Ramadan', 'The whole month, by moon sighting', ['#06282b', '#f6f3e6', '#e8c36a', '#06282b', '#0d3a3c'], ['#ffe2a0', '#e58b4a', '#7fc4b8'], 'Ramadan Kareem', 'رمضان كريم'),
  fitr: look('Eid Al Fitr', '1 Shawwal, by moon sighting', ['#1d1430', '#fbf1e6', '#f6ab6c', '#1d1430', '#2b2045'], ['#ffd9a8', '#e8707a', '#fff3df'], 'Eid Mubarak', 'عيد فطر مبارك'),
  adha: look('Eid Al Adha', '10 Dhu al-Hijjah, by moon sighting', ['#f9eedc', '#38200f', '#8a3818', '#fff8ec', '#f1dfc3'], ['#e8a24f', '#c9682f', '#d9b98a'], 'Eid Al Adha Mubarak', 'عيد أضحى مبارك'),
  newyear: look('New Year', '1 January', ['#0a1230', '#f3f6ff', '#9fd8ff', '#0a1230', '#151f47'], ['#ffd166', '#ff8a7a', '#ffffff'], 'Happy New Year', 'سنة جديدة سعيدة'),
  hijri: look('Islamic New Year', '1 Muharram, by moon sighting', ['#eef5f1', '#10302c', '#0a5e57', '#ffffff', '#dcebe4'], ['#c08a2e', '#5fa59b', '#c08a2e'], 'Happy Islamic New Year', 'عام هجري سعيد'),
  national: look('UAE National Day', 'Eid Al Etihad, 2 and 3 December', ['#ffffff', '#141414', '#00652e', '#ffffff', '#ebf3ed'], ['#c8102e', '#141414', '#00843d'], 'Happy Eid Al Etihad', 'عيد اتحاد سعيد'),
};
// A ready-made poster is named "art:" and its key. Everything else is the id of an uploaded picture.
export const artOf = id => { const k = typeof id === 'string' && id.slice(0, 4) === 'art:' ? id.slice(4) : ''; return isOccasion(k) ? k : ''; };
export const isOccasion = key => Object.prototype.hasOwnProperty.call(OCCASIONS, key);

const n = v => Math.round(v * 10) / 10;
const path = (d, more) => '<path d="' + d + '"' + (more || '') + '/>';
const fill = c => ' fill="' + c + '"';
const stroke = (c, w) => ' fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"';
const rect = (x, y, w, h, more) => '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '"' + (more || '') + '/>';
const circle = (x, y, r, more) => '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '"' + (more || '') + '/>';
const at = (x, y, k, inside) => '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + k + ')">' + inside + '</g>';
const each = (count, f) => { let s = ''; for (let i = 0; i < count; i++) s += f(i); return s; };
const END = '</g>';
const HOLE = ' class="hole"'; // the background shows through

// Things that stand on the ground. Drawn upwards from 0, about 100 high.
const dome = (x, w, y) => path('M' + (x - w) + ' ' + y + 'C' + (x - w * 1.15) + ' ' + (y - w * 0.8) + ' ' + (x - w * 0.35) + ' ' + (y - w) + ' ' + x + ' ' + (y - w * 1.45) +
  'C' + (x + w * 0.35) + ' ' + (y - w) + ' ' + (x + w * 1.15) + ' ' + (y - w * 0.8) + ' ' + (x + w) + ' ' + y + 'Z') + rect(x - 0.8, y - w * 1.45 - 7, 1.6, 9);
const arch = (x, w, h) => path('M' + (x - w) + ' 0V' + (-h + w) + 'Q' + (x - w) + ' ' + (-h + w * 0.2) + ' ' + x + ' ' + -h + 'Q' + (x + w) + ' ' + (-h + w * 0.2) + ' ' + (x + w) + ' ' + (-h + w) + 'V0Z', HOLE);
const minaret = x => rect(x - 4, -78, 8, 78) + rect(x - 6.5, -56, 13, 3) + rect(x - 6.5, -80, 13, 3) + dome(x, 4.5, -80);
const mosque = minaret(-74) + minaret(74) + rect(-62, -28, 124, 28) + dome(0, 25, -37) + rect(-27, -38, 54, 12) + dome(-44, 11, -28) + dome(44, 11, -28) + each(5, i => arch(-44 + i * 22, 6, i === 2 ? 24 : 18));
const windTower = (h, w) => rect(-w / 2, -h, w, h) + rect(-w / 2 - 2, -h - 3, w + 4, 4) + each(4, i => rect(-w / 2 + 3 + i * ((w - 3) / 4), -h + 6, (w - 3) / 4 - 3, h * 0.4, HOLE)) +
  each(2, i => rect(-w / 2 - 6, -h * (0.42 - i * 0.12), w + 12, 1.6)) + each(5, i => rect(-w / 2 + i * (w - 4) / 4, -h - 7, 4, 5));
const house = (w, h) => rect(0, -h, w, h) + each(Math.floor(w / 10), i => rect(i * 10 + 2, -h - 4, 6, 5)) + each(Math.floor(w / 26), i => at(16 + i * 26, 0, 1, arch(0, 5, h * 0.6)));
const palm = h => path('M-3 0Q2 ' + -h / 2 + ' -1 ' + -h + 'L3 ' + -h + 'Q7 ' + -h / 2 + ' 4 0Z') +
  [[-34, 10], [-31, -8], [-17, -22], [3, -27], [22, -21], [34, -7], [36, 11]].map(p => path('M1 ' + -h + 'Q' + n(p[0] * 0.55) + ' ' + n(-h + p[1] - 13) + ' ' + p[0] + ' ' + (-h + p[1]) + 'Q' + n(p[0] * 0.45) + ' ' + n(-h + p[1] * 0.5 - 2) + ' 1 ' + (-h + 4) + 'Z')).join('');
const ghaf = path('M-4 0Q0 -22 -3 -36L-22 -52M-1 -30L20 -54M-2 -34L2 -60', ' fill="none" class="line" stroke-width="5" stroke-linecap="round"') +
  '<ellipse cx="-24" cy="-56" rx="26" ry="13"/><ellipse cx="22" cy="-58" rx="29" ry="14"/><ellipse cx="0" cy="-70" rx="30" ry="15"/><ellipse cx="-2" cy="-52" rx="34" ry="9"/>';
const dhow = path('M-58 -20Q-40 -16 -20 -14H34Q48 -16 62 -26Q56 -4 38 0H-34Q-50 -6 -58 -20Z') + rect(-6, -84, 3, 72) + path('M-40 -30Q-20 -76 26 -98Q18 -56 24 -24Q-6 -22 -40 -30Z') + rect(32, -58, 2.4, 46) + path('M14 -26Q28 -52 54 -66Q48 -44 52 -26Z', ' opacity=".7"');
// The gun fired at sunset, and the coffee pot.
const cannon = '<g transform="translate(0 -26) rotate(-24)">' + path('M-26 -9H40L42 -11H48V11H42L40 9H-26Q-34 0 -26 -9Z') + circle(-35, 0, 4) + END + path('M-46 0L-6 -26L2 -14L-30 0Z') + circle(0, -17, 17) + circle(0, -17, 12, HOLE) + each(4, i => '<g transform="translate(0 -17) rotate(' + i * 45 + ')">' + rect(-13, -1.3, 26, 2.6) + END) + circle(0, -17, 4);
const coffeePot = path('M-15 0H15Q22 -14 9 -28Q6 -34 10 -44H-10Q-6 -34 -9 -28Q-22 -14 -15 0Z') + path('M-9 -46Q-6 -58 0 -60Q6 -58 9 -46Z') + rect(-1, -68, 2, 9) + circle(0, -69, 2.6) + path('M8 -38L34 -52Q28 -36 9 -29Z') + path('M-9 -42Q-32 -44 -27 -22Q-25 -12 -16 -10', ' fill="none" class="line" stroke-width="4"');
const tent = path('M-52 0L-30 -30L-8 -40L18 -33L52 0Z') + path('M-12 0L-5 -36L6 0Z', HOLE) + rect(-9, -46, 2, 10);
const towers = [[0, 26, 44], [30, 18, 66], [52, 24, 38], [80, 16, 82], [100, 28, 52], [132, 20, 72], [156, 30, 34], [190, 18, 60], [212, 26, 46]].map(b => rect(b[0], -b[2], b[1], b[2]) + (b[2] > 60 ? path('M' + b[0] + ' ' + -b[2] + 'L' + (b[0] + b[1]) + ' ' + (-b[2] - 9) + 'V' + -b[2] + 'Z') : '')).join('');

// Things in the sky.
const moon = (x, y, r, thin) => { const px = x + r / 2, h = r * 0.866, q = r * (thin ? 0.93 : 0.89); return path('M' + n(px) + ' ' + n(y - h) + 'A' + n(r) + ' ' + n(r) + ' 0 1 0 ' + n(px) + ' ' + n(y + h) + 'A' + n(q) + ' ' + n(q) + ' 0 1 1 ' + n(px) + ' ' + n(y - h) + 'Z'); };
const star = (x, y, r, points, inner) => { let d = ''; for (let i = 0; i < points * 2; i++) { const a = Math.PI * i / points - Math.PI / 2, q = i % 2 ? r * inner : r; d += (i ? 'L' : 'M') + n(x + q * Math.cos(a)) + ' ' + n(y + q * Math.sin(a)); } return d + 'Z'; };
const firework = (x, y, r, c) => each(18, i => { const a = Math.PI * i / 9, long = i % 2 ? 0.72 : 1, cos = Math.cos(a), sin = Math.sin(a);
  return path('M' + n(x + cos * r * 0.3) + ' ' + n(y + sin * r * 0.3) + 'Q' + n(x + cos * r * 0.7 * long) + ' ' + n(y + sin * r * 0.7 * long) + ' ' + n(x + cos * r * long) + ' ' + n(y + sin * r * long + r * 0.07), stroke(c, n(r * 0.028))) + circle(x + cos * r * long * 1.1, y + sin * r * long * 1.1 + r * 0.09, r * 0.03, fill(c)); });
const lantern = (x, drop, k, c) => rect(x - 1, 0, 2, drop, fill(c) + ' opacity=".6"') + at(x, drop, k, '<g' + fill(c) + '>' + circle(0, 4, 5, ' fill="none" stroke="' + c + '" stroke-width="2"') + path('M-16 26Q-12 12 0 8Q12 12 16 26Z') +
  path('M-18 28H18L23 60L14 82H-14L-23 60Z', ' opacity=".35"') + path('M-18 28H18V32H-18ZM-15 80H15L11 90H-11ZM-1.5 28H1.5V82H-1.5ZM-12 30L-14 60L-8 81H-5L-10 60L-8 30ZM12 30L14 60L8 81H5L10 60L8 30Z') + path('M0 40Q7 52 0 62Q-7 52 0 40Z', ' fill="#fff3df"') + '</g>');
// Single pennants on a string, one colour each.
const pennants = (count, sag, size, colours) => each(3, k => { const from = k * 640, y = t => 4 * sag * t * (1 - t);
  return path('M' + from + ' 0Q' + (from + 320) + ' ' + sag * 2 + ' ' + (from + 640) + ' 0', stroke(colours[1], 2)) + each(count, i => { const t = (i + 0.5) / count, x = from + 640 * t, top = y(t);
    return path('M' + n(x - size / 2) + ' ' + n(top) + 'H' + n(x + size / 2) + 'L' + n(x) + ' ' + n(top + size * 1.3) + 'Z', fill(colours[(i + k) % 3])); }); });
const dune = (y, a, b) => path('M0 0V' + -y + 'C300 ' + -(y + a) + ' 560 ' + -(y - a * 0.7) + ' 900 ' + -(y + b * 0.3) + 'S1500 ' + -(y + b * 1.4) + ' 1920 ' + -(y * 0.6) + 'V0Z');

const FAR = '<g opacity=".3">';
// What stands where: [x, size, thing] on 1920 wide. The strip leaves the middle free for the greeting.
const put = list => list.map(i => at(i[0], 0, i[1], i[2])).join('');
const GROUND = {
  ramadan: [put([[245, 1, mosque], [1675, 1, mosque], [440, 0.8, house(110, 30)], [1392, 0.8, house(110, 30)]]), put([[70, 1, palm(76)], [130, 0.75, palm(66)], [230, 0.85, cannon], [310, 0.6, coffeePot], [1850, 1, palm(76)], [1790, 0.75, palm(66)], [1690, 0.6, coffeePot], [1635, 0.75, windTower(74, 28)], [410, 0.8, palm(64)], [1510, 0.8, palm(64)]])],
  fitr: [put([[345, 0.8, house(180, 34)], [1431, 0.8, house(180, 34)], [90, 0.8, windTower(74, 26)], [1840, 0.8, windTower(74, 26)]]), put([[210, 1, mosque], [1700, 1, mosque], [420, 0.9, palm(62)], [470, 0.7, palm(66)], [1490, 0.9, palm(62)], [1440, 0.7, palm(66)], [40, 0.8, palm(70)], [1880, 0.8, palm(64)]])],
  adha: ['', put([[150, 1, ghaf], [290, 0.9, tent], [390, 0.65, tent], [1770, 1.15, ghaf], [1630, 0.9, tent], [1520, 0.65, tent], [60, 0.8, palm(66)], [1880, 0.75, palm(60)]]), dune(34, 26, 16), dune(9, 12, 8)],
  newyear: [put([[20, 1, towers], [280, 0.8, towers], [1440, 0.8, towers], [1660, 1, towers]]), put([[170, 0.9, dhow], [380, 0.6, dhow], [470, 0.8, windTower(70, 26)], [1750, 0.9, dhow], [1540, 0.6, dhow], [1440, 0.8, windTower(70, 26)], [40, 0.9, palm(66)], [1885, 0.9, palm(62)]])],
  hijri: [put([[100, 0.9, house(240, 40)], [1604, 0.9, house(240, 40)]]), put([[70, 1, palm(74)], [130, 0.8, palm(66)], [245, 0.85, mosque], [400, 0.65, palm(64)], [470, 0.8, palm(68)], [1850, 1, palm(74)], [1790, 0.8, palm(66)], [1675, 0.85, mosque], [1520, 0.65, palm(64)], [1450, 0.8, palm(68)]])],
  national: [put([[60, 0.9, towers], [345, 0.7, towers], [1412, 0.7, towers], [1640, 0.9, towers]]), put([[60, 1, windTower(76, 30)], [76, 0.9, house(110, 30)], [250, 0.85, dhow], [390, 0.8, ghaf], [480, 0.75, palm(66)], [1860, 1, windTower(76, 30)], [1745, 0.9, house(110, 30)], [1665, 0.85, dhow], [1530, 0.8, ghaf], [1440, 0.75, palm(66)]])],
};
const SKY = {
  ramadan: (big, c) => big ? '<g' + fill(c[0]) + '>' + moon(290, 400, 150) + path([[395, 300, 14], [400, 500, 9], [90, 250, 9], [560, 190, 8], [1330, 170, 8]].map(s => star(s[0], s[1], s[2], 4, 0.35)).join('')) + END +
    lantern(1480, 90, 1.1, c[1]) + lantern(1590, 230, 1.5, c[0]) + lantern(1715, 110, 1.9, c[2]) + lantern(1840, 300, 1.4, c[1]) + lantern(110, 60, 1.1, c[2]) : '<g' + fill(c[0]) + '>' + moon(545, -60, 24) + path(star(1385, -66, 9, 4, 0.35) + star(1412, -44, 6, 4, 0.35)) + END,
  fitr: (big, c) => big ? '<g' + fill(c[0]) + '>' + moon(1530, 250, 130) + path([[1650, 190, 16], [1700, 300, 11], [1600, 120, 9], [560, 170, 9], [880, 110, 7], [1190, 150, 8], [420, 400, 7], [1780, 470, 8]].map(s => star(s[0], s[1], s[2], 4, 0.35)).join('')) + END +
    lantern(130, 210, 1.7, c[0]) + lantern(270, 110, 1.25, c[1]) + lantern(390, 230, 0.95, c[0]) + lantern(1810, 120, 1.3, c[1]) : '<g' + fill(c[0]) + '>' + moon(560, -62, 22) + path(star(1350, -70, 9, 4, 0.35) + star(1378, -44, 6, 4, 0.35)) + END,
  adha: (big, c) => big ? circle(1560, 720, 250, fill(c[0]) + ' opacity=".55"') + circle(1560, 720, 330, fill(c[0]) + ' opacity=".18"') + circle(1560, 720, 430, fill(c[0]) + ' opacity=".1"') + '<g' + fill(c[1]) + '>' + moon(190, 170, 78) + END
    : circle(1690, -26, 58, fill(c[0]) + ' opacity=".55"') + '<g' + fill(c[1]) + '>' + moon(560, -66, 18) + END,
  newyear: (big, c) => big ? firework(220, 240, 190, c[0]) + firework(1700, 240, 190, c[1]) + firework(640, 130, 90, c[2]) + firework(1280, 120, 80, c[0]) + firework(1800, 545, 95, c[2]) + firework(110, 550, 90, c[1])
    : firework(265, -76, 34, c[0]) + firework(1660, -78, 36, c[1]) + firework(575, -58, 26, c[1]) + firework(1345, -58, 26, c[0]),
  hijri: (big, c) => { const tile = (x, y, r, o) => path(star(x, y, r, 8, 0.765), stroke(c[1], n(r * 0.05)) + ' opacity="' + o + '"') + path(star(x, y, r * 0.55, 8, 0.6), stroke(c[1], n(r * 0.04)) + ' opacity="' + o + '"');
    return big ? each(8, i => each(3, j => ((j ? i > j - 1 && i < 8 - j : i === 3 || i === 4 || i === 6) ? '' : tile(120 + i * 240, 120 + j * 240, 120, 0.42)))) + '<g' + fill(c[0]) + '>' + moon(1560, 125, 95, 1) + END
      : each(3, i => tile(200 + i * 100, -66, 32, 0.45) + tile(1520 + i * 100, -66, 32, 0.45)) + '<g' + fill(c[0]) + '>' + moon(530, -62, 24, 1) + END; },
  // Seven arcs, one for each emirate.
  national: (big, c) => big ? each(7, i => circle(960, 930, 330 + i * 95, stroke(c[[2, 0, 1][i % 3]], 16) + ' opacity=".11"')) + pennants(11, 62, 40, c)
    : each(2, k => each(7, i => circle(k ? 1500 : 420, 0, 24 + i * 11, stroke(c[[2, 0, 1][i % 3]], 3) + ' opacity=".3"'))) + path(each(7, i => star(840 + i * 40, -88, 7, 5, 0.42)), fill(c[0])),
};

// The strip stands below the rates (1920 x 100). The big picture fills the greeting screen (1920 x 1080), with 110 of ground.
export function art(key, big) {
  const c = OCCASIONS[key].spark, g = GROUND[key];
  // Three times as large, the things at the sides move inwards. They are drawn from both edges, so nothing covers the greeting.
  const land = FAR + g[0] + END + g[1];
  const hills = !g[2] ? '' : '<g class="land"' + (big ? ' transform="translate(0 970) scale(1 3)"' : '') + '>' + FAR + g[2] + END + g[3] + END;
  const half = (x, from) => '<svg x="' + x + '" y="600" width="960" height="370" viewBox="' + from + ' -123.3 320 123.3" class="land">' + land + '</svg>';
  return '<svg xmlns="http://www.w3.org/2000/svg" class="art" aria-hidden="true" viewBox="0 ' + (big ? '0 1920 1080' : '-100 1920 100') + '">' + SKY[key](big, c) + hills +
    (big ? half(0, 20) + half(960, 1580) + rect(0, 969, 1920, 111, ' class="land"') : '<g class="land">' + land + END) + '</svg>';
}
