export function splitPages(rows, perPage) {
  if (!Number.isInteger(perPage) || perPage < 1) throw new RangeError("Invalid page size");
  const pages = [];
  for (let i = 0; i < rows.length; i += perPage) pages.push(rows.slice(i, i + perPage));
  return pages;
}
