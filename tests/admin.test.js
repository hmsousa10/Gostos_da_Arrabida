const request = require('supertest');

// Mock do Prisma
jest.mock('../config/database', () => ({
  user: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  dailyMenu: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
  },
  standardProduct: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  reservation: {
    findMany: jest.fn().mockResolvedValue([]),
    update: jest.fn(),
    count: jest.fn().mockResolvedValue(0),
  },
  $connect: jest.fn(),
  $disconnect: jest.fn(),
}));

jest.mock('../config/email', () => ({
  enviarConfirmacaoReserva: jest.fn().mockResolvedValue({}),
  enviarCredenciaisFuncionario: jest.fn().mockResolvedValue({}),
  getTransporter: jest.fn(),
}));

jest.mock('bcrypt', () => ({
  compare: jest.fn().mockResolvedValue(true),
  hash: jest.fn().mockResolvedValue('hashed_password'),
}));

const app = require('../app');
const prisma = require('../config/database');

function extractCsrfToken(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : null;
}

/**
 * Helper para criar agente autenticado com sessão de admin.
 * Faz GET para obter CSRF token, depois POST para login.
 */
async function authenticatedAgent(role = 'admin') {
  const agent = request.agent(app);

  // GET login page to establish session and get CSRF token
  const getRes = await agent.get('/auth/login');
  const csrfToken = extractCsrfToken(getRes.text);

  // Simular login
  prisma.user.findUnique.mockResolvedValueOnce({
    id: 1,
    nome: 'Admin Teste',
    email: 'admin@test.com',
    password_hash: 'hashed',
    role: role,
  });

  await agent
    .post('/auth/login')
    .type('form')
    .send({ _csrf: csrfToken, email: 'admin@test.com', password: 'correct' });

  return agent;
}

/**
 * Helper to get a CSRF token from an authenticated agent.
 */
async function getCsrfToken(agent) {
  const res = await agent.get('/admin/menu/new');
  return extractCsrfToken(res.text);
}

