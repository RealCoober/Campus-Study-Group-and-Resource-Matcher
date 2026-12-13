const path = require('node:path');
const express = require('express');
const session = require('express-session');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine and static files
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: false }));

// Session cookie keeps the student logged in between pages
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 4 }
}));

// Make the logged-in user and flash message available to every view
app.use((req, res, next) => {
  res.locals.currentUser = req.session.userId
    ? db.prepare('SELECT id, full_name, email FROM users WHERE id = ?').get(req.session.userId)
    : null;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  next();
});

// Feature modules (user management and study group management)
app.use('/', require('./routes/auth'));
app.use('/profile', require('./routes/profile'));
app.use('/groups', require('./routes/groups'));

// Fallback 404 page
app.use((req, res) => res.status(404).render('404'));

app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
