import type { Category, LexiconEntry } from "./types";

/**
 * Starting word list. It is copied into the database on first boot, after which
 * administrators own it. Terms are matched after normalisation, so variants such as
 * "l0ser", "looooser" or "l*ser" do not need their own entries.
 */
const flag = (category: Category, severity: 1 | 2 | 3, terms: string): LexiconEntry[] =>
  terms
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean)
    .map((term) => ({ term, category, severity, kind: "flag" }));

const allow = (terms: string): LexiconEntry[] =>
  terms.split(",").map((term) => ({ term: term.trim(), category: "profanity", severity: 1, kind: "allow" }));

export const DEFAULT_LEXICON: LexiconEntry[] = [
  ...flag(
    "profanity",
    1,
    `fuck, fucks, fucked, fucking, fuckin, fck, fcking, fuk, fuking, fukin, wtf, stfu, shit, shits, shitty,
     shitting, bullshit, damn, goddamn, crap, crappy, ass, asses, arse, piss, pissed, bloody, bollocks,
     bugger, hell, dammit`,
  ),
  ...flag(
    "insult",
    2,
    `bitch, bitches, biatch, bastard, bastards, asshole, assholes, arsehole, arseholes, asshat, dickhead,
     dickheads, dick, prick, pricks, twat, twats, wanker, wankers, tosser, douche, douchebag, fucker,
     fuckers, motherfucker, motherfuckers, motherfucking, shithead, dumbass, dumbasses, jackass, fatass,
     idiot, idiots, moron, morons, imbecile, loser, losers, dumb, stupid, pathetic, worthless, ugly, scum,
     creep, creeps, freak, freaks, coward, cretin, lowlife, trash, garbage, dimwit, halfwit, simpleton,
     crybaby, fatso, lardass, piece of shit, waste of space, waste of oxygen, waste of air`,
  ),
  ...flag("insult", 3, "cunt, cunts"),
  ...flag("sexual", 2, "slut, sluts, slutty, whore, whores, hoe, hoes, skank, skanks, thot, cumslut, cocksucker"),
  ...flag("sexual", 2, "send nudes, suck my dick, suck my cock"),
  ...flag(
    "hate",
    3,
    `nigger, niggers, nigga, niggas, faggot, faggots, fag, fags, retard, retards, retarded, tranny, trannies,
     kike, kikes, spic, spics, chink, chinks, paki, pakis, wetback, wetbacks, gook, gooks, raghead, ragheads,
     towelhead, towelheads, beaner, beaners, coon, coons, dyke, dykes, shemale, mongoloid, chamar, bhangi`,
  ),
  // Everyday phrases that contain a listed word but are not aimed at anyone.
  ...allow(
    `kick ass, kicked ass, bad ass, badass, smart ass, half ass, trash can, trash day, garbage truck,
     garbage day, take out the trash, taking out the trash, ugly sweater, ugly sweaters, ugly cry, ugly crying,
     moby dick, dick van dyke, what the hell, how the hell, hell of a, hell yeah, hell yes, garden hoe,
     stupid question, stupid mistake, control freak, freak out, freak accident, van dyke, chink in the armour,
     chink in the armor, raccoon, bloody mary, killing it, killed it, killing time, kill time, kill for, bloody hell, bloody brilliant`,
  ),
];
