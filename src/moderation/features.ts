import type { Token } from "./normalize";

/**
 * Words withheld from the statistical model.
 *
 * Plain swearing is left out because the training comments treat it as toxic whether or not
 * it is aimed at anyone; the word list and rules handle it with context instead.
 * Identity words are left out because models trained on this data learn to treat simply
 * mentioning a group ("I am gay", "my Muslim neighbour") as abuse.
 */
const WITHHELD = new Set(
  `fuck fucks fucked fucking fuckin fck fcking fuk fuking fukin shit shits shitty shitting bullshit damn goddamn
   crap crappy ass asses arse piss pissed bloody bollocks bugger hell dammit
   gay gays lesbian lesbians bisexual trans transgender queer homosexual homosexuals homosexuality lgbt lgbtq
   muslim muslims islam islamic jew jews jewish judaism christian christians christianity hindu hindus hinduism
   sikh sikhs buddhist atheist atheists catholic catholics dalit dalits brahmin
   black blacks white whites asian asians indian indians pakistani pakistanis mexican mexicans chinese african
   africans arab arabs american americans european immigrant immigrants migrant refugee refugees foreigner
   woman women girl girls female man men boy boys male blind deaf disabled autistic autism
   israel israeli palestinian turkish turks greek german germans russian russians iranian`
    .split(/\s+/)
    .filter(Boolean),
);

/** Words that carry no meaning alone. "What a" is common in insults, but it is not evidence of one. */
const FILLER = new Set(
  `a an the and or but so if then than that this these those it its is am are was were be been being i me my we us our
   you your yourself he him his she her they them their what which who whom how why when where do does did done have
   has had will would can could should shall may might must to of in on at by for from with about as into out up off
   over not no yes all just very really too also there here now again only own same such more most some any each go
   going get got`
    .split(/\s+/)
    .filter(Boolean),
);

export type Feature = { name: string; start: number; end: number };

/** Unigrams and bigrams. Shared by training and inference so the two can never drift apart. */
export function extractFeatures(tokens: Token[]): Feature[] {
  const features: Feature[] = [];
  let previous: Feature | null = null;
  for (const token of tokens) {
    if (token.text === ".") {
      previous = null;
      continue;
    }
    for (const word of token.text.split(" ")) {
      if (WITHHELD.has(word) || token.mention || /\d/.test(word)) {
        previous = null;
        continue;
      }
      const current = { name: word, start: token.start, end: token.end };
      if (!FILLER.has(word)) features.push(current);
      if (previous && !(FILLER.has(previous.name) && FILLER.has(word))) {
        features.push({ name: `${previous.name} ${word}`, start: previous.start, end: token.end });
      }
      previous = current;
    }
  }
  return features;
}
