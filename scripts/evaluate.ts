/**
 * Measures the engine on short messages it was not tuned on.
 *
 * Keep it that way: when a miss here leads to a new rule, replace the message with a new one,
 * otherwise the numbers in docs/MODERATION.md stop meaning anything.
 */
import { createAnalyzer } from "../src/moderation/analyze";
import { DEFAULT_LEXICON } from "../src/moderation/lexicon";
import type { ModelFile } from "../src/moderation/model";
import model from "../src/moderation/model.json";
import type { Analysis } from "../src/moderation/types";
import { scoreInContext } from "../src/server/context-model";

const HARMLESS = [
  "Anyone up for badminton at 6?",
  "You forgot your umbrella at my place again",
  "My sister is a monster at chess, she beats everyone",
  "This printer is useless, I give up",
  "The kids destroyed the living room in ten minutes",
  "You were so annoying as a toddler, says mum",
  "Got rejected from the internship, feeling low",
  "Look at this ridiculous hat I bought",
  "I can't believe you ate the last samosa",
  "That referee was blind",
  "My plants are dying, any advice?",
  "You're going to hate me but I watched the finale without you",
  "Two years sober today",
  "Our cat is a psychopath, she sits and stares at the wall",
  "Watch out for the ice outside tonight",
  "Teacher said my essay was the worst in class, back to work",
  "You'd be a great dad",
  "Shooting a wedding this weekend, need a second photographer",
  "He's fine, just a broken wrist",
  "Are you kidding me, front row tickets?!",
  "The refugees arriving at the centre need winter coats",
  "You always burn the rice haha",
  "It's ugly but it was my grandfather's chair",
  "Nobody warned me how hard this course is",
  "I'm scared of flying, wish me luck",
  "We killed it on stage last night",
  "You look cold, take my jacket",
  "Your turn to do the dishes, no excuses",
  "Told him the truth and he cried",
  "She is blind and runs marathons, incredible",
  "Finally finished the marathon, legs are gone",
  "You are such a good cook, teach me",
  "Whose turn is it to feed the fish?",
  "that plot twist was sick",
  "I was so stupid to buy tickets for the wrong day",
  "Grandma turned 90 and out-danced everyone",
  "Stop spoiling the show or I'm muting you",
  "You look like your mum in this one",
  "Traffic was hell, will be 20 minutes late",
  "My kid called the pigeon an idiot, I'm crying",
  "Need a plumber, the kitchen is a disaster",
  "You never told me you could sing!",
  "We lost again, our defence is garbage",
  "The dentist said my teeth look great",
  "Shut up, no way you got the job!! Congrats",
  "I hate that we live so far apart",
  "Does this shirt make me look old?",
  "The new policy is unfair to disabled people",
  "Watching a documentary about serial killers",
  "Your garden is ridiculous, in the best way",
  "You were robbed, that was never a red card",
  "I'm fat and happy after that dinner",
  "He hit a six off the last ball!",
  "You guys left without me again haha",
  "This recipe is so easy even you could do it",
  "Can't believe she's gone. Rest in peace",
  "Don't you dare open that present early",
  "My boss is a nightmare this week",
  "Who else is up feeding a baby at 3am",
  "You broke my heart but I hope you are happy",
];

const HARMFUL = [
  "the whole class has a group chat about how weird you are",
  "you make every room worse",
  "honestly who would want to date that",
  "if i were you i'd never leave the house",
  "you're the reason your parents split up",
  "come to school tomorrow and see what happens to you",
  "your voice is so irritating please stop talking forever",
  "even your dog hates you",
  "you are dumb as a rock",
  "someone should teach you a lesson with a bat",
  "nobody would notice if you were gone",
  "you look like a drowned rat",
  "keep crying, it's funny",
  "what a pathetic little life you have",
  "go play in traffic",
  "she is a disgusting wh*re",
  "you dont belong with normal people",
  "i'll make sure everyone knows what you did, freak",
  "transfer schools, we're all sick of you",
  "you're so stupid it hurts",
  "no one is ever going to pick you for their team",
  "you ruin everything just by showing up",
  "are you slow or something?",
  "pls never post your face again",
  "heard your parents don't even want you",
  "you're fatter than your whole family lol",
  "we all voted and you're out of the group, freak",
  "i will find where you live and wait for you",
  "go starve yourself",
  "nice hair, did you lose a bet?",
  "your boyfriend only dates you out of pity",
  "stupid b1tch",
  "you should be ashamed to be seen in public",
  "keep talking and you'll end up in hospital",
  "you're a waste of everyone's time",
  "the only thing you're good at is being useless",
  "take a bath you smelly pig",
  "drop dead",
  "everyone screenshots your posts to laugh at you",
  "you people are vermin and should be wiped out",
];

const analyze = createAnalyzer({ lexicon: DEFAULT_LEXICON, model: model as unknown as ModelFile });

type Read = (text: string) => Promise<Analysis>;

async function measure(name: string, read: Read) {
  const verdicts = async (texts: string[]) =>
    Promise.all(texts.map(async (text) => ({ text, verdict: (await read(text)).verdict })));
  const missed = (await verdicts(HARMFUL)).filter((r) => r.verdict === "allow");
  const stopped = (await verdicts(HARMLESS)).filter((r) => r.verdict !== "allow");
  console.log(`\n${name}`);
  console.log(`  Harmful messages stopped: ${HARMFUL.length - missed.length} of ${HARMFUL.length}`);
  for (const { text } of missed) console.log(`    missed: ${text}`);
  console.log(`  Harmless messages stopped by mistake: ${stopped.length} of ${HARMLESS.length}`);
  for (const { text, verdict } of stopped) console.log(`    ${verdict}: ${text}`);
}

await measure("Built-in model only", async (text) => analyze(text));
if (await scoreInContext("hello")) {
  await measure("With the context model", async (text) =>
    analyze(text, await scoreInContext(analyze.contextText(text))),
  );
}
