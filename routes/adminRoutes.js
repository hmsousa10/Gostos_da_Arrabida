const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const adminController = require('../controllers/adminController');
const { isAdmin } = require('../middlewares/authMiddleware');
const upload = require('../middlewares/uploadMiddleware');
const { sendMenuQr } = require('../lib/menu');
const CATEGORIAS_MENU_DIA = ['Sopa', 'Prato Principal', 'Bebida', 'Entrada', 'Pão', 'Outro'];

// Todas as rotas de admin requerem autenticação de admin
router.use(isAdmin);

// Dashboard
router.get('/', adminController.dashboard);

// QR Code
router.get('/qrcode', sendMenuQr);

// --- Ementa ---
router.get('/menu', adminController.listarMenu);
router.get('/menu/new', adminController.novoPratoForm);
router.post(
  '/menu',
  upload.single('imagem'),
  [
    body('tipo_prato').optional().isIn(['dia', 'sempre']).withMessage('Tipo de prato inválido.'),
    body('nome_prato').trim().notEmpty().withMessage('O nome do prato é obrigatório.').escape(),
    body('descricao').trim().notEmpty().withMessage('A descrição é obrigatória.').escape(),
    body('categoria').trim().notEmpty().withMessage('A categoria é obrigatória.').escape()
      .custom((value, { req }) => {
        if (req.body.tipo_prato === 'sempre') return true;
        if (!CATEGORIAS_MENU_DIA.includes(value)) {
          throw new Error('Categoria inválida para prato do dia.');
        }
        return true;
      }),
    body('data_disponivel').custom((value, { req }) => {
      if (req.body.tipo_prato === 'sempre') return true;
      if (!value) {
        throw new Error('A data é obrigatória.');
      }
      return true;
    }),
    body('preco').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Preço inválido.'),
  ],
  adminController.criarPrato,
);
router.get('/menu/:id/edit', adminController.editarPratoForm);
router.put(
  '/menu/:id',
  upload.single('imagem'),
  [
    body('nome_prato').trim().notEmpty().withMessage('O nome do prato é obrigatório.').escape(),
    body('descricao').trim().notEmpty().withMessage('A descrição é obrigatória.').escape(),
    body('categoria').trim().notEmpty().withMessage('A categoria é obrigatória.').escape()
      .custom((value) => {
        if (!CATEGORIAS_MENU_DIA.includes(value)) {
          throw new Error('Categoria inválida para prato do dia.');
        }
        return true;
      }),
    body('data_disponivel').notEmpty().withMessage('A data é obrigatória.'),
    body('preco').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Preço inválido.'),
  ],
  adminController.atualizarPrato,
);
router.delete('/menu/:id', adminController.eliminarPrato);
router.patch('/menu/:id/toggle', adminController.togglePrato);

// --- Produtos Standard ---
router.get('/standard-products', adminController.listarProdutosStandard);
router.get('/standard-products/new', adminController.novoProdutoStandardForm);
router.post(
  '/standard-products',
  upload.single('imagem'),
  [
    body('nome').trim().notEmpty().withMessage('O nome do produto é obrigatório.').escape(),
    body('descricao').trim().notEmpty().withMessage('A descrição é obrigatória.').escape(),
    body('categoria').trim().notEmpty().withMessage('A categoria é obrigatória.').escape(),
    body('preco').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Preço inválido.'),
  ],
  adminController.criarProdutoStandard,
);
router.get('/standard-products/:id/edit', adminController.editarProdutoStandardForm);
router.put(
  '/standard-products/:id',
  upload.single('imagem'),
  [
    body('nome').trim().notEmpty().withMessage('O nome do produto é obrigatório.').escape(),
    body('descricao').trim().notEmpty().withMessage('A descrição é obrigatória.').escape(),
    body('categoria').trim().notEmpty().withMessage('A categoria é obrigatória.').escape(),
    body('preco').optional({ checkFalsy: true }).isFloat({ min: 0 }).withMessage('Preço inválido.'),
  ],
  adminController.atualizarProdutoStandard,
);
router.delete('/standard-products/:id', adminController.eliminarProdutoStandard);
router.patch('/standard-products/:id/toggle-destaque', adminController.toggleDestaqueProdutoStandard);

// --- Reservas ---
router.get('/reservations', adminController.listarReservas);
router.patch('/reservations/:id/status', adminController.atualizarStatusReserva);

// --- Utilizadores ---
router.get('/users', adminController.listarUtilizadores);
router.post(
  '/users',
  [
    body('nome').trim().notEmpty().withMessage('O nome é obrigatório.').escape(),
    body('email').trim().isEmail().withMessage('Email inválido.').normalizeEmail(),
    body('role').isIn(['admin', 'funcionario']).withMessage('Papel inválido.'),
  ],
  adminController.criarUtilizador,
);
router.delete('/users/:id', adminController.eliminarUtilizador);

module.exports = router;
