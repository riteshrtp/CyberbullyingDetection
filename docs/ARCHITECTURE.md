# Architecture

One Next.js application. Pages are rendered on the server, and changes go through server actions, so there is no separate API to keep in step.

```
src/
  app/            Pages and routes
    (auth)/       Sign in, register, reset password
    (app)/        Everything behind sign-in, including admin/
    api/check     Reads a draft and returns its analysis; stores nothing
    media/[id]    Photos, after checking who is asking
  components/     Interface
  moderation/     The engine: plain functions, no database, no framework
  server/         Database, sessions and business rules
    actions/      What forms and buttons call: validates input, then calls server/
    db/schema.ts  All tables
  proxy.ts        Security headers
drizzle/          Database migrations, applied when the server starts
scripts/          Setup, demo data, model training and evaluation
tests/            unit/ for the engine and services, e2e/ for the browser
```

## Rules the code keeps

- **One definition of who can see a post.** `visibleTo` in `server/visibility.ts`. Feeds, photos, comments, likes, shares and mentions all go through it.
- **One way to publish.** `createPost` and `createComment` always run the engine. Hints shown while typing are only hints.
- **Permissions are checked in `server/`,** not only in the page. Services take the signed-in person as their first argument.
- **People see their own mistakes, not ours.** `UserError` messages are shown as written. Anything else is logged and replaced with a general message.

## What happens to a message

| Engine says | On your own wall or in a comment | On a friend's wall                                     |
| ----------- | -------------------------------- | ------------------------------------------------------ |
| Allow       | Published                        | Published                                              |
| Review      | Held for a moderator             | The friend decides; possible threats go to a moderator |
| Block       | Not published, author can appeal | Not published, friend is not told                      |

Each stopped or reported message becomes a row in `cases`, with a copy of the text, the reasons, the decision and who made it. The copy survives if the author deletes the post, so evidence does not disappear.

- Accepting a message on your wall publishes it to you and its author only.
- An automatic decision can be appealed once. A moderator's decision is final.
- Moderators cannot decide on their own messages.
- Authors are not told about reports that led to nothing, and never who reported them.

## Friends and circles

A friendship is two rows, one from each side, because each person chooses their own circle for the other. "Family" posts reach the people their author put in Family.
