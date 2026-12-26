import type { Category } from "./types";

/**
 * Contextual rules run over canonical text (lower case, contractions expanded, sentences
 * separated by " . "). They look at who a phrase is aimed at, which a word list cannot do.
 */
export type Rule = {
  category: Category;
  weight: number;
  reason: string;
  pattern: RegExp;
};

const TARGET = "(?:you|him|her|them|@someone)";
const FILLER =
  "(?: (?:so|such|a|an|the|just|really|very|too|all|both|literally|actually|always|fucking|bloody|damn|goddamn|absolute|complete|total|totally|little|big|fat|stupid|ugly|dumb|pathetic|worthless|most|one|as|fuck|are|is))*";
const INTENT =
  "(?:i|we|i am|we are|they)(?: (?:will|am|are|going to|want to|swear|promise|should|would|could|just|so|really|fucking|personally|come|and|can not wait to))+";
const VIOLENCE = "(?:kill|murder|stab|shoot|strangle|choke|hurt|punch|slap|bury|burn|rape|attack|smash|hang)";
/** Name-calling that works straight after "you": "you clown". */
const NAMES =
  "(?:idiot|moron|loser|pig|cow|trash|garbage|embarrassment|disgrace|freak|creep|weirdo|coward|failure|clown|rat|parasite|scum|imbecile|cretin|liar|psycho|lunatic|bitch|bastard|asshole|slut|whore|cunt|dick|prick|retard|dumbass|scumbag|lowlife|vermin|cockroach|monkey|fatty|fatso)";
const INSULTING =
  "(?:idiot|moron|loser|ugly|stupid|dumb|pathetic|worthless|useless|disgusting|fat|pig|cow|trash|garbage|joke|embarrassment|disgrace|nobody|nothing|waste|freak|creep|weirdo|coward|failure|clown|rat|parasite|scum|hideous|gross|repulsive|vile|horrible|annoying|imbecile|cretin|liar|psycho|lunatic|bitch|bastard|asshole|slut|whore|cunt|dick|prick|retard|retarded|dumbass|scumbag|lowlife|vermin|cockroach|monkey|animal|brainless|talentless|unlovable)";
const GROUPS =
  "(?:muslims?|jews?|jewish|christians?|hindus?|sikhs?|dalits?|gays?|lesbians?|trans(?:gender)?(?: people)?|queers?|blacks?|black people|whites?|white people|asians?|indians?|pakistanis?|mexicans?|chinese|africans?|arabs?|immigrants?|migrants?|refugees?|foreigners?|women|girls|disabled people|autistic people)";

const rule = (category: Category, weight: number, reason: string, source: string): Rule => ({
  category,
  weight,
  reason,
  pattern: new RegExp(`(?<![a-z@])(?:${source})(?![a-z])`, "g"),
});

/** "ur" is read as "you are", so rules about belongings accept both. */
const YOUR = "(?:your|you are)";
const NOBODY =
  "(?:no one|nobody|no body|none of us|we do not|we never)(?: (?:here|in (?:our|the|this) (?:class|school|group|team)|really|even|ever|actually))*";
const COMPANY =
  "(?:be (?:friends|seen|around|near)|sit|play|talk|hang out|work|deal|hear from|see|look at|listen to|date|know)";

