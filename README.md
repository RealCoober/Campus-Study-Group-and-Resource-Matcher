# Campus Study Group and Resource Matcher

CPAN 359 – Group 3 (Daniel Aguilar, Denzel Mbaki, Mohamud Mahamed, Khant Ti Kyi)

A web app that helps post-secondary students find classmates, form study groups and share resources.

## Features

| Area | What students can do | User stories |
|------|----------------------|--------------|
| Accounts | Sign up, log in, log out | US1, US2, US13 |
| Profile | Courses, weekly availability, interests and study preferences | US3a, US3b, US3c |
| Matching | Ranked group and classmate recommendations with reasons, join from the list | US9a, US9b, US9c, US9d |
| Study groups | Create, view, join, leave, edit, delete, invite classmates | US5, US6, US12, US14, US16, US17 |
| Resources | Upload (10 MB max), download, share with a group, remove own files | US7, US8 |
| Search | Groups by course or name, resources by keyword, classmates by name or course, course filters | US4a, US4b, US4c, US19 |
| Dashboard | Groups, invitations, top matches and recent resources on one page | US11 |
| Admin | Search users, deactivate/reactivate accounts, remove resources | US10a, US10b, US10c |

## Requirements

- [Node.js](https://nodejs.org) 22.13 or newer (LTS recommended)
- [Git](https://git-scm.com)

No database server is needed: the app uses SQLite, which is built into Node.

## Run locally

```bash
npm install
npm run seed      # optional: loads sample students, groups and files (erases existing data)
npm run dev
```

Open http://localhost:3000.

Sample accounts after `npm run seed` (password `password123` for all):

- Students: `student1@campus.ca` to `student5@campus.ca` (Student One to Student Five)
- Administrator: `admin@campus.ca` (Admin User)

To make any registered account an administrator:

```bash
npm run make-admin -- someone@school.ca
```

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `3000` | Port the server listens on |
| `SESSION_SECRET` | `dev-only-change-me` | Secret used to sign session cookies (set a long random value in production) |
| `DB_PATH` | `./data.db` | SQLite database file |
| `UPLOAD_DIR` | `./uploads` | Folder for uploaded files |

## Project structure

```
src/
  server.js               app setup
  db.js                   database schema and upgrades
  matching.js             matching engine (scores and reasons)
  sessionStore.js         keeps logins in the database across restarts
  middleware/             login and admin checks
  routes/auth.js          sign up, log in, log out
  routes/profile.js       courses, availability, interests
  routes/dashboard.js     dashboard
  routes/recommendations.js, classmates.js
  routes/groups.js        groups, invites, leave, edit, delete
  routes/invitations.js   accept or decline invites
  routes/resources.js     upload, download, search
  routes/admin.js         user and resource management
scripts/                  seed and make-admin
views/                    EJS pages
public/styles.css         styling
```
