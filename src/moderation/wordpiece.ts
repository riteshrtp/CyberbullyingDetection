/** The uncased BERT tokenizer: lower case, no accents, punctuation split off, longest match first. */
export function createWordpiece(vocabulary: string[], maxTokens = 512) {
  const ids = new Map(vocabulary.map((piece, id) => [piece, id]));
  const id = (piece: string) => ids.get(piece) ?? 0;
  const UNKNOWN = id("[UNK]");

  const pieces = (word: string): number[] => {
    if (word.length > 100) return [UNKNOWN];
    const out: number[] = [];
    for (let start = 0; start < word.length; ) {
      let end = word.length;
      let found: number | undefined;
      while (end > start && found === undefined) {
        found = ids.get((start ? "##" : "") + word.slice(start, end));
        if (found === undefined) end--;
      }
      if (found === undefined) return [UNKNOWN];
      out.push(found);
      start = end;
    }
    return out;
  };

  return (text: string): number[] => {
    const words = text
      .replace(/[\p{Cc}\p{Cf}\uFFFD]/gu, (char) => (/\s/.test(char) ? " " : ""))
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "")
      .replace(/[\p{P}$+<=>^`|~]|\p{Script=Han}/gu, " $& ")
      .split(/\s+/)
      .filter(Boolean);
    return [id("[CLS]"), ...words.flatMap(pieces).slice(0, maxTokens - 2), id("[SEP]")];
  };
}
