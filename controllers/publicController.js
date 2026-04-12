const prisma = require('../config/database');
const { validationResult } = require('express-validator');
const { enviarConfirmacaoReserva } = require('../config/email');

/**
 * Página inicial (Landing Page)
 */
async function index(req, res, next) {
  try {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);

    const [pratosDoDia, pratosFixos, sobremesasDestaque] = await Promise.all([
      prisma.dailyMenu.findMany({
        where: {
          ativo: true,
          data_disponivel: {
            gte: hoje,
            lt: amanha,
          },
        },
        take: 9,
        orderBy: [{ createdAt: 'desc' }, { nome_prato: 'asc' }],
      }),
      prisma.standardProduct.findMany({
        where: {
          ativo: true,
          categoria: 'PratoFixo',
        },
        take: 9,
        orderBy: [{ destaque: 'desc' }, { nome: 'asc' }],
      }),
      prisma.standardProduct.findMany({
        where: {
          ativo: true,
          categoria: 'SobremesaDestaque',
        },
        take: 3,
        orderBy: [{ nome: 'asc' }],
      }),
    ]);

    const usarPratosFixos = pratosFixos.length > 0;
    const pratosHome = usarPratosFixos
      ? pratosFixos.map((item) => ({
        nome_prato: item.nome,
        descricao: item.descricao,
        preco: item.preco,
        imagem_url: item.imagem_url,
        categoria: 'Prato Fixo',
      }))
      : pratosDoDia;

    res.render('public/index', {
      title: "Gostos d' Arrábida — Pastelaria & Restaurante",
      pratosHome,
      pratosHomeOrigem: usarPratosFixos ? '/carta' : '/menu',
      sobremesasDestaque,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Ementa do dia
 */
async function menu(req, res, next) {
  try {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);

    const items = await prisma.dailyMenu.findMany({
      where: {
        ativo: true,
        data_disponivel: {
          gte: hoje,
          lt: amanha,
        },
      },
      orderBy: [{ categoria: 'asc' }, { nome_prato: 'asc' }],
    });

    // Agrupar por categoria
    const menuAgrupado = {};
    items.forEach((item) => {
      if (!menuAgrupado[item.categoria]) {
        menuAgrupado[item.categoria] = [];
      }
      menuAgrupado[item.categoria].push(item);
    });

    res.render('public/menu', {
      title: 'Ementa do Dia',
      menuAgrupado,
      dataHoje: hoje.toLocaleDateString('pt-PT', { dateStyle: 'full' }),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Montra de produtos fixos (GET /produtos)
 */
async function produtos(req, res, next) {
  try {
    const items = await prisma.standardProduct.findMany({
      where: { ativo: true },
      orderBy: [{ categoria: 'asc' }, { nome: 'asc' }],
    });

    // Agrupar produtos por categoria para facilitar renderização na montra
    const produtosAgrupados = {};
    items.forEach((item) => {
      if (!produtosAgrupados[item.categoria]) {
        produtosAgrupados[item.categoria] = [];
      }
      produtosAgrupados[item.categoria].push(item);
    });

    res.render('public/produtos', {
      title: 'A Nossa Montra',
      produtosAgrupados,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Carta fixa (GET /carta)
 */
async function carta(req, res, next) {
  try {
    const pratosFixos = await prisma.standardProduct.findMany({
      where: {
        ativo: true,
        categoria: 'PratoFixo',
      },
      take: 5,
      orderBy: [{ nome: 'asc' }],
    });

    const pastelariaTradicional = await prisma.standardProduct.findMany({
      where: {
        ativo: true,
        categoria: 'PastelariaTradicional',
      },
      orderBy: [{ nome: 'asc' }],
    });

    res.render('public/carta', {
      title: 'Carta Fixa',
      pratosFixos,
      pastelariaTradicional,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário de reserva (GET)
 */
async function reservarForm(req, res) {
  res.render('public/reservar', {
    title: 'Fazer Reserva',
    errors: [],
    formData: {},
  });
}

/**
 * Processar reserva (POST)
 */
async function reservarSubmit(req, res, next) {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).render('public/reservar', {
        title: 'Fazer Reserva',
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { nome, email, telefone, tipo, data_hora, numero_pessoas, detalhes } = req.body;

    const reserva = await prisma.reservation.create({
      data: {
        nome_cliente: nome,
        email_cliente: email,
        telefone: telefone || null,
        tipo: tipo,
        data_hora: new Date(data_hora),
        numero_pessoas: numero_pessoas ? parseInt(numero_pessoas) : null,
        detalhes: detalhes || null,
        user_id: req.session.userId || null,
      },
    });

    // Enviar email de confirmação (não bloquear se falhar)
    try {
      await enviarConfirmacaoReserva(reserva);
    } catch (emailError) {
      console.error('Erro ao enviar email de confirmação:', emailError.message);
    }

    req.session.flash = {
      type: 'success',
      message: 'Reserva efetuada com sucesso! Receberá um email de confirmação em breve.',
    };
    return res.redirect('/reservar');
  } catch (error) {
    next(error);
  }
}

module.exports = { index, menu, produtos, carta, reservarForm, reservarSubmit };
