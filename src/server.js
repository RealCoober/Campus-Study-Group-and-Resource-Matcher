const path = require('node:path');
const express = require('express');
const session = require('express-session');
const db = require('./db');
const SQLiteStore = require('./sessionStore');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine and static files
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: false }));

// Express 5 leaves req.body undefined for empty forms, so default it to an empty object
app.use((req, res, next) => { req.body ??= {}; next(); });

// Session cookie keeps the student logged in between pages
app.use(session({
  store: new SQLiteStore(),
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 4 }
}));

// Load the logged-in user, log out deactivated accounts, and pass flash messages to views
app.use((req, res, next) => {
  const user = req.session.userId
    ? db.prepare('SELECT id, full_name, email, role, status FROM users WHERE id = ?').get(req.session.userId)
    : null;
  if (req.session.userId && (!user || user.status !== 'active')) {
    return req.session.destroy(() => res.redirect('/login'));
  }
  res.locals.currentUser = user;
  res.locals.pendingInvites = user
    ? db.prepare("SELECT COUNT(*) AS n FROM invitations WHERE invitee_id = ? AND status = 'pending'").get(user.id).n
    : 0;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

// Feature modules: user management, matching, study groups, resources, admin
app.use('/', require('./routes/auth'));
app.use('/dashboard', require('./routes/dashboard'));
app.use('/profile', require('./routes/profile'));
app.use('/recommendations', require('./routes/recommendations'));
app.use('/classmates', require('./routes/classmates'));
app.use('/groups', require('./routes/groups'));
app.use('/invitations', require('./routes/invitations'));
app.use('/resources', require('./routes/resources'));
app.use('/admin', require('./routes/admin'));

// Fallback 404 page
app.use((req, res) => res.status(404).render('404'));

// Show a friendly page instead of a stack trace when something breaks
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { message: 'Something went wrong. Please try again.' });
});

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
