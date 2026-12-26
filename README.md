# Kindred

A small social network for friends and family that reads each message before it is posted, and steps in when it would hurt someone.

It began as a college project in Java, JSP and MySQL. This is a complete rewrite: same idea, new code. See [docs/HISTORY.md](docs/HISTORY.md) for what changed and why.

## What it does

**For everyone**

- Posts and photos shared with everyone, friends, family or nobody, plus comments, likes, shares and @mentions
- Friend requests, private Friends and Family circles, walls, profiles, blocking and activity
- A hint while you type if a message could hurt, and the exact words and reasons if one is stopped
- One appeal to a person for every automatic decision

**For the person on the receiving end**

- Clear abuse never arrives, and they are not told about it
- Borderline messages on their wall stay folded until they choose to read, accept, decline or report them
- Possible threats go to moderators, not to them

**For moderators and administrators**

- A queue that puts threats and self-harm first, with reports and appeals in context
- An overview, a word list, adjustable sensitivity, roles, suspension and a log of every decision

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. There is no database to install.

```bash
npm install
npm run setup     # creates the database, downloads the language model (110 MB), adds demo people
npm run dev       # http://localhost:3000
```

Sign in as `maya`, `arun`, `lena`, `tomas`, `moderator` or `admin_demo`. The password for all of them is `kindred-demo`.

Everything lives in `.data/`. Delete `.data/kindred.db*` and run `npm run db:seed` to start over.

## Put it online

```bash
cp .env.example .env       # set ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL and SMTP_URL
docker compose up --build
```

The first administrator is created from those settings. Demo accounts are never added in production. Read [docs/OPERATIONS.md](docs/OPERATIONS.md) before inviting real people.

## Commands

| Command                          | What it does                                      |
| -------------------------------- | ------------------------------------------------- |
| `npm run dev`                    | Development server                                |
| `npm run build`, `npm start`     | Production build and server                       |
| `npm run lint`, `npm run format` | Check or fix style with Biome                     |
| `npm run typecheck`              | TypeScript                                        |
| `npm test`                       | Unit and service tests                            |
| `npm run test:e2e`               | Browser tests; needs a build and Google Chrome    |
| `npm run db:generate`            | Create a migration after editing the schema       |
| `npm run model:evaluate`         | Measure detection on messages it was not tuned on |

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Drizzle ORM on SQLite (or hosted libSQL), ONNX Runtime, Vitest and Playwright.

## More

- [Architecture](docs/ARCHITECTURE.md): how the code is organised and the rules it keeps
- [Moderation](docs/MODERATION.md): how messages are read, how well it works, and where it fails
- [Operations](docs/OPERATIONS.md): settings, backups, security and what to check before launch
- [History](docs/HISTORY.md): the original project and how it maps to this one
