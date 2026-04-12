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
 * Helper para criar agente autenticado.
 * Faz GET para obter CSRF token, depois POST para login.
 */
async function authenticatedAgent(role = 'funcionario') {
  const agent = request.agent(app);

  const getRes = await agent.get('/auth/login');
  const csrfToken = extractCsrfToken(getRes.text);

  prisma.user.findUnique.mockResolvedValueOnce({
    id: 1,
    nome: 'Staff Teste',
    email: 'staff@test.com',
    password_hash: 'hashed',
    role: role,
  });

  await agent
    .post('/auth/login')
    .type('form')
    .send({ _csrf: csrfToken, email: 'staff@test.com', password: 'correct' });

  return agent;
}

/**
 * Helper to get a CSRF token from an authenticated agent.
 * Uses /reservar which always renders a form with _csrf.
 */
async function getCsrfToken(agent) {
  const res = await agent.get('/reservar');
  return extractCsrfToken(res.text);
}

describe('Rotas de Staff', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Proteção de rotas', () => {
    it('deve redirecionar para login quando não autenticado', async () => {
      const res = await request(app).get('/staff');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/auth/login');
    });
  });

  describe('Dashboard (autenticado como funcionário)', () => {
    it('deve retornar 200 no dashboard do staff', async () => {
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('funcionario');
      const res = await agent.get('/staff');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Painel do Funcion');
      expect(res.text).toContain('Métricas operacionais');
    });

    it('deve aplicar filtros de período, estado e tipo no dashboard', async () => {
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('funcionario');
      const res = await agent.get('/staff?period=7d&status=confirmada&tipo=mesa');

      expect(res.status).toBe(200);
      expect(prisma.reservation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'confirmada',
            tipo: 'mesa',
            data_hora: expect.objectContaining({
              gte: expect.any(Date),
              lt: expect.any(Date),
            }),
          }),
        })
      );
    });
  });

  describe('Dashboard (autenticado como admin)', () => {
    it('admin deve conseguir aceder ao painel do staff', async () => {
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('admin');
      const res = await agent.get('/staff');
      expect(res.status).toBe(200);
    });
  });

  describe('Atualizar estado da reserva', () => {
    it('funcionário deve poder confirmar reserva', async () => {
      prisma.reservation.update.mockResolvedValue({ id: 1, status: 'confirmada' });
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('funcionario');
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/staff/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'confirmada' });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/staff');
    });

    it('funcionário deve poder concluir reserva', async () => {
      prisma.reservation.update.mockResolvedValue({ id: 1, status: 'concluida' });
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('funcionario');
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/staff/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'concluida' });

      expect(res.status).toBe(302);
    });

    it('funcionário NÃO deve poder cancelar reserva', async () => {
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('funcionario');
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/staff/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'cancelada' });

      expect(res.status).toBe(302);
      // Não deve chamar update do Prisma
      expect(prisma.reservation.update).not.toHaveBeenCalled();
    });

    it('admin pode alterar qualquer estado no staff', async () => {
      prisma.reservation.update.mockResolvedValue({ id: 1, status: 'cancelada' });
      prisma.reservation.findMany.mockResolvedValue([]);

      const agent = await authenticatedAgent('admin');
      const csrfToken = await getCsrfToken(agent);
      const res = await agent
        .patch('/staff/reservations/1/status')
        .type('form')
        .send({ _csrf: csrfToken, status: 'cancelada' });

      expect(res.status).toBe(302);
      expect(prisma.reservation.update).toHaveBeenCalled();
    });
  });

  describe('Controlo de acesso baseado em papel', () => {
    it('cliente não deve aceder ao painel staff', async () => {
      const agent = request.agent(app);

      const getRes = await agent.get('/auth/login');
      const csrfToken = extractCsrfToken(getRes.text);

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 3,
        nome: 'Cliente',
        email: 'cli@test.com',
        password_hash: 'hashed',
        role: 'cliente',
      });

      await agent
        .post('/auth/login')
        .type('form')
        .send({ _csrf: csrfToken, email: 'cli@test.com', password: 'correct' });

      const res = await agent.get('/staff');
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/');
    });
  });
});
