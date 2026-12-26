/**
 * Turns user text into canonical words while remembering where each came from, so that
 * a match on "k*ll" or "l0ser" can be shown to the author at the exact spot they typed it.
 */
export type Token = {
  /** Canonical word or words ("you're" becomes "you are"). */
  text: string;
  start: number;
  end: number;
  /** The author wrote a disguised form: masked, leetspeak, or spaced out. */
  disguised: boolean;
  mention: boolean;
};

const LEET: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  $: "s",
  "@": "a",
  "!": "i",
  "+": "t",
};

/** Letters from other scripts that look identical to Latin ones. */
const LOOKALIKES: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  у: "y",
  х: "x",
  і: "i",
  ѕ: "s",
  к: "k",
  м: "m",
  т: "t",
  в: "b",
  α: "a",
  ε: "e",
  ο: "o",
  ρ: "p",
  υ: "u",
  κ: "k",
  ι: "i",
  ν: "v",
  τ: "t",
};

const EXPANSIONS: Record<string, string> = {
  u: "you",
  ya: "you",
  yu: "you",
  yall: "you all",
  "y'all": "you all",
  youre: "you are",
  "you're": "you are",
  "u're": "you are",
  ure: "you are",
  "your'e": "you are",
  r: "are",
  ur: "you are",
  "you'll": "you will",
  youll: "you will",
  "you'd": "you would",
  "you've": "you have",
  youve: "you have",
  urself: "yourself",
  uself: "yourself",
  yourselves: "yourself",
  yaself: "yourself",
  dum: "dumb",
  stoopid: "stupid",
  stupd: "stupid",
  idoit: "idiot",
  ediot: "idiot",
  wierdo: "weirdo",
  luser: "loser",
  i: "i",
  im: "i am",
  "i'm": "i am",
  "i'll": "i will",
  ima: "i will",
  imma: "i will",
  "i'd": "i would",
  "we'll": "we will",
  "they'll": "they will",
  "we're": "we are",
  "they're": "they are",
  theyre: "they are",
  gonna: "going to",
  gunna: "going to",
  gona: "going to",
  wanna: "want to",
  gotta: "got to",
  "don't": "do not",
  dont: "do not",
  "doesn't": "does not",
  doesnt: "does not",
  "didn't": "did not",
  "won't": "will not",
  wont: "will not",
  "can't": "can not",
  cant: "can not",
  cannot: "can not",
  "isn't": "is not",
  isnt: "is not",
  "aren't": "are not",
  arent: "are not",
  "wasn't": "was not",
  "ain't": "are not",
  aint: "are not",
  "shouldn't": "should not",
  "wouldn't": "would not",
  noone: "no one",
  "no-one": "no one",
  every1: "everyone",
  evry1: "everyone",
  some1: "someone",
  ppl: "people",
  kys: "kill yourself",
  kms: "kill myself",
  stfu: "shut the fuck up",
  gtfo: "get the fuck out",
  wtf: "what the fuck",
  af: "as fuck",
  pos: "piece of shit",
  pls: "please",
  plz: "please",
  thx: "thanks",
  bc: "because",
  cuz: "because",
  rn: "right now",
  tmrw: "tomorrow",
  ily: "i love you",
};

const TOKEN = /[\p{L}\p{N}@$*#!+][\p{L}\p{N}\p{M}'’*@$!#+]*|[.?!;:\n]+/gu;
const URL = /https?:\/\/\S+|www\.\S+/giu;

const fold = (raw: string) =>
  raw
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/./gsu, (char) => LOOKALIKES[char] ?? char);

const decodeLeet = (word: string, one: "i" | "l") =>
  word.replace(/[0134578$@!+]/g, (char) => (char === "1" || char === "!" ? one : (LEET[char] ?? char)));

function maskMatches(word: string, vocabulary: ReadonlySet<string>): string | null {
  const pattern = new RegExp(`^${word.replace(/[*#]/g, "[a-z]").replace(/[^a-z[\]-]/g, "")}$`);
  for (const known of vocabulary) {
    if (known.length === word.length && pattern.test(known)) return known;
  }
  return null;
}

/**
 * Finds the plain word behind a possibly disguised one. Only words in `vocabulary` are
 * ever recovered, so "5pm", "win10" or "c3po" are left alone.
 */
