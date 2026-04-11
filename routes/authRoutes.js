const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const authController = require('../controllers/authController');

// Formulário de login
router.get('/login', authController.loginForm);

// Processar login
router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Email inválido.').normalizeEmail(),
    body('password').notEmpty().withMessage('A palavra-passe é obrigatória.'),
  ],
  authController.loginSubmit,
);

// Terminar sessão
router.get('/logout', authController.logout);

module.exports = router;
