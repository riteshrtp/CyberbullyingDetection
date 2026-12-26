# Moderation

The engine gives each message a score from 0 to 100, with reasons. By default 50 or more is held for a person and 85 or more is blocked. Administrators can change both. The score is a ranking, not a probability.

## How it reads a message

1. **Undo disguises.** `l0$er`, `k*ll`, `k i l l`, `stuuupid` and look-alike letters from other alphabets become ordinary words. Only words the engine knows are recovered, so "5pm" stays "5pm".
2. **Look for evidence.**
   - _Rules_ find phrases aimed at someone: threats, encouraging self-harm, hate, insults, exclusion.
   - _Words_ come from a list administrators edit. A word counts for more next to "you" or a mention.
   - _A language model_ reads the whole sentence.
3. **Consider context.** Quoting ("he called me a loser"), affection, games and "you are not stupid" lower the score.
4. **Combine.** Independent signals add up.

Two limits are deliberate. The language model can hold a message but never block one without evidence from rules or words. And someone writing about their own distress is offered support, not punished.

## The language models

|       | Context model                          | Built-in model          |
| ----- | -------------------------------------- | ----------------------- |
| What  | `toxic-bert`, a 110 MB sentence model  | Word-weight model, 1 MB |
| Where | Downloaded by `npm run model:download` | In the repository       |
| Used  | Whenever it is present                 | Otherwise               |

Both run on the server. Messages are never sent to another company.

The context model is [unitary/toxic-bert](https://huggingface.co/unitary/toxic-bert) (Apache 2.0) in the [Xenova ONNX conversion](https://huggingface.co/Xenova/toxic-bert), pinned to one revision and checked by checksum. Both models were trained on the [Jigsaw Toxic Comment Classification](https://www.kaggle.com/c/jigsaw-toxic-comment-classification-challenge) data, whose comments come from Wikipedia (CC BY-SA 3.0).

## How well it works

**It misses about half of indirect cruelty.** Keep reporting easy and moderators active.

_100 short messages written for this test and not used for tuning_ (`npm run model:evaluate`). The harmful ones lean towards cruelty without rude words. The set is small, so read these as rough:

|                             | Harmful stopped | Harmless stopped by mistake |
| --------------------------- | --------------- | --------------------------- |
| Original 2017 filter        | 2 of 40         | 4 of 60                     |
| Built-in model              | 12 of 40        | 2 of 60                     |
| **Context model (default)** | **22 of 40**    | **7 of 60**                 |

One of the two sets of messages behind this table also informed the choice to add the context model, which flatters that row a little.

_4,500 labelled Wikipedia comments of up to 300 characters:_

|                             | Harmful stopped | Clean stopped by mistake |
| --------------------------- | --------------- | ------------------------ |
| Original 2017 filter        | 62.9%           | 63.1%                    |
| Built-in model              | 62.2%           | 3.9%                     |
| **Context model (default)** | **70.1%**       | **5.2%**                 |

"Stopped" means held or blocked. The original filter blocked any word containing a digit or symbol, which is why it did no better than chance. Both models learned from comments in the same collection, though not these ones, so expect less on other kinds of text.

## Known limits

- **English only.** Other languages mostly pass unread.
- **No memory.** Each message is read alone, so a slow campaign of mild ones is not noticed.
- **No sarcasm or shared history.** "Nice hair, did you lose a bet?" passes.
- **Photos are not analysed.** They can be reported.
- **Bias.** Models trained on this data can treat reclaimed slurs or some dialects as abuse. Identity words are kept out of the built-in model and tests check phrases such as "I am gay and proud", but bias remains. Watch the appeals that are upheld.
- **The hint while typing can help someone find a wording that passes.** It was kept because it also makes people reconsider.

## Changing it

- **A word or phrase:** Moderation → Words. It takes effect at once.
- **A pattern:** `src/moderation/rules.ts`, with examples in `tests/unit/moderation-cases.ts`.
- **The built-in model:** download the Jigsaw CSV files, then `npm run model:train -- <folder>`. It takes about five minutes.

If a miss from `scripts/evaluate.ts` leads to a new rule, replace that message with a new one. Otherwise the numbers above stop meaning anything.
