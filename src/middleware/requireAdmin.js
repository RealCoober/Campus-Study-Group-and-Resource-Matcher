// Allow only logged-in administrators through (role-based access control, NFR6)
function requireAdmin(req, res, next) {
  if (!req.session.userId) return res.redirect('/login');
  if (!res.locals.currentUser || res.locals.currentUser.role !== 'admin') return res.status(403).render('403');
  next();
}

module.exports = requireAdmin;