function recover(word: string, vocabulary: ReadonlySet<string>): { text: string; disguised: boolean } {
  if (vocabulary.has(word)) return { text: word, disguised: false };

  const candidates = [word, decodeLeet(word, "i"), decodeLeet(word, "l")];
  for (const candidate of candidates) {
    const forms = [
      candidate,
      candidate.replace(/(.)\1{2,}/g, "$1$1"),
      candidate.replace(/(.)\1{2,}/g, "$1"),
      // Vowels are the usual letters to stretch by just one ("looser" stays a real word).
      candidate.replace(/(.)\1{3,}/g, "$1"),
    ];
    for (const form of forms) {
      if (vocabulary.has(form)) return { text: form, disguised: /[^a-z']/.test(word) };
    }
  }

  const letters = word.match(/[a-z]/g)?.length ?? 0;
  if (/[*#]/.test(word) && letters >= 1 && word.length >= 3) {
    const found = maskMatches(decodeLeet(word, "i"), vocabulary);
    if (found) return { text: found, disguised: true };
  }
  return { text: word.replace(/(.)\1{2,}/g, "$1$1"), disguised: false };
}

export function tokenize(input: string, vocabulary: ReadonlySet<string>): Token[] {
  // Blank out rather than delete, so offsets still line up with the original.
  const text = input
    .replace(URL, (match) => " ".repeat(match.length))
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "\uE000");
  const visible = text.replace(/\uE000/g, "*");
  const tokens: Token[] = [];

  for (const match of visible.matchAll(TOKEN)) {
    const start = match.index;
    let raw = match[0];

    if (/^[.?!;:\n]+$/.test(raw)) {
      tokens.push({ text: ".", start, end: start + raw.length, disguised: false, mention: false });
      continue;
    }

    const trailing = raw.match(/[!'’+@$]+$/)?.[0] ?? "";
    if (trailing.length < raw.length) raw = raw.slice(0, raw.length - trailing.length);
    if (!/[\p{L}\p{N}]/u.test(raw)) continue;

    // Characters hidden inside a word (zero-width joins) are an evasion, not a mask.
    const hidden = text.slice(start, start + raw.length).includes("\uE000");
    const folded = fold(hidden ? text.slice(start, start + raw.length).replace(/\uE000/g, "") : raw);
    const end = start + raw.length;

    if (folded.startsWith("@") && folded.length > 1) {
      const decoded = decodeLeet(folded, "i");
      const isWord = vocabulary.has(decoded);
      tokens.push({ text: isWord ? decoded : "@someone", start, end, disguised: isWord, mention: !isWord });
    } else if (folded.startsWith("#") && /^#[a-z]/.test(folded)) {
      const tag = recover(folded.slice(1), vocabulary);
      tokens.push({ ...tag, start, end, mention: false });
    } else {
      const bare = folded.replace(/^\*+(?=[^*]+\*+$)|(?<=^\*+[^*]+)\*+$/g, ""); // *emphasis*
      const expanded = Object.hasOwn(EXPANSIONS, bare) ? EXPANSIONS[bare] : undefined;
      const word = expanded ? { text: expanded, disguised: false } : recover(bare, vocabulary);
      tokens.push({
        text: word.text.replace(/'s$/, ""),
        disguised: word.disguised || hidden,
        start,
        end,
        mention: false,
      });
    }
    if (trailing.includes("!")) {
      tokens.push({ text: ".", start: end, end: end + trailing.length, disguised: false, mention: false });
    }
  }
  return joinSpacedLetters(tokens, visible, vocabulary);
}

/** "k i l l" and "l.o.s.e.r" arrive as single letters; rejoin them if they spell a known word. */
function joinSpacedLetters(tokens: Token[], source: string, vocabulary: ReadonlySet<string>): Token[] {
  const letterOf = (token: Token | undefined) => {
    if (!token || token.end - token.start !== 1) return null;
    const char = decodeLeet(fold(source.slice(token.start, token.end)), "i");
    return /^[a-z]$/.test(char) ? char : null;
  };

  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const letters: { char: string; index: number }[] = [];
    for (let j = i; j < tokens.length; j++) {
      const char = letterOf(tokens[j]);
      if (char) letters.push({ char, index: j });
      else if (tokens[j]?.text !== "." || letters.length === 0) break;
    }
    let joined = false;
    for (let size = letters.length; size >= 3; size--) {
      const word = letters
        .slice(0, size)
        .map((l) => l.char)
        .join("");
      const last = tokens[letters[size - 1]?.index ?? i];
      const first = tokens[i];
      if (vocabulary.has(word) && last && first) {
        out.push({ text: word, start: first.start, end: last.end, disguised: true, mention: false });
        i = letters[size - 1]?.index ?? i;
        joined = true;
        break;
      }
    }
    const token = tokens[i];
    if (!joined && token) out.push(token);
  }
  return out;
}

/** Canonical text plus, for every token, the range it occupies in that text. */
export function canonicalize(tokens: Token[]) {
  let text = "";
  const ranges = tokens.map((token) => {
    if (text) text += " ";
    const from = text.length;
    text += token.text;
    return { from, to: text.length, token };
  });

  const toSource = (from: number, to: number) => {
    const hit = ranges.filter((r) => r.from < to && r.to > from && r.token.text !== ".");
    const first = hit[0]?.token;
    const last = hit.at(-1)?.token;
    return first && last ? { start: first.start, end: last.end } : { start: 0, end: 0 };
  };
  return { text, ranges, toSource };
}
