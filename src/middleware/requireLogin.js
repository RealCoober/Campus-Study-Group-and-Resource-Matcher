// Block pages that need a logged-in student and send them to the login page
function requireLogin(req, res, next) {
  if (!req.session.userId) return res.redirect('/login');
  next();
}

module.exports = requireLogin;
