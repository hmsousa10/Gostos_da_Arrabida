const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const { menuDate } = require('../lib/menu');

const pratos = [
  {
    nome_prato: 'Sopa de abóbora assada',
    descricao: 'Creme de abóbora com sementes tostadas.',
    categoria: 'Sopa',
    preco: 2.80,
  },
  {
    nome_prato: 'Bacalhau à Brás',
    descricao: 'Bacalhau desfiado, batata palha, ovo e azeitonas.',
    categoria: 'Prato Principal',
    preco: 10.50,
  },
  {
    nome_prato: 'Arroz de cogumelos',
    descricao: 'Arroz cremoso com cogumelos salteados e ervas frescas.',
    categoria: 'Prato Principal',
    preco: 8.90,
  },
  {
    nome_prato: 'Limonada de hortelã',
    descricao: 'Limonada da casa com folhas de hortelã.',
    categoria: 'Bebida',
    preco: 2.50,
  },
];

async function seedMenu(tx, hoje) {
  const dias = Array.from({ length: 7 }, (_, offset) => {
    const data = menuDate(hoje);
    data.setUTCDate(data.getUTCDate() + offset);
    return data;
  });
  const existentes = await tx.dailyMenu.findMany({
    where: { data_disponivel: { in: dias } },
    select: { data_disponivel: true, nome_prato: true },
  });
  const chaves = new Set(existentes.map((item) => `${item.data_disponivel.toISOString()}|${item.nome_prato}`));
  const emFalta = dias.flatMap((data) => pratos
    .filter((prato) => !chaves.has(`${data.toISOString()}|${prato.nome_prato}`))
    .map((prato) => ({ ...prato, data_disponivel: data })));

  if (emFalta.length) await tx.dailyMenu.createMany({ data: emFalta });
}

async function seedReservations(tx, hoje) {
  const almoco = new Date(hoje);
  almoco.setHours(12, 30, 0, 0);
  const fimDeTarde = new Date(hoje);
  fimDeTarde.setHours(16, 0, 0, 0);
  const reservas = [
    {
      nome_cliente: 'Mariana Exemplo',
      email_cliente: 'mariana@example.test',
      tipo: 'mesa',
      data_hora: almoco,
      numero_pessoas: 3,
      detalhes: 'Mesa de demonstração junto à janela.',
      status: 'pendente',
    },
    {
      nome_cliente: 'João Exemplo',
      email_cliente: 'joao@example.test',
      tipo: 'encomenda',
      data_hora: fimDeTarde,
      detalhes: 'Encomenda fictícia de seis pastéis de nata.',
      status: 'confirmada',
    },
  ];

  for (const reserva of reservas) {
    const existente = await tx.reservation.findFirst({
      where: { email_cliente: reserva.email_cliente, data_hora: reserva.data_hora },
      select: { id: true },
    });
    if (!existente) await tx.reservation.create({ data: reserva });
  }
}

async function main() {
  if (process.env.DEMO_MODE !== 'true') {
    throw new Error('O seed de demonstração requer DEMO_MODE=true.');
  }

  const prisma = new PrismaClient();
  try {
    const password_hash = await bcrypt.hash('demo-arrabida', 12);
    const hoje = new Date();

    await prisma.$transaction(async (tx) => {
      const contas = [
        { nome: 'Admin Demo', email: 'admin@example.test', role: 'admin' },
        { nome: 'Equipa Demo', email: 'equipa@example.test', role: 'funcionario' },
      ];
      for (const conta of contas) {
        await tx.user.upsert({
          where: { email: conta.email },
          create: { ...conta, password_hash },
          update: {},
        });
      }

      await seedMenu(tx, hoje);
      await seedReservations(tx, hoje);
    });
    console.log('Dados de demonstração disponíveis.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
