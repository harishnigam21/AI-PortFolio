export function projectLink(url: string) {
  return `/projects/open?${new URLSearchParams({ url })}`;
}