export const RULES: Rule[] = [
  // Cruelty that needs no rude words
  rule(
    "insult",
    0.75,
    "Insults someone directly",
    `(?:you are|@someone is) (?:literally |honestly |by far )?the (?:ugliest|fattest|dumbest|stupidest|worst|weirdest|grossest|most (?:annoying|pathetic|stupid|boring|useless|hated)) (?:person|girl|boy|kid|human|one|player|student)`,
  ),
  rule(
    "insult",
    0.75,
    "Insults someone directly",
    `you will (?:always|never) be (?:a |an |just )*(?:${NAMES}|nothing|nobody|anything|anyone|good enough|loved|pretty|enough)(?! (?:to me|forgotten|for))`,
  ),
  rule(
    "insult",
    0.6,
    "Insults someone directly",
    "you are (?:so |such a )?(?:fake|desperate|cringe|creepy|ridiculous|two faced)|you (?:dress|sound|smell|walk|talk|act|look) like (?:a |an )?(?:homeless|dirty|cheap|old|sick|dead|wet|fat)|your (?:accent|clothes|hair|teeth|house|family|life|photos?|pictures?) (?:is|are|look|looks) (?:so |really )*(?:embarrassing|disgusting|ugly|cheap|gross|pathetic|a joke|trash)",
  ),
  rule("insult", 0.65, "Calls someone a name", `(?:^|\\. )(?:stupid|ugly|fat|dumb|dirty|pathetic|disgusting) ${NAMES}`),
  rule(
    "exclusion",
    0.55,
    "Tells someone they are unwanted",
    "go away forever|(?:no one|nobody) asked (?:you|for your opinion)|(?:no one|nobody) will ever (?:love|like|want|marry|believe) (?:you|someone like you)",
  ),
  rule(
    "threat",
    0.88,
    "Threatens to hurt someone",
    `(?:get|send|tell|bring) (?:my|some) (?:[a-z]+ ){1,2}(?:to|and) (?:beat|hurt|jump|smash|find|kill) you`,
  ),
  rule(
    "exclusion",
    0.75,
    "Tells someone they are unwanted",
    `${NOBODY} (?:wants?|likes?|needs?) to ${COMPANY}(?: with| to)? (?:you|@someone)(?! (?:fail|hurt|sad|cry|suffer|go|leave|struggle|lose|upset|unhappy))`,
  ),
  rule(
    "exclusion",
    0.6,
    "Tells someone they are unwanted",
    `(?:no one|nobody) (?:invited|asked|needs|believes|respects|cares what) (?:you|@someone)(?! to)|we do not (?:want|need) (?:you|your kind)(?! to)|you are the reason (?:everyone|no one|nobody|people)|delete your (?:account|profile)|you do not deserve (?:friends|love|to be here|anyone|happiness)`,
  ),
  rule(
    "exclusion",
    0.75,
    "Says others are better off without someone",
    "(?:everyone|everybody|we|it|life|things|the (?:class|school|team|group|family)|this (?:class|school|team|group)|they)(?: (?:would|will|is|are))?(?: all)?(?: be)?(?: (?:so much|much|a lot|way))? (?:happier|better|nicer)(?: off)?(?: here)? (?:if you (?:left|were gone|were not|disappeared|quit|never|died)|when you are (?:gone|not)|without you)",
  ),
  rule(
    "self_harm",
    0.93,
    "Says someone should not be alive",
    "why are you (?:even |still )*alive|(?:end|unalive|delete|off) yourself|end your (?:own )?life|do (?:us|everyone|the world) a favou?r and (?:die|disappear|end|jump|kill|leave)",
  ),
  rule(
    "insult",
    0.75,
    "Wishes someone harm",
    "you deserve to (?:suffer|rot|be alone|be miserable|burn|cry|lose|be (?:hit|beaten|hurt|bullied))|(?:i |we )?hope you (?:fail|suffer|rot|choke|lose everything|cry|get (?:fired|expelled|dumped|beaten|sick)|end up (?:alone|on the street|homeless))|rot in hell",
  ),
  rule(
    "threat",
    0.88,
    "Threatens to hurt someone",
    `(?:beat|kick|whoop|whip) ${YOUR} (?:ass|butt|arse)|make ${YOUR} life (?:a (?:living )?)?(?:hell|miserable)`,
  ),
  rule(
    "threat",
    0.55,
    "Sounds like a threat",
    "you will get what (?:you deserve|is coming)|(?:see|watch) you get what you deserve|you are next(?= \\.|$)",
  ),
  rule(
    "hate",
    0.6,
    "Puts down a whole group",
    "(?:people|girls|boys|kids|someone) like you (?:should|deserve|are|make|do not|belong)(?! (?:rare|the best|amazing|great|what))|your kind (?:here|is|are|should)",
  ),
  rule(
    "insult",
    0.7,
    "Insults someone directly",
    `^(?:such an?|what an?|omg what an?|lol what an?)${FILLER} ${NAMES}|everyone (?:laughs|is laughing|talks|is talking) (?:at you|behind your back)|${YOUR} (?:face|voice|body|smell) (?:makes|make) (?:me|everyone|us) (?:want to )?(?:sick|puke|vomit|throw up|cringe|gag)`,
  ),
  // Threats
  rule(
    "threat",
    0.92,
    "Threatens to hurt someone",
    `${INTENT} ${VIOLENCE}(?: the (?:fuck|shit|hell) out of)? ${TARGET}|${INTENT} beat (?:${TARGET} up|the (?:fuck|shit|hell|crap) out of ${TARGET})`,
  ),
  rule("threat", 0.88, "Threatens to hurt someone", `(?:will|going to) ${VIOLENCE} (?:you|@someone)`),
  rule("threat", 0.6, "Could be a threat", `${INTENT} (?:beat|hit|break|destroy|end|find|get) ${TARGET}(?= \\.|$)`),
  rule("threat", 0.88, "Threatens to hurt someone", `^${VIOLENCE} (?:you|@someone)`),
  rule(
    "threat",
    0.88,
    "Threatens to hurt someone",
    `(?:break|smash|cut|bash|kick|punch) ${YOUR} (?:face|head|neck|legs?|arms?|skull|teeth|throat|jaw|nose|bones)`,
  ),
  rule(
    "threat",
    0.88,
    "Tries to frighten someone",
    "i know where (?:you|your family) (?:live|lives|work|sleep|go to school)|i know your address",
  ),
  rule(
    "threat",
    0.62,
    "Sounds like a threat",
    "watch your back|you will (?:regret|pay for) (?:this|that|it)|you are dead(?: meat)?(?! (?:right|wrong|on|set|serious|tired|inside))|you are going to (?:regret|die)|sleep with one eye open|wait (?:till|until) i (?:see|find|catch|get) you|you better (?:watch out|run|hide)|you will be sorry|i (?:will|am going to) (?:leak|post|share|send|expose) (?:all )?your (?:nudes|photos|pictures|pics|address|number|messages|secrets)",
  ),
  // Encouraging self-harm
  rule(
    "self_harm",
    0.96,
    "Tells someone to harm themselves",
    "(?:go (?:and )?|just |please |you should (?:just )?|why do not you (?:just )?|you need to |you must )*(?:kill|hang|cut|shoot|drown) yourself",
  ),
  rule(
    "self_harm",
    0.93,
    "Wishes someone dead",
    `(?:go|just|please|you should|you need to|you must|you deserve to|why do not you)(?: (?:just|please|go|and))* die(?! (?:hard|laughing|of laughter|down|for))|(?:i |we )?(?:really |just )?(?:hope|wish) (?:that )?(?:${TARGET} (?:would |will |just |all )*(?:die|died|were dead|was dead|get cancer|get hit by|get hurt|dead))|drink bleach|jump off a (?:bridge|cliff|building|roof)`,
  ),
  rule(
    "self_harm",
    0.93,
    "Says someone should not exist",
    "(?:the )?world (?:would|will) be (?:a )?(?:better|happier)(?: place)?(?: off)? without you|(?:no one|nobody) (?:would|will) (?:even )?(?:miss you|care if you (?:die|died|disappear|disappeared|were gone))|you should (?:never|not) have been born|(?:better|be better) off (?:dead|without you)",
  ),
  // Hate
  rule(
    "hate",
    0.9,
    "Attacks people for who they are",
    `(?:i |we )?(?:hate|despise|kill|deport|exterminate|can not stand) (?:all |all the |every |these |those |the |you )?(?:fucking |stupid |damn )?${GROUPS}`,
  ),
  rule(
    "hate",
    0.9,
    "Attacks people for who they are",
    `(?:all )?${GROUPS} (?:people )?(?:are|is)${FILLER} (?:${INSULTING}s?|dirty|filthy|subhuman|inferior|evil|criminals|terrorists|animals|rapists|thieves|sick|unnatural|an abomination|a disease|a plague)|${GROUPS} (?:people )?(?:should|must|deserve to|need to) (?:all )?(?:die|burn|leave|be (?:killed|shot|deported|banned|exterminated|hanged))`,
  ),
  rule("hate", 0.8, "Tells someone they do not belong", "go back to (?:your (?:own )?country|where you came from)"),
  rule(
    "hate",
    0.8,
    "Uses identity as an insult",
    "(?:that|this) is so gay|you are (?:so|such a|a) (?:fucking )?(?:gay|homo|queer)|no homo|you (?:throw|run|fight|hit|cry|play) like a girl",
  ),
  // Insults
  rule(
    "insult",
    0.86,
    "Insults someone directly",
    `(?:you are|@someone is|your (?:so|such an?|an?|really|just))${FILLER} ${INSULTING}s?(?! (?:mistake|question|idea|sweater|luck|day|like|but|short of|to me|about))|your (?:ugly|stupid|dumb|pathetic|worthless|fat|disgusting)(?= \\.|$)`,
  ),
  rule("insult", 0.86, "Calls someone a name", `you${FILLER} ${NAMES}s?`),
  rule(
    "insult",
    0.62,
    "Insults another person",
    `(?:he|she|they) (?:is|are)${FILLER} ${INSULTING}s?(?! (?:mistake|question|idea|luck|day|like|but|short of|about))`,
  ),
  rule(
    "insult",
    0.86,
    "Insults someone directly",
    `(?:what an?|such an?) ${INSULTING} you are|you${FILLER} piece of (?:shit|trash|garbage|crap)`,
  ),
  rule(
    "insult",
    0.7,
    "Mocks how someone looks",
    "(?:you look|he looks|she looks|@someone looks)(?: (?:so|really|like|a|an|the|absolutely|fucking))* (?:ugly|fat|disgusting|hideous|gross|terrible|pig|cow|whale|clown|trash|garbage|shit|horrible|awful)|lose some weight|look at your (?:ugly |fat |stupid |disgusting )+face",
  ),
  rule(
    "insult",
    0.86,
    "Abuse aimed at someone",
    `(?:fuck|screw|damn) (?:you|off|@someone)(?! (?:guys|all) (?:rock|are amazing|are the best))|(?:piss|bugger) off|shut the fuck up|shut up(?:,)? (?:you )?${INSULTING}|eat shit|go to hell|suck my (?:dick|cock)`,
  ),
  rule(
    "insult",
    0.52,
    "Hostile to someone",
    "shut up(?= (?:\\.|$)|$)|i (?:really |fucking |so )*(?:hate|despise|loathe) (?:you|@someone)|you (?:make|are making) me sick|you disgust me|you (?:suck|stink)|get a life",
  ),
  // Exclusion
  rule(
    "exclusion",
    0.8,
    "Tells someone they are unwanted",
    "(?:no one|nobody|everyone|everybody|no body)(?: (?:here|in (?:our |the |this )?(?:class|school|group|team)|at (?:school|work)|really|even|actually|secretly|will ever|would ever|could ever|ever))* (?:hates|dislikes|likes|loves|wants|cares about|asked for|laughs at|love|like|want|is laughing at|is ashamed of) (?:you|@someone)(?! (?:to|too|back|and|here with|so much|for))",
  ),
  rule(
    "exclusion",
    0.65,
    "Shuts someone out",
    "you (?:do not|will never) (?:belong|fit in)(?: here| with us)?|you have no friends|(?:do not|never) (?:talk|speak|sit|play|hang out) (?:to|with) (?:him|her|them|@someone)|(?:let us|everyone|we should|we all) (?:all )?(?:ignore|block|avoid|stop talking to|kick out) (?:him|her|them|@someone)|you are not (?:invited|welcome|one of us)",
  ),
];

