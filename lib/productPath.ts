export function productPath(slugOrId: string) {
  return `/products/${encodeURIComponent(slugOrId)}`;
}
