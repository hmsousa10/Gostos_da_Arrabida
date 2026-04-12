const prisma = require('../config/database');
const MIN_PENDING_FOR_ALERT = 3;
const PENDING_THRESHOLD_RATIO = 0.4;
const CANCELLATION_ALERT_THRESHOLD = 2;
const PEAK_HOUR_ALERT_THRESHOLD = 4;

function inicioDoDia(date = new Date()) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function formatarDataInput(date) {
  return date.toISOString().split('T')[0];
}

function classeAlerta(tipo) {
  const classes = {
    danger: 'bg-red-50 border-red-200 text-red-800',
    warning: 'bg-yellow-50 border-yellow-200 text-yellow-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
    success: 'bg-green-50 border-green-200 text-green-800',
  };
  return classes[tipo] || classes.success;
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

    const dataInicio = hoje;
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
      const hourKey = `${hora.toString().padStart(2, '0')}:00`;
      hourlyCounts[hourKey] = (hourlyCounts[hourKey] || 0) + 1;
    });

    const totalReservas = reservas.length;
    const maxStatus = Math.max(...Object.values(statusCounts), 1);
    const maxTipo = Math.max(...Object.values(tipoCounts), 1);
    const horasOrdenadas = Object.keys(hourlyCounts).sort();
    const maxHora = Math.max(...Object.values(hourlyCounts), 1);

    const statusChart = [
      { key: 'pendente', label: 'Pendentes', barClass: 'bg-yellow-500', valor: statusCounts.pendente, max: maxStatus },
      { key: 'confirmada', label: 'Confirmadas', barClass: 'bg-blue-500', valor: statusCounts.confirmada, max: maxStatus },
      { key: 'concluida', label: 'Concluídas', barClass: 'bg-green-500', valor: statusCounts.concluida, max: maxStatus },
      { key: 'cancelada', label: 'Canceladas', barClass: 'bg-red-500', valor: statusCounts.cancelada, max: maxStatus },
    ];

    const tipoChart = [
      { key: 'mesa', label: 'Mesa', barClass: 'bg-amber-500', valor: tipoCounts.mesa, max: maxTipo },
      { key: 'encomenda', label: 'Encomenda', barClass: 'bg-indigo-500', valor: tipoCounts.encomenda, max: maxTipo },
    ];

    const horasChart = horasOrdenadas.map((hora) => ({
      hora,
      valor: hourlyCounts[hora],
      max: maxHora,
    }));

    const horaPico = horasChart.length
      ? horasChart.reduce((accumulator, current) => (current.valor > accumulator.valor ? current : accumulator), horasChart[0])
      : null;

    const alertas = [];
    if (
      statusCounts.pendente >= MIN_PENDING_FOR_ALERT &&
      statusCounts.pendente / Math.max(totalReservas, 1) >= PENDING_THRESHOLD_RATIO
    ) {
      alertas.push({
        tipo: 'warning',
        titulo: 'Muitas reservas pendentes',
        descricao: 'Considere confirmar reservas pendentes para reduzir atrasos no atendimento.',
        classe: classeAlerta('warning'),
      });
    }
    if (statusCounts.cancelada >= CANCELLATION_ALERT_THRESHOLD) {
      alertas.push({
        tipo: 'danger',
        titulo: 'Cancelamentos acima do normal',
        descricao: 'Verifique padrões de cancelamento para ajustar comunicação com clientes.',
        classe: classeAlerta('danger'),
      });
    }
    if (horaPico && horaPico.valor >= PEAK_HOUR_ALERT_THRESHOLD) {
      alertas.push({
        tipo: 'info',
        titulo: `Pico operacional às ${horaPico.hora}`,
        descricao: `Existem ${horaPico.valor} reservas concentradas nesta hora.`,
        classe: classeAlerta('info'),
      });
    }
    if (alertas.length === 0) {
      alertas.push({
        tipo: 'success',
        titulo: 'Operação equilibrada',
        descricao: 'Sem sinais críticos no período selecionado.',
        classe: classeAlerta('success'),
      });
    }

    // "dataFim" é exclusivo na query (lt), por isso para exibição do intervalo de 7 dias
    // mostramos o dia anterior como último dia visível do período.
    const dataFimExibicao = period === 'today' ? new Date(dataInicio) : new Date(dataFim);
    if (period === '7d') {
      dataFimExibicao.setDate(dataFimExibicao.getDate() - 1);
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
        fim: formatarDataInput(dataFimExibicao),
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
