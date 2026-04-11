const prisma = require('../config/database');

/**
 * Dashboard do funcionário — mostra reservas de HOJE
 */
async function dashboard(req, res, next) {
  try {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);

    const reservas = await prisma.reservation.findMany({
      where: {
        data_hora: { gte: hoje, lt: amanha },
      },
      orderBy: [{ status: 'asc' }, { data_hora: 'asc' }],
      include: { user: true },
    });

    // Agrupar por estado
    const agrupadas = {
      pendente: reservas.filter((r) => r.status === 'pendente'),
      confirmada: reservas.filter((r) => r.status === 'confirmada'),
      concluida: reservas.filter((r) => r.status === 'concluida'),
      cancelada: reservas.filter((r) => r.status === 'cancelada'),
    };

    res.render('staff/dashboard', {
      title: 'Painel do Funcionário',
      agrupadas,
      dataHoje: hoje.toLocaleDateString('pt-PT', { dateStyle: 'full' }),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Atualizar estado da reserva (PATCH) — funcionário só pode confirmar ou concluir
 */
async function atualizarStatusReserva(req, res, next) {
  try {
    const { status } = req.body;
    const validStatuses = ['confirmada', 'concluida'];

    // Funcionários não podem cancelar reservas
    if (req.session.userRole === 'funcionario' && !validStatuses.includes(status)) {
      req.session.flash = { type: 'error', message: 'Não tem permissão para esta ação.' };
      return res.redirect('/staff');
    }

    // Admins podem fazer tudo
    const allStatuses = ['pendente', 'confirmada', 'concluida', 'cancelada'];
    if (!allStatuses.includes(status)) {
      req.session.flash = { type: 'error', message: 'Estado inválido.' };
      return res.redirect('/staff');
    }

    await prisma.reservation.update({
      where: { id: parseInt(req.params.id) },
      data: { status },
    });

    req.session.flash = { type: 'success', message: 'Estado da reserva atualizado!' };
    return res.redirect('/staff');
  } catch (error) {
    next(error);
  }
}

module.exports = { dashboard, atualizarStatusReserva };
