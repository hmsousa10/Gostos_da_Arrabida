const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staffController');
const { isStaff } = require('../middlewares/authMiddleware');

// Todas as rotas de staff requerem autenticação de funcionário ou admin
router.use(isStaff);

// Dashboard do funcionário
router.get('/', staffController.dashboard);

// Atualizar estado da reserva
router.patch('/reservations/:id/status', staffController.atualizarStatusReserva);

module.exports = router;