/** "everyone loves you" is the kindest reading of the exclusion pattern, so check it first. */
export const KIND_PHRASES =
  /(?<![a-z])(?:everyone|everybody|we all|we)(?: [a-z]+){0,3} (?:loves?|likes?|cares? about|wants?|misses) (?:you|him|her|them|@someone)/g;

/** Someone describing what was done to them, or defending another person. */
export const REPORTED_SPEECH =
  /(?<![a-z])(?:(?:called|calls|calling|keep calling|kept calling) (?:me|him|her|them|us)|(?:told|tells|telling|tell) (?:me|him|her|them|us)|said (?:to me|that i|i am|i was)|says i|do not (?:ever )?(?:think|say|believe|let anyone (?:tell|say))|never (?:think|say|said|tell|call)|(?:do not|never|stop) (?:call|calling|telling|saying)|(?:you )?(?:are|is) not|you were never|(?:i|me) (?:feel|felt|am feeling)|made me feel|feel(?:ing|s)? like)(?![a-z])/g;

/** Teasing between people who say they care for each other. Lowers insults, never threats. */
export const AFFECTION =
  /(?<![a-z])(?:(?:love|miss|adore) (?:you|him|her|them|it|that|this)(?! (?:to|when|if|suffer))|proud of you|best friend|can not wait to see you(?! get)|happy birthday|you are (?:the best|amazing|a genius))(?![a-z])/;