describe('Rotas de Administração', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Proteção de rotas', () => {
    it('deve redirecionar para login quando não autenticado', async () => {
      const res = await request(app).get('/admin');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/auth/login');
    });

    it('deve redirecionar para login em /admin/menu', async () => {
      const res = await request(app).get('/admin/menu');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/auth/login');
    });

    it('deve redirecionar para login em /admin/reservations', async () => {
      const res = await request(app).get('/admin/reservations');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/auth/login');
    });

    it('deve redirecionar para login em /admin/users', async () => {
      const res = await request(app).get('/admin/users');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/auth/login');
    });
  });

  describe('Dashboard (autenticado como admin)', () => {
    it('deve retornar 200 no dashboard', async () => {
      prisma.reservation.count.mockResolvedValue(0);
      prisma.dailyMenu.count.mockResolvedValue(0);

      const agent = await authenticatedAgent();
      const res = await agent.get('/admin');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Painel de Administra');
    });
  });

  describe('QR Code', () => {
    it('deve retornar imagem PNG do QR Code', async () => {
      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/qrcode');
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('image/png');
    });
  });

  describe('Gestão de Ementa', () => {
    it('deve listar a ementa', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/menu');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Gerir Ementa');
    });

    it('deve mostrar formulário de novo prato', async () => {
      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/menu/new');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Novo Prato');
    });

    it('deve criar um novo prato com dados válidos', async () => {
      prisma.dailyMenu.create.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post('/admin/menu')
        .type('form')
        .send({
          _csrf: csrfToken,
          nome_prato: 'Sopa teste',
          descricao: 'Descrição teste',
          categoria: 'Sopa',
          data_disponivel: '2026-12-25',
          preco: '2.50',
        });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/menu');
    });

    it('deve criar prato com multipart/form-data e token CSRF na query', async () => {
      prisma.dailyMenu.create.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post(`/admin/menu?_csrf=${encodeURIComponent(csrfToken)}`)
        .field('nome_prato', 'Sopa multipart')
        .field('descricao', 'Descrição multipart')
        .field('categoria', 'Sopa')
        .field('data_disponivel', '2026-12-25')
        .field('preco', '3.50');

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/menu');
    });

    it('deve atualizar prato com multipart/form-data e method override sem erro de CSRF', async () => {
      prisma.dailyMenu.update.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post(`/admin/menu/1?_method=PUT&_csrf=${encodeURIComponent(csrfToken)}`)
        .field('nome_prato', 'Prato editado')
        .field('descricao', 'Descrição editada')
        .field('categoria', 'Prato Principal')
        .field('data_disponivel', '2026-12-26')
        .field('preco', '9.90');

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/menu');
    });

    it('deve retornar erro ao criar prato sem nome', async () => {
      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post('/admin/menu')
        .type('form')
        .send({
          _csrf: csrfToken,
          descricao: 'Descrição',
          categoria: 'Sopa',
          data_disponivel: '2026-12-25',
        });

      expect(res.status).toBe(400);
    });

    it('deve eliminar um prato', async () => {
      prisma.dailyMenu.delete.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .delete('/admin/menu/1')
        .set('x-csrf-token', csrfToken);
      expect(res.status).toBe(302);
    });

    it('deve alternar estado ativo de um prato', async () => {
      prisma.dailyMenu.findUnique.mockResolvedValue({ id: 1, ativo: true });
      prisma.dailyMenu.update.mockResolvedValue({ id: 1, ativo: false });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/admin/menu/1/toggle')
        .set('x-csrf-token', csrfToken);
      expect(res.status).toBe(302);
    });
  });

  describe('Gestão de Reservas', () => {
    it('deve listar reservas', async () => {
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/reservations');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Gerir Reservas');
    });

    it('deve atualizar estado da reserva', async () => {
      prisma.reservation.update.mockResolvedValue({ id: 1, status: 'confirmada' });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/admin/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'confirmada' });

      expect(res.status).toBe(302);
    });

    it('deve rejeitar estado inválido', async () => {
      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/admin/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'invalido' });

      expect(res.status).toBe(302);
    });
  });

  describe('Gestão de Produtos Standard', () => {
    it('deve listar produtos standard', async () => {
      prisma.standardProduct.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/standard-products');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Gerir Produtos Standard');
    });

    it('deve mostrar formulário de novo produto standard', async () => {
      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/standard-products/new');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Novo Produto Standard');
    });

    it('deve criar um novo produto standard com dados válidos', async () => {
      prisma.standardProduct.create.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post('/admin/standard-products')
        .type('form')
        .send({
          _csrf: csrfToken,
          nome: 'Croissant',
          descricao: 'Folhado artesanal',
          categoria: 'Padaria',
          preco: '1.20',
          ativo: 'on',
          destaque: 'on',
        });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/standard-products');
    });

    it('deve criar produto standard com multipart/form-data e token CSRF na query', async () => {
      prisma.standardProduct.create.mockResolvedValue({ id: 1 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post(`/admin/standard-products?_csrf=${encodeURIComponent(csrfToken)}`)
        .field('nome', 'Produto Multipart')
        .field('descricao', 'Descrição multipart')
        .field('categoria', 'Padaria')
        .field('preco', '2.10')
        .field('ativo', 'on')
        .field('destaque', 'on');

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/standard-products');
    });

    it('deve alternar destaque de um produto standard', async () => {
      prisma.standardProduct.findUnique.mockResolvedValue({ id: 1, destaque: false });
      prisma.standardProduct.update.mockResolvedValue({ id: 1, destaque: true });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/admin/standard-products/1/toggle-destaque')
        .set('x-csrf-token', csrfToken);

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/standard-products');
    });
  });

  describe('Gestão de Utilizadores', () => {
    it('deve listar utilizadores', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent();
      const res = await agent.get('/admin/users');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Gerir Utilizadores');
    });

    it('deve criar novo utilizador com dados válidos', async () => {
      prisma.user.create.mockResolvedValue({ id: 2 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      // Mock depois do login para não consumir durante a autenticação
      prisma.user.findUnique.mockResolvedValueOnce(null); // email não existe
      const res = await agent
        .post('/admin/users')
        .type('form')
        .send({
          _csrf: csrfToken,
          nome: 'Novo Func',
          email: 'func@test.com',
          role: 'funcionario',
        });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin/users');
    });

    it('deve retornar erro ao criar utilizador sem nome', async () => {
      prisma.user.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .post('/admin/users')
        .type('form')
        .send({
          _csrf: csrfToken,
          email: 'func@test.com',
          role: 'funcionario',
        });

      expect(res.status).toBe(400);
    });

    it('deve eliminar utilizador', async () => {
      prisma.user.delete.mockResolvedValue({ id: 2 });

      const agent = await authenticatedAgent();
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .delete('/admin/users/2')
        .set('x-csrf-token', csrfToken);
      expect(res.status).toBe(302);
    });
  });
});
