require('dotenv').config();
const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const session = require('express-session');
const helmet = require('helmet');
const morgan = require('morgan');
const methodOverride = require('method-override');
const path = require('path');

const publicRoutes = require('./routes/publicRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const staffRoutes = require('./routes/staffRoutes');

const app = express();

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

// Middleware para flash messages e variáveis de sessão nos templates
app.use((req, res, next) => {
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  res.locals.currentUser = req.session.userId ? {
    id: req.session.userId,
    role: req.session.userRole,
    nome: req.session.userName,
  } : null;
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
