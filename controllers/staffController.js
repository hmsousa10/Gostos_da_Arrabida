const prisma = require('../config/database');

function inicioDoDia(date = new Date()) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function formatarDataInput(date) {
  return date.toISOString().split('T')[0];
}

/**
 * Dashboard do funcionário — mostra reservas de HOJE
 */
async function dashboard(req, res, next) {
  try {
    const hoje = inicioDoDia(new Date());
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);
    const seteDias = new Date(hoje);
    seteDias.setDate(seteDias.getDate() + 7);

    const period = req.query.period === '7d' ? '7d' : 'today';
    const status = ['pendente', 'confirmada', 'concluida', 'cancelada'].includes(req.query.status)
      ? req.query.status
      : 'all';
    const tipo = ['mesa', 'encomenda'].includes(req.query.tipo) ? req.query.tipo : 'all';

    const dataInicio = period === '7d' ? hoje : hoje;
    const dataFim = period === '7d' ? seteDias : amanha;
    const filtros = {
      data_hora: { gte: dataInicio, lt: dataFim },
      ...(status !== 'all' && { status }),
      ...(tipo !== 'all' && { tipo }),
    };

    const reservas = await prisma.reservation.findMany({
      where: filtros,
      orderBy: [{ status: 'asc' }, { data_hora: 'asc' }],
      include: { user: true },
    });

    const statusCounts = {
      pendente: 0,
      confirmada: 0,
      concluida: 0,
      cancelada: 0,
    };
    const tipoCounts = { mesa: 0, encomenda: 0 };
    const hourlyCounts = {};

    reservas.forEach((reserva) => {
      statusCounts[reserva.status] += 1;
      tipoCounts[reserva.tipo] += 1;
      const hora = new Date(reserva.data_hora).getHours();
      const chaveHora = `${hora.toString().padStart(2, '0')}:00`;
      hourlyCounts[chaveHora] = (hourlyCounts[chaveHora] || 0) + 1;
    });

    const totalReservas = reservas.length;
    const maxStatus = Math.max(...Object.values(statusCounts), 1);
    const maxTipo = Math.max(...Object.values(tipoCounts), 1);
    const horasOrdenadas = Object.keys(hourlyCounts).sort();
    const maxHora = Math.max(...Object.values(hourlyCounts), 1);

    const statusChart = [
      { key: 'pendente', label: 'Pendentes', cor: 'yellow', valor: statusCounts.pendente, max: maxStatus },
      { key: 'confirmada', label: 'Confirmadas', cor: 'blue', valor: statusCounts.confirmada, max: maxStatus },
      { key: 'concluida', label: 'Concluídas', cor: 'green', valor: statusCounts.concluida, max: maxStatus },
      { key: 'cancelada', label: 'Canceladas', cor: 'red', valor: statusCounts.cancelada, max: maxStatus },
    ];

    const tipoChart = [
      { key: 'mesa', label: 'Mesa', cor: 'amber', valor: tipoCounts.mesa, max: maxTipo },
      { key: 'encomenda', label: 'Encomenda', cor: 'indigo', valor: tipoCounts.encomenda, max: maxTipo },
    ];

    const horasChart = horasOrdenadas.map((hora) => ({
      hora,
      valor: hourlyCounts[hora],
      max: maxHora,
    }));

    const horaPico = horasChart.length
      ? horasChart.reduce((acumulado, atual) => (atual.valor > acumulado.valor ? atual : acumulado), horasChart[0])
      : null;

    const alertas = [];
    if (statusCounts.pendente >= 3 && statusCounts.pendente / Math.max(totalReservas, 1) >= 0.4) {
      alertas.push({
        tipo: 'warning',
        titulo: 'Muitas reservas pendentes',
        descricao: 'Considere confirmar reservas pendentes para reduzir atrasos no atendimento.',
      });
    }
    if (statusCounts.cancelada >= 2) {
      alertas.push({
        tipo: 'danger',
        titulo: 'Cancelamentos acima do normal',
        descricao: 'Verifique padrões de cancelamento para ajustar comunicação com clientes.',
      });
    }
    if (horaPico && horaPico.valor >= 4) {
      alertas.push({
        tipo: 'info',
        titulo: `Pico operacional às ${horaPico.hora}`,
        descricao: `Existem ${horaPico.valor} reservas concentradas nesta hora.`,
      });
    }
    if (alertas.length === 0) {
      alertas.push({
        tipo: 'success',
        titulo: 'Operação equilibrada',
        descricao: 'Sem sinais críticos no período selecionado.',
      });
    }

    // Agrupar por estado para manter lista de ação atual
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
      filtrosAtivos: { period, status, tipo },
      periodo: {
        inicio: formatarDataInput(dataInicio),
        fim: formatarDataInput(new Date(dataFim.getTime() - 1000)),
        label: period === 'today' ? 'Hoje' : 'Próximos 7 dias',
      },
      metricas: {
        totalReservas,
        pendente: statusCounts.pendente,
        confirmada: statusCounts.confirmada,
        concluida: statusCounts.concluida,
        cancelada: statusCounts.cancelada,
      },
      graficos: {
        status: statusChart,
        tipos: tipoChart,
        horas: horasChart,
      },
      alertas,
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
