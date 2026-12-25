export function normalizeRate(text, decimals) {
  if (typeof text !== "string") return null;
  const value = text.trim();
  if (!/^[0-9]{0,9}(?:\.[0-9]*)?$/.test(value) || !/[1-9]/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals) return null;
  const integer = whole.replace(/^0+/, "") || "0";
  return decimals ? integer + "." + fraction.padEnd(decimals, "0") : integer;
}

function scaled(value) {
  const [whole, fraction = ""] = value.split(".");
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
}

function align(a, b) {
  const [x, sx] = scaled(a);
  const [y, sy] = scaled(b);
  return [x * sy, y * sx];
}

export function checkBoard(board, lastRows = [], limitPercent = 10) {
  const errors = [], warnings = [], seen = new Set();
  const previous = new Map(lastRows.map(row => [row.id, row.values]));
  const [limit, scale] = scaled(String(limitPercent));
  const buys = board.columns.filter(c => c.role === "buy");
  if (!board.rows.length) errors.push({rowId: null, key: null, code: "empty", message: "Board has no rows."});

  const rows = board.rows.map(row => {
    const issue = (key, code, detail) => ({rowId: row.id, key, code, message: row.name + " " + detail});
    if (seen.has(row.id)) errors.push(issue(null, "duplicate", "has a repeated ID."));
    seen.add(row.id);
    const values = {...row.values};
    for (const {key, decimals} of board.columns) {
      const rate = values[key] = normalizeRate(row.values?.[key], decimals);
      if (!rate) {
        errors.push(issue(key, "invalid", String(row.values?.[key] ?? "").trim() ? "has an invalid rate." : "has no rate yet."));
        continue;
      }
      const old = previous.get(row.id)?.[key];
      if (typeof old !== "string") continue;
      const prior = normalizeRate(old, old.trim().split(".")[1]?.length ?? 0);
      if (!prior) continue;
      const [a, b] = align(rate, prior);
      const delta = a > b ? a - b : b - a;
      if (delta * 100n * scale > b * limit)
        warnings.push(issue(key, "big_change", "changed by more than " + limitPercent + "%."));
    }
    for (const {key, role} of board.columns) {
      if (role !== "sell" || !values[key]) continue;
      if (buys.some(buy => {
        if (!values[buy.key]) return false;
        const [sell, bid] = align(values[key], values[buy.key]);
        return sell < bid;
      })) warnings.push(issue(key, "sell_below_buy", "has a sell rate below buy."));
    }
    return {...row, values};
  });
  return {errors, warnings, rows};
}

// A list without any rate is not used, a shop may have no remittance. null means it was not sent, which is a fault.
export const unused = board => board.rows.every(r => board.columns.every(c => typeof r.values[c.key] === "string" && !r.values[c.key].trim()));
// The lists as the TV gets them, unused ones without rows. While nothing is typed at all, all of them.
export const forTv = boards => boards.every(unused) ? boards : boards.map(b => unused(b) ? {...b, rows: []} : b);
// The first design that would leave the TV without any list.
export const showsNothing = (designs, boards) => designs.find(d => !d.screens.some(s => boards.find(b => b.id === s.board)?.rows.length));

// How many rows and headings differ from what the TV has. Rates, names, flags, order and removed rows all count.
export function changes(typed, onTv = []) {
  const boards = forTv(typed);
  const what = r => JSON.stringify([r.code, r.flag, r.names, r.values]), heads = b => JSON.stringify([b.title, b.columns]);
  return boards.reduce((sum, b) => {
    const old = onTv.find(x => x.id === b.id);
    if (!old) return sum + b.rows.length;
    const was = new Map(old.rows.map(r => [r.id, what(r)])), is = new Set(b.rows.map(r => r.id));
    const order = (rows, there) => rows.map(r => r.id).filter(id => there.has(id)).join();
    return sum + b.rows.filter(r => was.get(r.id) !== what(r)).length + old.rows.filter(r => !is.has(r.id)).length
      + (order(b.rows, was) !== order(old.rows, is)) + (heads(b) !== heads(old));
  }, 0);
}
