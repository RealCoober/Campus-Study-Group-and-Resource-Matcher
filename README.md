# Campus Study Group and Resource Matcher

CPAN 359 – Group 3 (Daniel Aguilar, Denzel Mbaki, Mohamud Mahamed, Khant Ti Kyi)

A web app that helps post-secondary students find classmates, form study groups and share resources.

## Sprint 2 scope

| ID   | User story | Where |
|------|------------|-------|
| US1  | Create an account | `/register` |
| US2  | Log in / log out | `/login` |
| US3a | Add and remove current courses | `/profile` |
| US3b | Set weekly availability | `/profile` |
| US5  | Create a study group (creator = owner + first member) | `/groups/new` |
| US6  | Join a study group | `/groups`, `/groups/:id` |
| US4a | Search study groups by course code or name | `/groups?q=` |

Planned for Sprint 3: matching/recommendations (US9a, US9c), resource upload/download (US7, US8), and more.

## Tech stack

- Node.js 22.13+ (LTS recommended) with Express 5
- EJS server-rendered views
- SQLite via Node's built-in `node:sqlite` (no database install needed)
- Passwords hashed with bcrypt (`bcryptjs`), sessions with `express-session`

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The database file `data.db` is created automatically on first run (delete it to reset).

## Project structure

```
src/
  server.js            app setup
  db.js                database schema
  middleware/          login check
  routes/auth.js       US1, US2 (user management)
  routes/profile.js    US3a, US3b (user management)
  routes/groups.js     US5, US6, US4a (study group management)
views/                 EJS pages (user interface)
public/styles.css      styling
```