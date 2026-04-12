const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const publicController = require('../controllers/publicController');
const upload = require('../middlewares/uploadMiddleware');

// Página inicial
router.get('/', publicController.index);

// Ementa do dia
router.get('/menu', publicController.menu);

// Carta fixa
router.get('/carta', publicController.carta);

// Montra de produtos fixos
router.get('/produtos', publicController.produtos);

// Reserva — formulário
router.get('/reservar', publicController.reservarForm);

// Reserva — submissão
router.post(
  '/reservar',
  [
    body('nome').trim().notEmpty().withMessage('O nome é obrigatório.').escape(),
    body('email').trim().isEmail().withMessage('Email inválido.').normalizeEmail(),
    body('tipo').isIn(['mesa', 'encomenda']).withMessage('Tipo de reserva inválido.'),
    body('data_hora').notEmpty().withMessage('A data/hora é obrigatória.'),
    body('telefone').optional({ checkFalsy: true }).trim().escape(),
    body('numero_pessoas').optional({ checkFalsy: true }).isInt({ min: 1, max: 50 }).withMessage('Número de pessoas inválido.'),
    body('detalhes').optional({ checkFalsy: true }).trim().escape(),
  ],
  publicController.reservarSubmit,
);

// Bolos personalizados — formulário
router.get('/bolos', publicController.boloForm);

// Bolos personalizados — submissão
router.post(
  '/bolos',
  upload.single('imagem_referencia'),
  [
    body('nome').trim().notEmpty().withMessage('O nome é obrigatório.').escape(),
    body('email').trim().isEmail().withMessage('Email inválido.').normalizeEmail(),
    body('data_hora').notEmpty().withMessage('A data pretendida é obrigatória.'),
    body('tipo_evento').trim().notEmpty().withMessage('O tipo de evento é obrigatório.').escape(),
    body('sabor_preferido').trim().notEmpty().withMessage('O sabor preferido é obrigatório.').escape(),
    body('telefone').optional({ checkFalsy: true }).trim().escape(),
    body('numero_pessoas').optional({ checkFalsy: true }).isInt({ min: 1, max: 500 }).withMessage('Número de pessoas inválido.'),
    body('detalhes').optional({ checkFalsy: true }).trim().escape(),
  ],
  publicController.boloSubmit,
);

module.exports = router;
