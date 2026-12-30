export function searchText(value: string | null | undefined) {
  return (value ?? "").trim().normalize().toLocaleLowerCase();
}

export function searchTerms(value: string) {
  return searchText(value).split(/\s+/).filter(Boolean);
}
