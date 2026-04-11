const prisma = require('../config/database');
const bcrypt = require('bcrypt');
const { validationResult } = require('express-validator');

/**
 * Formulário de login (GET)
 */
async function loginForm(req, res) {
  res.render('auth/login', {
    title: 'Iniciar Sessão',
    errors: [],
    formData: {},
  });
}

/**
 * Processar login (POST)
 */
async function loginSubmit(req, res, next) {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).render('auth/login', {
        title: 'Iniciar Sessão',
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).render('auth/login', {
        title: 'Iniciar Sessão',
        errors: [{ msg: 'Email ou palavra-passe incorretos.' }],
        formData: { email },
      });
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).render('auth/login', {
        title: 'Iniciar Sessão',
        errors: [{ msg: 'Email ou palavra-passe incorretos.' }],
        formData: { email },
      });
    }

    // Criar sessão
    req.session.userId = user.id;
    req.session.userRole = user.role;
    req.session.userName = user.nome;

    // Redirecionar conforme o papel
    const returnTo = req.session.returnTo;
    delete req.session.returnTo;

    if (returnTo) {
      return res.redirect(returnTo);
    }

    if (user.role === 'admin') {
      return res.redirect('/admin');
    } else if (user.role === 'funcionario') {
      return res.redirect('/staff');
    }

    return res.redirect('/');
  } catch (error) {
    next(error);
  }
}

/**
 * Terminar sessão (GET)
 */
async function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      console.error('Erro ao terminar sessão:', err);
    }
    res.redirect('/');
  });
}

module.exports = { loginForm, loginSubmit, logout };
