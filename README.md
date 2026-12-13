# Bloom

[![CI](https://github.com/ashirk94/Bloom/actions/workflows/ci.yml/badge.svg)](https://github.com/ashirk94/Bloom/actions/workflows/ci.yml)

**A full-stack social app that helps people make friends nearby, matched on what they care about most.**

People rank their interests and values, Bloom suggests compatible people within 50 miles, and once a friend request is accepted they can chat in real time.

`TypeScript` · `React` · `Node.js` · `Express` · `MongoDB` · `Socket.IO` · `Vitest` · `Playwright` · `GitHub Actions`

![Find friends: suggested people with a match percentage and shared interests](docs/screenshots/find-friends.png)

| Real-time chat | On a phone |
| --- | --- |
| ![A conversation on desktop](docs/screenshots/chat.png) | <img src="docs/screenshots/chat-phone.png" alt="A conversation on a phone" width="240"> |

## What it does

- **Matching:** scores people on ranked interests and values, and shows *why* they were suggested
- **Friend requests:** chat stays locked until both people agree
- **Real-time chat:** unread counts, browser notifications, and every open tab stays in sync
- **Reporting and moderation:** admins see only the messages attached to an open report, never whole inboxes
- **Privacy controls:** remove your location, or delete your account and all of its data
- **Responsive, accessible design:** one small design system, keyboard support and labelled controls

## Engineering highlights

**One set of types for both sides.** The server's responses and the React app's expectations come from the same file, [`shared/types.ts`](shared/types.ts), including the Socket.IO events. Renaming a field on one side is a compile error on the other.

**A matching algorithm that is easy to test.** [`utilities/matching.ts`](utilities/matching.ts) is made of pure functions with no database or network, so its rules are covered by fast unit tests. [How it works](#how-matching-works)

**About 30× faster matching at 50,000 users.** The search used to load every user and measure distances in JavaScript, which also blocked every other request. A geospatial index now finds the people nearby first. Median response time of `GET /api/matches` on my computer, measured with [`npm run benchmark`](scripts/benchmark.ts):

| Users | Before | After |
| ---: | ---: | ---: |
| 1,000 | 35 ms | 7 ms |
| 10,000 | 297 ms | 16 ms |
| 50,000 | 1,455 ms | 46 ms |

**Tested at every level.** More than 240 tests cover over 95% of the code, and API tests run against a real MongoDB instead of mocks. [More about testing](#testing)

**Security on the server, not only in the UI.**
- Passwords are hashed with bcrypt, and failed logins don't reveal which emails have accounts, by message or by timing
- Sessions use HTTP-only cookies, with same-origin checks on requests that change data and on WebSocket connections
- A Content Security Policy, rate limits on sign-in, sign-up and messages, and uploads checked by their actual bytes
- Message senders come from the session, never from the browser

**Privacy built into the data flow.** [`utilities/serialize.ts`](utilities/serialize.ts) decides exactly which fields leave the server. Other users never receive an email address or coordinates, and distances are rounded up to 5 miles.

**Least-privilege moderation.** A report stores the ids of up to 50 recent messages between two people. Admin routes can only read or delete messages on that list, and resolving the report empties it. See [`models/Report.ts`](models/Report.ts).

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React app]
    end
    subgraph Server[Node.js server]
        API[Express JSON API]
        WS[Socket.IO chat]
        Logic[Matching, validation,<br/>messaging, moderation]
    end
    DB[(MongoDB<br/>users, messages,<br/>reports, sessions)]

    UI -- "HTTP /api" --> API
    UI <-- WebSocket --> WS
    API --> Logic
    WS --> Logic
    Logic --> DB
```

The app is a single deployable service: one Node.js process serves the API, the WebSocket connections and the built React app. HTTP requests and sockets share the same login session.

### Design decisions

| Decision | Why | Trade-off |
| --- | --- | --- |
| One service instead of several | Simple to run, deploy and debug at this size | Parts can't be scaled separately |
| Server-side sessions instead of JWTs | Signing out or deleting an account takes effect immediately | A database lookup on each request |
| One document per message | Stored once, and can be indexed and paged. An earlier version copied messages into both user documents, which grew without limit | Conversations are assembled with queries |
| MongoDB finds who is nearby, application code scores them | Fast, and the rules stay clear and testable | Everyone within 50 miles is still scored on each search |

### Scaling it

Bloom is designed for a small community on one server. These are the known limits and what I would change, in order:

1. **Combine the conversation list queries.** It currently runs two queries per friend; one aggregation can replace them.
2. **Move pictures to object storage** with a CDN, instead of keeping them in MongoDB.
3. **Run several servers.** Sessions are already shared through MongoDB. Socket.IO would need its Redis adapter and sticky sessions, and the rate limits a shared store.
4. **Precompute matches for crowded cities.** Scoring everyone within 50 miles on each visit stops being cheap when that is tens of thousands of people.

## How matching works

Each person ranks up to five interests and five values. First place is worth 5 points and fifth place 1 point. For everything two people share, their points are multiplied:

| Shared interest | Your rank | Their rank | Points |
| --- | --- | --- | --- |
| Hiking | 1st (5) | 1st (5) | 25 |
| Art | 2nd (4) | 5th (1) | 4 |

The total is divided by the best possible score (55) and averaged equally between interests and values to give the match percentage. So a shared passion counts far more than a shared afterthought. Distance then adds a small boost to the order, which puts the closer of two equally compatible people first.

## Run it yourself

You need Node.js 22.18 or newer and a MongoDB database (local or Atlas).

```bash
git clone https://github.com/ashirk94/Bloom.git
cd Bloom
npm install
```

Create a `.env` file in the project folder:

```
DB_STRING=mongodb://127.0.0.1:27017/bloom
SESSION_SECRET=a-long-random-string
# optional: suggest people regardless of distance, handy with few accounts
DEMO_MODE=true
```

Then start it and open http://localhost:5173:

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | API on port 3000 and the React app on port 5173, both reloading as you edit |
| `npm test` | Unit, API and component tests |
| `npm run test:coverage` | The same, with a coverage report |
| `npm run test:e2e` | Browser tests (first run `npx playwright install chromium`) |
| `npm run benchmark` | Measures matching with up to 50,000 users |
| `npm run typecheck` | Type-checks the server and the client |
| `npm run build` then `npm start` | Production build, served from one port |

Node.js runs the server's TypeScript directly, so the server has no build step.

## Testing

| Level | What it checks | Tools |
| --- | --- | --- |
| Unit | Matching, validation, rate limits and other rules on their own | Vitest |
| API | The real Express app, sessions, Socket.IO and a temporary MongoDB together, including who may *not* do something | Vitest, Supertest |
| Components | Pages used the way a person would, with a simulated server | React Testing Library |
| End to end | Whole journeys with several people in real browsers, and phone layouts | Playwright |

GitHub Actions runs the type checks, all of these tests and the production build on every push and pull request, and fails if coverage drops below 95% of lines. The tests never use your own database; the first run downloads a temporary MongoDB.

## Project layout

```
app.ts           Express app, sessions and live chat
server.ts        starts it
routes/          the JSON API
utilities/       matching, messaging, validation, security helpers
models/          Mongoose models: User, Message, Report
shared/          types used by both the server and the React app
config/          database, login and the interest/value options
tests/           unit and API tests (component tests sit next to the pages)
e2e/             browser tests
scripts/         benchmark and data migration
client/src/
  pages/         one component per page
  components/    pieces shared between pages
  context/       who is signed in, live chat, confirm dialogs
  styles/        base.css is the design system; the rest builds on it
```

<details>
<summary>Upgrading a database from before the React version</summary>

Older accounts store interests, friend requests and messages in a different shape. Preview the conversion, then apply it:

```bash
npm run migrate
npm run migrate -- --apply
```

It only adds the new fields and never deletes the old ones.

</details>

## Credits

Built by [Alan Shirk](https://github.com/ashirk94). Logo, artwork and original UI/UX design by [Sarah Martin](https://www.sarahmartinart.com/).

## License

Copyright © 2026 Alan Shirk. All rights reserved.

This software is proprietary. See the [LICENSE](LICENSE) file for details.