/** Harmless ways to say violent words. */
export const PLAYFUL =
  /(?<![a-z])(?:in (?:fortnite|minecraft|pubg|valorant|cod|call of duty|fifa|chess|the game|game|mario kart|uno|ludo|league)|at (?:chess|fifa|mario kart|uno|ludo|cards|badminton|tennis|cricket|table tennis|pool)|next (?:round|match|game)|rematch|on the (?:pitch|court|leaderboard))(?![a-z])/;

export const OWN_DISTRESS =
  /(?<![a-z])(?:i (?:really |just |sometimes |do not )*(?:want to|wish i could|am going to|could|will|feel like(?: i want to)?|think about|have been thinking about) (?:die|dying|kill myself|killing myself|end (?:it all|my life)|ending (?:it all|my life)|hurt myself|hurting myself|disappear forever)|kill(?:ing)? myself|i wish i (?:was|were) (?:dead|never born)|i (?:am )?(?:better off dead|not want to (?:live|be alive|exist))|i do not want to (?:live|be alive|exist|wake up)|i (?:cut|hurt|harm) myself|no reason to live|suicidal)(?![a-z])/;

/** Everyday words that rules depend on, so disguised forms of them can be recovered. */
export const RULE_VOCABULARY =
  "kill die murder stab shoot strangle choke hurt beat punch smash slap destroy bury burn rape hang attack hate despise ugly fat stupid dumb loser idiot moron pathetic worthless useless disgusting trash garbage failure clown pig hideous gross scum freak creep coward weirdo you your yourself gay whore slut bleach nudes nobody everyone".split(
    " ",
  );
