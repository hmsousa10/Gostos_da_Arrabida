const prisma = require('../config/database');
const { validationResult } = require('express-validator');
const { enviarConfirmacaoReserva } = require('../config/email');
const { menuDate } = require('../lib/menu');
const path = require('path');
const MAX_HOMEPAGE_MENU_ITEMS = 6;

/**
 * Página inicial (Landing Page)
 */
async function index(req, res, next) {
  try {
    const [pratosDoDia, pratosFixos, sobremesasDestaque, confeitariaHome] = await Promise.all([
      prisma.dailyMenu.findMany({
        where: {
          ativo: true,
          categoria: {
            not: 'Sobremesa',
          },
          data_disponivel: menuDate(),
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
      prisma.standardProduct.findMany({
        where: {
          ativo: true,
          categoria: 'PastelariaTradicional',
        },
        take: 6,
        orderBy: [{ destaque: 'desc' }, { nome: 'asc' }],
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

    const ementaHojeHome = pratosDoDia.slice(0, MAX_HOMEPAGE_MENU_ITEMS);

    res.render('public/index', {
      title: "Gostos d' Arrábida — Pastelaria & Restaurante",
      pratosHome,
      pratosHomeOrigem: usarPratosFixos ? '/carta' : '/menu',
      ementaHojeHome,
      sobremesasDestaque,
      confeitariaHome,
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

    const items = await prisma.dailyMenu.findMany({
      where: {
        ativo: true,
        categoria: {
          not: 'Sobremesa',
        },
        data_disponivel: menuDate(hoje),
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
  let formData = {};
  if (req.app.locals.demoMode && req.query.exemplo === '1') {
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    formData = {
      nome: 'Visitante Exemplo',
      email: 'visitante@example.test',
      tipo: 'mesa',
      data_hora: `${menuDate(amanha).toISOString().slice(0, 10)}T12:30`,
      numero_pessoas: 2,
      detalhes: 'Reserva fictícia para testar a demonstração.',
    };
  }
  res.render('public/reservar', {
    title: 'Fazer Reserva',
    errors: [],
    formData,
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
    let demoEmailStatus = 'Consulte o email na caixa local da demonstração.';
    try {
      await enviarConfirmacaoReserva(reserva);
    } catch (emailError) {
      console.error('Erro ao enviar email de confirmação:', emailError.message);
      demoEmailStatus = 'O envio da confirmação para a caixa local falhou.';
    }

    req.session.flash = {
      type: 'success',
      message: req.app.locals.demoMode
        ? `Reserva de teste registada. ${demoEmailStatus}`
        : 'Reserva efetuada com sucesso! Receberá um email de confirmação em breve.',
    };
    return res.redirect('/reservar');
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário de pedido de bolo personalizado (GET)
 */
async function boloForm(req, res) {
  res.render('public/bolos', {
    title: 'Bolos Personalizados',
    errors: [],
    formData: {},
  });
}

/**
 * Processar pedido de bolo personalizado (POST)
 */
async function boloSubmit(req, res, next) {
  try {
    const errors = validationResult(req);
    const validationErrors = errors.array();

    if (validationErrors.length > 0) {
      return res.status(400).render('public/bolos', {
        title: 'Bolos Personalizados',
        errors: validationErrors,
        formData: req.body,
      });
    }

    const {
      nome,
      email,
      telefone,
      data_hora,
      tipo_evento,
      sabor_preferido,
      numero_pessoas,
      detalhes,
    } = req.body;

    let imagemReferencia = null;
    if (req.file) {
      const safeFilename = path.basename(req.file.filename);
      if (!/^[a-f0-9-]+\.(jpe?g|png|webp)$/i.test(safeFilename)) {
        return res.status(400).render('public/bolos', {
          title: 'Bolos Personalizados',
          errors: [{ msg: 'Nome de ficheiro inválido para imagem de referência.' }],
          formData: req.body,
        });
      }
      imagemReferencia = `/images/uploads/${safeFilename}`;
    }
    const detalhesPedido = JSON.stringify({
      origem: 'pedido_bolo',
      tipo_evento: tipo_evento || 'Não indicado',
      sabor_preferido: sabor_preferido || 'Não indicado',
      numero_pessoas_aprox: numero_pessoas || 'Não indicado',
      detalhes_adicionais: detalhes || 'Sem detalhes adicionais',
      imagem_referencia: imagemReferencia,
    });

    await prisma.reservation.create({
      data: {
        nome_cliente: nome,
        email_cliente: email,
        telefone: telefone || null,
        tipo: 'encomenda',
        data_hora: new Date(data_hora),
        numero_pessoas: numero_pessoas ? parseInt(numero_pessoas) : null,
        detalhes: detalhesPedido,
        user_id: req.session.userId || null,
      },
    });

    req.session.flash = {
      type: 'success',
      message: 'Pedido de bolo enviado com sucesso! A equipa da Gostos d’ Arrábida irá entrar em contacto consigo em breve.',
    };
    return res.redirect('/bolos');
  } catch (error) {
    next(error);
  }
}

module.exports = {
  index,
  menu,
  produtos,
  carta,
  reservarForm,
  reservarSubmit,
  boloForm,
  boloSubmit,
};
