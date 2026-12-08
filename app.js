require('dotenv').config();
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const session = require('express-session');
const helmet = require('helmet');
const morgan = require('morgan');
const methodOverride = require('method-override');
const path = require('path');
const crypto = require('crypto');

const publicRoutes = require('./routes/publicRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const staffRoutes = require('./routes/staffRoutes');
const { menuUrl, sendMenuQr } = require('./lib/menu');

const app = express();
app.locals.demoMode = process.env.DEMO_MODE === 'true';

// Segurança - Helmet com configuração para permitir Tailwind CDN e inline styles
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.tailwindcss.com", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:"],
    },
  },
}));

// Logging (desativado em testes)
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Method override para PUT/DELETE em formulários
app.use(methodOverride('_method'));

// Sessão
app.use(session({
  secret: process.env.SESSION_SECRET || 'default_secret_dev',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 8, // 8 horas
  },
}));

// Middleware para flash messages, variáveis de sessão e CSRF token nos templates
app.use((req, res, next) => {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  res.locals.currentUser = req.session.userId ? {
    id: req.session.userId,
    role: req.session.userRole,
    nome: req.session.userName,
  } : null;

  // Gerar CSRF token e disponibilizar nos templates
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;

  next();
});

// Middleware de validação CSRF para pedidos POST/PUT/PATCH/DELETE
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const tokenFromBody = typeof req.body?._csrf === 'string' ? req.body._csrf : null;
    const headerToken = req.headers['x-csrf-token'];
    const tokenFromHeader = Array.isArray(headerToken) ? headerToken[0] : headerToken;
    const tokenFromMultipartQuery = req.is('multipart/form-data') && typeof req.query._csrf === 'string'
      ? req.query._csrf
      : null;
    const token = tokenFromBody || tokenFromHeader || tokenFromMultipartQuery;

    if (!req.session?.csrfToken || token !== req.session.csrfToken) {
      return res.status(403).render('public/error', {
        title: 'Erro de Segurança',
        message: 'Token CSRF inválido. Por favor, tente novamente.',
      });
    }
  }
  next();
});

// Ficheiros estáticos
app.use(express.static(path.join(__dirname, 'public')));

// Motor de templates EJS com layouts
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'partials/layout');

// Rotas
if (app.locals.demoMode) {
  app.get('/demo', (_req, res) => {
    const qrUrl = menuUrl();
    res.render('public/demo', {
      title: 'Demonstração | Gostos da Arrábida',
      menuUrl: qrUrl,
      localQr: ['localhost', '127.0.0.1', '[::1]'].includes(new URL(qrUrl).hostname),
      mailUrl: process.env.DEMO_MAIL_URL || 'http://localhost:8026',
    });
  });
  app.get('/demo/qrcode', sendMenuQr);
}
app.use('/', publicRoutes);
app.use('/auth', authRoutes);
app.use('/admin', adminRoutes);
app.use('/staff', staffRoutes);

// Página 404
app.use((_req, res) => {
  res.status(404).render('public/404', {
    title: 'Página Não Encontrada',
  });
});

// Tratamento de erros global
app.use((err, _req, res, _next) => {
  console.error('Erro:', err.message);
  const statusCode = err.status || 500;
  res.status(statusCode).render('public/error', {
    title: 'Erro',
    message: process.env.NODE_ENV === 'production'
      ? 'Ocorreu um erro inesperado.'
      : err.message,
  });
});

module.exports = app;
