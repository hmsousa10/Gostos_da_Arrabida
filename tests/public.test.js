const request = require('supertest');

// Mock do Prisma antes de importar a app
jest.mock('../config/database', () => ({
  dailyMenu: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
  standardProduct: {
    findMany: jest.fn(),
  },
  reservation: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  $connect: jest.fn(),
  $disconnect: jest.fn(),
}));

jest.mock('../config/email', () => ({
  enviarConfirmacaoReserva: jest.fn().mockResolvedValue({}),
  enviarCredenciaisFuncionario: jest.fn().mockResolvedValue({}),
  getTransporter: jest.fn(),
}));

const app = require('../app');
const prisma = require('../config/database');

function extractCsrfToken(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : null;
}

describe('Rotas Públicas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /', () => {
    it('deve retornar 200 e mostrar a página inicial', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);
      prisma.standardProduct.findMany.mockResolvedValue([]);

      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.text).toContain("Gostos d' Arrábida");
    });

    it('deve mostrar primeiro a ementa de hoje e depois os pratos fixos', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);
      prisma.standardProduct.findMany.mockResolvedValue([]);

      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.text.indexOf('Ementa de Hoje')).toBeLessThan(res.text.indexOf('Pratos Fixos em Destaque'));
    });

    it('deve mostrar produtos em destaque quando existem', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);
      prisma.standardProduct.findMany.mockResolvedValue([
        {
          id: 1,
          nome: 'Natas da Casa',
          descricao: 'Doce tradicional da casa',
          categoria: 'Sobremesa Destaque',
          preco: 2.50,
          imagem_url: null,
          ativo: true,
        },
      ]);

      const res = await request(app).get('/');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Natas da Casa');
      expect(res.text).toContain('As Nossas Sobremesas Fixas');
      expect(res.text).toContain('Ementa de Hoje');
      expect(res.text).toContain('Confeitaria');
    });
  });

  describe('GET /carta', () => {
    it('deve retornar 200 e mostrar a carta fixa', async () => {
      prisma.standardProduct.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const res = await request(app).get('/carta');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Carta Fixa');
    });
  });

  describe('GET /produtos', () => {
    it('deve retornar 200 e mostrar a montra', async () => {
      prisma.standardProduct.findMany.mockResolvedValue([]);

      const res = await request(app).get('/produtos');
      expect(res.status).toBe(200);
      expect(res.text).toContain('A Nossa Montra');
    });

    it('deve agrupar produtos por categoria', async () => {
      prisma.standardProduct.findMany.mockResolvedValue([
        {
          id: 1,
          nome: 'Pão quente',
          descricao: 'Pão do dia',
          categoria: 'Padaria',
          preco: 0.5,
          imagem_url: null,
          ativo: true,
        },
        {
          id: 2,
          nome: 'Bolo de Bolacha',
          descricao: 'Tradicional',
          categoria: 'Pastelaria Tradicional',
          preco: 2.5,
          imagem_url: null,
          ativo: true,
        },
      ]);

      const res = await request(app).get('/produtos');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Padaria');
      expect(res.text).toContain('Pastelaria Tradicional');
    });
  });

  describe('GET /menu', () => {
    it('deve retornar 200 e mostrar a ementa', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);

      const res = await request(app).get('/menu');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Ementa do Dia');
    });

    it('deve mostrar mensagem quando não há ementa', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([]);

      const res = await request(app).get('/menu');
      expect(res.status).toBe(200);
      expect(res.text).toContain('ainda não');
    });

    it('deve agrupar items por categoria', async () => {
      prisma.dailyMenu.findMany.mockResolvedValue([
        {
          id: 1,
          nome_prato: 'Sopa de Legumes',
          descricao: 'Sopa caseira',
          categoria: 'Sopa',
          preco: 2.50,
          imagem_url: null,
        },
        {
          id: 2,
          nome_prato: 'Bacalhau à Brás',
          descricao: 'Bacalhau',
          categoria: 'Prato Principal',
          preco: 8.50,
          imagem_url: null,
        },
      ]);

      const res = await request(app).get('/menu');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Sopa');
      expect(res.text).toContain('Prato Principal');
    });
  });

  describe('GET /reservar', () => {
    it('deve retornar 200 e mostrar o formulário de reserva', async () => {
      const res = await request(app).get('/reservar');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Fazer Reserva');
    });

    it('mantém a demonstração e o preenchimento fictício fora do site normal', async () => {
      await request(app).get('/demo').expect(404);
      await request(app).get('/demo/qrcode').expect(404);
      const res = await request(app).get('/reservar?exemplo=1').expect(200);
      expect(res.text).not.toContain('visitante@example.test');
    });
  });

  describe('GET /bolos', () => {
    it('deve retornar 200 e mostrar o formulário de bolos', async () => {
      const res = await request(app).get('/bolos');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Bolos Personalizados');
    });
  });

  describe('POST /bolos', () => {
    it('deve criar pedido de bolo válido e redirecionar', async () => {
      prisma.reservation.create.mockResolvedValue({
        id: 2,
        nome_cliente: 'Cliente Bolo',
        email_cliente: 'bolo@test.com',
        tipo: 'encomenda',
        status: 'pendente',
      });

      const agent = request.agent(app);
      const getRes = await agent.get('/bolos');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post(`/bolos?_csrf=${encodeURIComponent(csrfToken)}`)
        .field('nome', 'Cliente Bolo')
        .field('email', 'bolo@test.com')
        .field('telefone', '912345678')
        .field('data_hora', '2026-12-28T10:00')
        .field('tipo_evento', 'Aniversário')
        .field('sabor_preferido', 'Chocolate')
        .field('numero_pessoas', '20')
        .field('detalhes', 'Com nome no topo')
        .attach('imagem_referencia', Buffer.from('fake-image'), 'referencia.png');

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/bolos');
      expect(prisma.reservation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tipo: 'encomenda',
            nome_cliente: 'Cliente Bolo',
          }),
        })
      );
    });

    it('deve aceitar pedido sem imagem de referência e sem detalhes opcionais', async () => {
      prisma.reservation.create.mockResolvedValue({
        id: 3,
        nome_cliente: 'Cliente Bolo',
        email_cliente: 'bolo@test.com',
        tipo: 'encomenda',
        status: 'pendente',
      });

      const agent = request.agent(app);
      const getRes = await agent.get('/bolos');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post(`/bolos?_csrf=${encodeURIComponent(csrfToken)}`)
        .field('nome', 'Cliente Bolo')
        .field('email', 'bolo@test.com')
        .field('data_hora', '2026-12-28T10:00');

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/bolos');
      expect(prisma.reservation.create).toHaveBeenCalled();
    });
  });

  describe('POST /reservar', () => {
    it('deve retornar erro de validação com campos em falta', async () => {
      const agent = request.agent(app);
      const getRes = await agent.get('/reservar');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/reservar')
        .type('form')
        .send({ _csrf: csrfToken });

      expect(res.status).toBe(400);
      expect(res.text).toContain('obrigat');
    });

    it('deve criar reserva com dados válidos e redirecionar', async () => {
      prisma.reservation.create.mockResolvedValue({
        id: 1,
        nome_cliente: 'Teste',
        email_cliente: 'teste@test.com',
        tipo: 'mesa',
        data_hora: new Date('2026-12-25T12:00:00'),
        status: 'pendente',
      });

      const agent = request.agent(app);
      const getRes = await agent.get('/reservar');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/reservar')
        .type('form')
        .send({
          _csrf: csrfToken,
          nome: 'Teste',
          email: 'teste@test.com',
          tipo: 'mesa',
          data_hora: '2026-12-25T12:00',
          numero_pessoas: '4',
        });

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe('/reservar');
      expect(prisma.reservation.create).toHaveBeenCalled();
    });

    it('deve retornar erro com email inválido', async () => {
      const agent = request.agent(app);
      const getRes = await agent.get('/reservar');
      const csrfToken = extractCsrfToken(getRes.text);

      const res = await agent
        .post('/reservar')
        .type('form')
        .send({
          _csrf: csrfToken,
          nome: 'Teste',
          email: 'email-invalido',
          tipo: 'mesa',
          data_hora: '2026-12-25T12:00',
        });

      expect(res.status).toBe(400);
    });
  });

  describe('GET /pagina-inexistente', () => {
    it('deve retornar 404', async () => {
      const res = await request(app).get('/pagina-inexistente');
      expect(res.status).toBe(404);
    });
  });
});
