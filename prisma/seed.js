/**
 * Script de seed para criar o utilizador administrador inicial.
 *
 * Utilização: node prisma/seed.js
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const { menuDate } = require('../lib/menu');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 A iniciar seed da base de dados...');

  // Criar admin padrão
  const adminEmail = 'admin@gostos-arrabida.pt';
  const existente = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (!existente) {
    const password_hash = await bcrypt.hash('admin1234', 12);
    await prisma.user.create({
      data: {
        nome: 'Administrador',
        email: adminEmail,
        password_hash,
        role: 'admin',
      },
    });
    console.log('✅ Utilizador admin criado: admin@gostos-arrabida.pt / admin1234');
  } else {
    console.log('ℹ️  Utilizador admin já existe.');
  }

  // Criar dados de exemplo para a ementa
  const hoje = menuDate();

  const menuExistente = await prisma.dailyMenu.count({
    where: { data_disponivel: hoje },
  });

  if (menuExistente === 0) {
    await prisma.dailyMenu.createMany({
      data: [
        {
          nome_prato: 'Sopa de Legumes',
          descricao: 'Sopa caseira feita com legumes frescos da época.',
          categoria: 'Sopa',
          preco: 2.50,
          data_disponivel: hoje,
        },
        {
          nome_prato: 'Bacalhau à Brás',
          descricao: 'Receita tradicional portuguesa com bacalhau desfiado, batata palha e ovo.',
          categoria: 'Prato Principal',
          preco: 8.50,
          data_disponivel: hoje,
        },
        {
          nome_prato: 'Arroz de Pato',
          descricao: 'Arroz de pato no forno com chouriço e bacon.',
          categoria: 'Prato Principal',
          preco: 9.00,
          data_disponivel: hoje,
        },
        {
          nome_prato: 'Pastel de Nata',
          descricao: 'O clássico pastel de nata, feito artesanalmente.',
          categoria: 'Sobremesa',
          preco: 1.20,
          data_disponivel: hoje,
        },
        {
          nome_prato: 'Sumo de Laranja Natural',
          descricao: 'Sumo de laranja espremido na hora.',
          categoria: 'Bebida',
          preco: 2.00,
          data_disponivel: hoje,
        },
      ],
    });
    console.log('✅ Ementa de exemplo criada para hoje.');
  } else {
    console.log('ℹ️  Já existem pratos na ementa de hoje.');
  }

  console.log('🌱 Seed concluído!');
}

main()
  .catch((e) => {
    console.error('❌ Erro no seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
