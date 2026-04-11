const request = require('supertest');

// Mock do Prisma
jest.mock('../config/database', () => ({
  user: {
    findUnique: jest.fn(),
  },
  dailyMenu: {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
  },
  reservation: {
    findMany: jest.fn().mockResolvedValue([]),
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
  compare: jest.fn(),
  hash: jest.fn().mockResolvedValue('hashed_password'),
}));

const app = require('../app');
const prisma = require('../config/database');
const bcrypt = require('bcrypt');

function extractCsrfToken(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : null;
}

describe('Rotas de Autenticação', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /auth/login', () => {
    it('deve retornar 200 e mostrar o formulário de login', async () => {
      const res = await request(app).get('/auth/login');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Iniciar Sess');
    });
  });

  describe('POST /auth/login', () => {
    it('deve retornar erro de validação com campos vazios', async () => {
      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken });

      expect(res.status).toBe(400);
    });

    it('deve retornar erro com credenciais inválidas', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'test@test.com', password: 'wrong' });

      expect(res.status).toBe(401);
      expect(res.text).toContain('incorretos');
    });

    it('deve retornar erro com palavra-passe errada', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        nome: 'Admin',
        email: 'admin@test.com',
        password_hash: 'hashed',
        role: 'admin',
      });
      bcrypt.compare.mockResolvedValue(false);

      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'admin@test.com', password: 'wrong' });

      expect(res.status).toBe(401);
    });

    it('deve redirecionar admin para /admin após login', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        nome: 'Admin',
        email: 'admin@test.com',
        password_hash: 'hashed',
        role: 'admin',
      });
      bcrypt.compare.mockResolvedValue(true);

      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'admin@test.com', password: 'correct' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/admin');
    });

    it('deve redirecionar funcionário para /staff após login', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 2,
        nome: 'Funcionario',
        email: 'func@test.com',
        password_hash: 'hashed',
        role: 'funcionario',
      });
      bcrypt.compare.mockResolvedValue(true);

      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'func@test.com', password: 'correct' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/staff');
    });

    it('deve redirecionar cliente para / após login', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 3,
        nome: 'Cliente',
        email: 'cli@test.com',
        password_hash: 'hashed',
        role: 'cliente',
      });
      bcrypt.compare.mockResolvedValue(true);

      const agent = request.agent(app);
      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'cli@test.com', password: 'correct' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/');
    });
  });

  describe('GET /auth/logout', () => {
    it('deve redirecionar para / após logout', async () => {
      const res = await request(app).get('/auth/logout');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/');
    });
  });
});
