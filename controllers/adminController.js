const prisma = require('../config/database');
const bcrypt = require('bcrypt');
const QRCode = require('qrcode');
const { validationResult } = require('express-validator');
const { enviarCredenciaisFuncionario } = require('../config/email');
const crypto = require('crypto');

const SALT_ROUNDS = 12;

/**
 * Converte um preço opcional para número seguro.
 * Retorna null quando o valor não é fornecido ou é inválido.
 */
function parseOptionalPrice(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Dashboard do administrador
 */
async function dashboard(req, res, next) {
  try {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const amanha = new Date(hoje);
    amanha.setDate(amanha.getDate() + 1);

    const [totalReservasHoje, reservasPendentes, totalMenuHoje] = await Promise.all([
      prisma.reservation.count({
        where: {
          data_hora: { gte: hoje, lt: amanha },
        },
      }),
      prisma.reservation.count({
        where: {
          status: 'pendente',
          data_hora: { gte: hoje, lt: amanha },
        },
      }),
      prisma.dailyMenu.count({
        where: {
          ativo: true,
          data_disponivel: { gte: hoje, lt: amanha },
        },
      }),
    ]);

    res.render('admin/dashboard', {
      title: 'Painel de Administração',
      totalReservasHoje,
      reservasPendentes,
      totalMenuHoje,
      menuUrl: `${process.env.APP_URL || 'http://localhost:3000'}/menu`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Gerar QR Code para a página de menu
 */
async function gerarQRCode(req, res, next) {
  try {
    const menuUrl = `${process.env.APP_URL || 'http://localhost:3000'}/menu`;
    const qrImage = await QRCode.toBuffer(menuUrl, {
      type: 'png',
      width: 400,
      margin: 2,
      color: { dark: '#8B4513', light: '#FFF8F0' },
    });

    res.set('Content-Type', 'image/png');
    res.set('Content-Disposition', 'inline; filename="qrcode-menu.png"');
    res.send(qrImage);
  } catch (error) {
    next(error);
  }
}

/**
 * Listar itens da ementa (com filtro por data)
 */
async function listarMenu(req, res, next) {
  try {
    const { data } = req.query;
    let filtroData = {};

    if (data) {
      const dataFiltro = new Date(data);
      dataFiltro.setHours(0, 0, 0, 0);
      const proximoDia = new Date(dataFiltro);
      proximoDia.setDate(proximoDia.getDate() + 1);
      filtroData = { data_disponivel: { gte: dataFiltro, lt: proximoDia } };
    }

    const items = await prisma.dailyMenu.findMany({
      where: filtroData,
      orderBy: [{ data_disponivel: 'desc' }, { categoria: 'asc' }],
    });

    res.render('admin/menu', {
      title: 'Gerir Ementa',
      items,
      dataFiltro: data || '',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário para novo prato (GET)
 */
async function novoPratoForm(req, res) {
  res.render('admin/menu-form', {
    title: 'Adicionar Prato',
    prato: null,
    errors: [],
    formData: {},
  });
}

/**
 * Criar novo prato (POST)
 */
async function criarPrato(req, res, next) {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).render('admin/menu-form', {
        title: 'Adicionar Prato',
        prato: null,
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { tipo_prato, nome_prato, descricao, categoria, preco, data_disponivel } = req.body;
    const imagemUrl = req.file ? `/images/uploads/${req.file.filename}` : null;
    const precoNormalizado = parseOptionalPrice(preco);

    if (tipo_prato === 'sempre') {
      await prisma.standardProduct.create({
        data: {
          nome: nome_prato,
          descricao,
          categoria: 'PratoFixo',
          preco: precoNormalizado,
          destaque: false,
          ativo: true,
          imagem_url: imagemUrl,
        },
      });
      req.session.flash = { type: 'success', message: 'Prato fixo (sempre disponível) adicionado com sucesso!' };
      return res.redirect('/admin/standard-products');
    }

    await prisma.dailyMenu.create({
      data: {
        nome_prato,
        descricao,
        categoria,
        preco: precoNormalizado,
        data_disponivel: new Date(data_disponivel),
        imagem_url: imagemUrl,
      },
    });

    req.session.flash = { type: 'success', message: 'Prato do dia adicionado com sucesso!' };
    return res.redirect('/admin/menu');
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário de edição de prato (GET)
 */
async function editarPratoForm(req, res, next) {
  try {
    const prato = await prisma.dailyMenu.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!prato) {
      req.session.flash = { type: 'error', message: 'Prato não encontrado.' };
      return res.redirect('/admin/menu');
    }

    res.render('admin/menu-form', {
      title: 'Editar Prato',
      prato,
      errors: [],
      formData: {},
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Atualizar prato (PUT)
 */
async function atualizarPrato(req, res, next) {
  try {
    const errors = validationResult(req);
    const id = parseInt(req.params.id);

    if (!errors.isEmpty()) {
      const prato = await prisma.dailyMenu.findUnique({ where: { id } });
      return res.status(400).render('admin/menu-form', {
        title: 'Editar Prato',
        prato,
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { nome_prato, descricao, categoria, preco, data_disponivel } = req.body;
    const updateData = {
      nome_prato,
      descricao,
      categoria,
      preco: preco ? parseFloat(preco) : null,
      data_disponivel: new Date(data_disponivel),
    };

    if (req.file) {
      updateData.imagem_url = `/images/uploads/${req.file.filename}`;
    }

    await prisma.dailyMenu.update({
      where: { id },
      data: updateData,
    });

    req.session.flash = { type: 'success', message: 'Prato atualizado com sucesso!' };
    return res.redirect('/admin/menu');
  } catch (error) {
    next(error);
  }
}

/**
 * Eliminar prato (DELETE)
 */
async function eliminarPrato(req, res, next) {
  try {
    await prisma.dailyMenu.delete({
      where: { id: parseInt(req.params.id) },
    });

    req.session.flash = { type: 'success', message: 'Prato eliminado com sucesso!' };
    return res.redirect('/admin/menu');
  } catch (error) {
    next(error);
  }
}

/**
 * Alternar estado ativo de um prato (PATCH)
 */
async function togglePrato(req, res, next) {
  try {
    const prato = await prisma.dailyMenu.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!prato) {
      req.session.flash = { type: 'error', message: 'Prato não encontrado.' };
      return res.redirect('/admin/menu');
    }

    await prisma.dailyMenu.update({
      where: { id: prato.id },
      data: { ativo: !prato.ativo },
    });

    req.session.flash = {
      type: 'success',
      message: `Prato ${!prato.ativo ? 'ativado' : 'desativado'} com sucesso!`,
    };
    return res.redirect('/admin/menu');
  } catch (error) {
    next(error);
  }
}

/**
 * Listar produtos standard (GET)
 */
async function listarProdutosStandard(req, res, next) {
  try {
    const items = await prisma.standardProduct.findMany({
      orderBy: [{ categoria: 'asc' }, { nome: 'asc' }],
    });

    res.render('admin/standard-products', {
      title: 'Gerir Produtos Standard',
      items,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário de novo produto standard (GET)
 */
async function novoProdutoStandardForm(req, res) {
  res.render('admin/standard-product-form', {
    title: 'Novo Produto Standard',
    produto: null,
    errors: [],
    formData: {},
  });
}

/**
 * Criar produto standard (POST)
 */
async function criarProdutoStandard(req, res, next) {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).render('admin/standard-product-form', {
        title: 'Novo Produto Standard',
        produto: null,
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { nome, descricao, categoria, preco, destaque, ativo } = req.body;
    await prisma.standardProduct.create({
      data: {
        nome,
        descricao,
        categoria,
        preco: parseOptionalPrice(preco),
        destaque: destaque === 'on',
        ativo: ativo === 'on',
        imagem_url: req.file ? `/images/uploads/${req.file.filename}` : null,
      },
    });

    req.session.flash = { type: 'success', message: 'Produto standard criado com sucesso!' };
    return res.redirect('/admin/standard-products');
  } catch (error) {
    next(error);
  }
}

/**
 * Formulário de edição de produto standard (GET)
 */
async function editarProdutoStandardForm(req, res, next) {
  try {
    const produto = await prisma.standardProduct.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!produto) {
      req.session.flash = { type: 'error', message: 'Produto standard não encontrado.' };
      return res.redirect('/admin/standard-products');
    }

    res.render('admin/standard-product-form', {
      title: 'Editar Produto Standard',
      produto,
      errors: [],
      formData: {},
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Atualizar produto standard (PUT)
 */
async function atualizarProdutoStandard(req, res, next) {
  try {
    const errors = validationResult(req);
    const id = parseInt(req.params.id);

    if (!errors.isEmpty()) {
      const produto = await prisma.standardProduct.findUnique({ where: { id } });
      return res.status(400).render('admin/standard-product-form', {
        title: 'Editar Produto Standard',
        produto,
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { nome, descricao, categoria, preco, destaque, ativo } = req.body;
    const updateData = {
      nome,
      descricao,
      categoria,
      preco: parseOptionalPrice(preco),
      destaque: destaque === 'on',
      ativo: ativo === 'on',
    };

    if (req.file) {
      updateData.imagem_url = `/images/uploads/${req.file.filename}`;
    }

    await prisma.standardProduct.update({
      where: { id },
      data: updateData,
    });

    req.session.flash = { type: 'success', message: 'Produto standard atualizado com sucesso!' };
    return res.redirect('/admin/standard-products');
  } catch (error) {
    next(error);
  }
}

/**
 * Eliminar produto standard (DELETE)
 */
async function eliminarProdutoStandard(req, res, next) {
  try {
    await prisma.standardProduct.delete({
      where: { id: parseInt(req.params.id) },
    });

    req.session.flash = { type: 'success', message: 'Produto standard eliminado com sucesso!' };
    return res.redirect('/admin/standard-products');
  } catch (error) {
    next(error);
  }
}

/**
 * Alternar estado de destaque do produto standard (PATCH)
 */
async function toggleDestaqueProdutoStandard(req, res, next) {
  try {
    const produto = await prisma.standardProduct.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    if (!produto) {
      req.session.flash = { type: 'error', message: 'Produto standard não encontrado.' };
      return res.redirect('/admin/standard-products');
    }

    await prisma.standardProduct.update({
      where: { id: produto.id },
      data: { destaque: !produto.destaque },
    });

    req.session.flash = {
      type: 'success',
      message: `Destaque ${!produto.destaque ? 'ativado' : 'desativado'} com sucesso!`,
    };
    return res.redirect('/admin/standard-products');
  } catch (error) {
    next(error);
  }
}

/**
 * Listar reservas (GET)
 */
async function listarReservas(req, res, next) {
  try {
    const { data, status, tipo } = req.query;
    const filtros = {};

    if (data) {
      const dataFiltro = new Date(data);
      dataFiltro.setHours(0, 0, 0, 0);
      const proximoDia = new Date(dataFiltro);
      proximoDia.setDate(proximoDia.getDate() + 1);
      filtros.data_hora = { gte: dataFiltro, lt: proximoDia };
    }
    if (status) filtros.status = status;
    if (tipo) filtros.tipo = tipo;

    const reservas = await prisma.reservation.findMany({
      where: filtros,
      orderBy: { data_hora: 'desc' },
      include: { user: true },
    });

    res.render('admin/reservations', {
      title: 'Gerir Reservas',
      reservas,
      filtros: { data: data || '', status: status || '', tipo: tipo || '' },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Atualizar estado da reserva (PATCH)
 */
async function atualizarStatusReserva(req, res, next) {
  try {
    const { status } = req.body;
    const validStatuses = ['pendente', 'confirmada', 'concluida', 'cancelada'];

    if (!validStatuses.includes(status)) {
      req.session.flash = { type: 'error', message: 'Estado inválido.' };
      return res.redirect('/admin/reservations');
    }

    await prisma.reservation.update({
      where: { id: parseInt(req.params.id) },
      data: { status },
    });

    req.session.flash = { type: 'success', message: 'Estado da reserva atualizado!' };

    // Redirecionar para a página de origem
    const referer = req.get('Referer');
    if (referer && referer.includes('/staff')) {
      return res.redirect('/staff');
    }
    return res.redirect('/admin/reservations');
  } catch (error) {
    next(error);
  }
}

/**
 * Listar utilizadores (GET)
 */
async function listarUtilizadores(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      where: {
        role: { in: ['admin', 'funcionario'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.render('admin/users', {
      title: 'Gerir Utilizadores',
      users,
      errors: [],
      formData: {},
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Criar novo utilizador (POST)
 */
async function criarUtilizador(req, res, next) {
  try {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      const users = await prisma.user.findMany({
        where: { role: { in: ['admin', 'funcionario'] } },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(400).render('admin/users', {
        title: 'Gerir Utilizadores',
        users,
        errors: errors.array(),
        formData: req.body,
      });
    }

    const { nome, email, role } = req.body;

    // Verificar se o email já existe
    const existente = await prisma.user.findUnique({ where: { email } });
    if (existente) {
      const users = await prisma.user.findMany({
        where: { role: { in: ['admin', 'funcionario'] } },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(400).render('admin/users', {
        title: 'Gerir Utilizadores',
        users,
        errors: [{ msg: 'Este email já está registado.' }],
        formData: req.body,
      });
    }

    // Gerar palavra-passe temporária
    const passwordTemp = crypto.randomBytes(12).toString('hex');
    const password_hash = await bcrypt.hash(passwordTemp, SALT_ROUNDS);

    await prisma.user.create({
      data: { nome, email, password_hash, role: role || 'funcionario' },
    });

    // Enviar credenciais por email
    try {
      await enviarCredenciaisFuncionario(nome, email, passwordTemp);
    } catch (emailError) {
      console.error('Erro ao enviar credenciais:', emailError.message);
    }

    req.session.flash = { type: 'success', message: `Utilizador "${nome}" criado com sucesso!` };
    return res.redirect('/admin/users');
  } catch (error) {
    next(error);
  }
}

/**
 * Eliminar utilizador (DELETE)
 */
async function eliminarUtilizador(req, res, next) {
  try {
    const id = parseInt(req.params.id);

    // Não permitir eliminar o próprio utilizador
    if (id === req.session.userId) {
      req.session.flash = { type: 'error', message: 'Não pode eliminar a sua própria conta.' };
      return res.redirect('/admin/users');
    }

    await prisma.user.delete({
      where: { id },
    });

    req.session.flash = { type: 'success', message: 'Utilizador eliminado com sucesso!' };
    return res.redirect('/admin/users');
  } catch (error) {
    next(error);
  }
}

module.exports = {
  dashboard,
  gerarQRCode,
  listarMenu,
  novoPratoForm,
  criarPrato,
  editarPratoForm,
  atualizarPrato,
  eliminarPrato,
  togglePrato,
  listarProdutosStandard,
  novoProdutoStandardForm,
  criarProdutoStandard,
  editarProdutoStandardForm,
  atualizarProdutoStandard,
  eliminarProdutoStandard,
  toggleDestaqueProdutoStandard,
  listarReservas,
  atualizarStatusReserva,
  listarUtilizadores,
  criarUtilizador,
  eliminarUtilizador,
};
