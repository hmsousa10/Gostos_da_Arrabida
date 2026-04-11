/**
 * Middleware de autenticação e autorização.
 * Verifica se o utilizador está autenticado e se tem o papel necessário.
 */

/**
 * Verifica se o utilizador está autenticado.
 */
function isAuthenticated(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  req.session.returnTo = req.originalUrl;
  req.session.flash = { type: 'error', message: 'Deve iniciar sessão para aceder a esta página.' };
  return res.redirect('/auth/login');
}

/**
 * Verifica se o utilizador é administrador.
 */
function isAdmin(req, res, next) {
  if (req.session && req.session.userId && req.session.userRole === 'admin') {
    return next();
  }
  if (req.session && req.session.userId) {
    req.session.flash = { type: 'error', message: 'Não tem permissão para aceder a esta página.' };
    return res.redirect('/');
  }
  req.session.returnTo = req.originalUrl;
  req.session.flash = { type: 'error', message: 'Deve iniciar sessão para aceder a esta página.' };
  return res.redirect('/auth/login');
}

/**
 * Verifica se o utilizador é funcionário ou administrador.
 */
function isStaff(req, res, next) {
  if (req.session && req.session.userId &&
      (req.session.userRole === 'admin' || req.session.userRole === 'funcionario')) {
    return next();
  }
  if (req.session && req.session.userId) {
    req.session.flash = { type: 'error', message: 'Não tem permissão para aceder a esta página.' };
    return res.redirect('/');
  }
  req.session.returnTo = req.originalUrl;
  req.session.flash = { type: 'error', message: 'Deve iniciar sessão para aceder a esta página.' };
  return res.redirect('/auth/login');
}

module.exports = { isAuthenticated, isAdmin, isStaff };
