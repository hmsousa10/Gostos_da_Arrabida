const request = require('supertest');

jest.mock('../config/database', () => ({}));

let app;
beforeAll(() => {
  const demoMode = process.env.DEMO_MODE;
  process.env.DEMO_MODE = 'true';
  try {
    app = require('../app');
  } finally {
    if (demoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = demoMode;
  }
});

it('mostra o percurso de demonstração e serve o QR da ementa', async () => {
  const page = await request(app).get('/demo').expect(200);
  expect(page.text).toContain('href="/reservar?exemplo=1"');
  expect(page.text).toContain('href="/staff?period=7d"');
  expect(page.text).toContain('src="/demo/qrcode"');

  const qr = await request(app).get('/demo/qrcode').expect(200);
  expect(qr.type).toBe('image/png');
  expect(qr.body.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
});

it('preenche o formulário de reserva com dados fictícios a pedido', async () => {
  const filled = await request(app).get('/reservar?exemplo=1').expect(200);
  expect(filled.text).toContain('value="visitante@example.test"');
  expect(filled.text).toMatch(/value="\d{4}-\d{2}-\d{2}T12:30"/);

  const blank = await request(app).get('/reservar').expect(200);
  expect(blank.text).not.toContain('visitante@example.test');
});
