function normalizeSearch(value) {
  return String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function filterMyDecks(decks, query) {
  const term = normalizeSearch(String(query || "").trim());
  return decks.filter(deck => normalizeSearch(`${deck.name || ""} ${deck.oshiName || ""}`).includes(term));
}
