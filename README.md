# 🍞 Gostos d' Arrábida — Aplicação Web

Aplicação web Full-Stack para gestão da pastelaria e restaurante **Gostos d' Arrábida**, localizada em Vila Nova de Gaia, Portugal.

## 📋 Contexto do Negócio

O **Gostos d' Arrábida** é uma pastelaria e restaurante de referência local com as seguintes características:
- Abre diariamente às **07:00** (serviço de pequeno-almoço e almoço)
- **Morada:** Rua Fábrica da Lã 216 218, 4400-706 Vila Nova de Gaia
- **Telefone:** +351 22 403 6301
- **Google:** 4.5 estrelas (460+ avaliações)
- **Serviços:** dine-in, takeaway, delivery, Wi-Fi, estacionamento gratuito, acessível, esplanada
- **Especialidades:** pastelaria artesanal, pão fresco, ementas caseiras diárias

A aplicação serve dois públicos:
1. **Clientes** — consultar a ementa, fazer reservas/encomendas, ver destaques diários
2. **Equipa interna e administração** — gerir a ementa diária, tratar reservas, gerar QR codes para mesas

## 🚀 Funcionalidades

- **Página inicial** com secções Hero, Sobre Nós, Destaques, Serviços, Testemunhos e Contactos
- **Ementa digital** acessível por QR Code, otimizada para mobile
- **Sistema de reservas** com validação e confirmação por email
- **Painel de administração** com CRUD de ementa, gestão de reservas, utilizadores e QR Code
- **Painel de staff** para gestão rápida de reservas do dia
- **Autenticação segura** com bcrypt + sessões
- **Controlo de acesso** baseado em papéis (admin, funcionário, cliente)

## 🛠️ Pré-requisitos

- **Node.js** v18 ou superior
- **MySQL** 8.0 ou superior
- **npm** v9 ou superior
- **Prisma CLI** (instalado como devDependency)

## 📦 Instalação

```bash
# 1. Clonar o repositório
git clone https://github.com/hmsousa10/Gostos_da_Arrabida.git
cd Gostos_da_Arrabida

# 2. Instalar dependências
npm install

# 3. Configurar variáveis de ambiente
cp .env.example .env
# Editar o ficheiro .env com as suas credenciais

# 4. Criar a base de dados MySQL
mysql -u root -p -e "CREATE DATABASE arrabida_db;"

# 5. Executar migrações do Prisma
npx prisma migrate dev --name init

# 6. Popular a base de dados com dados iniciais
npm run db:seed
```

## ⚙️ Configuração do `.env`

```env
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000
DATABASE_URL="mysql://root:1234@localhost:3306/arrabida_db"
SESSION_SECRET=your_super_secret_session_key_here
EMAIL_HOST=smtp.ethereal.email
EMAIL_PORT=587
EMAIL_USER=your_ethereal_user
EMAIL_PASS=your_ethereal_password
EMAIL_FROM="Gostos d'Arrábida <noreply@gostos-arrabida.pt>"
```

**Nota:** Em desenvolvimento, o email utiliza automaticamente o serviço **Ethereal** para simular envios. O URL de pré-visualização é apresentado na consola.

## 🏃 Execução

```bash
# Desenvolvimento (com auto-reload)
npm run dev

# Produção
npm start
```

A aplicação estará disponível em `http://localhost:3000`.

### Credenciais do Admin Padrão
- **Email:** admin@gostos-arrabida.pt
- **Palavra-passe:** admin1234

## 🧪 Testes

```bash
# Executar todos os testes
npm test

# Executar testes com relatório de cobertura
npm run test:coverage
```

Os testes utilizam **Jest** + **Supertest** com o cliente Prisma mockado, não necessitando de base de dados.

## 📁 Estrutura do Projeto

```
gostos-arrabida-app/
├── config/
│   ├── database.js          # Singleton do cliente Prisma
│   └── email.js             # Configuração do Nodemailer
├── controllers/
│   ├── publicController.js  # Landing page, ementa, reservas
│   ├── authController.js    # Login, logout
│   ├── adminController.js   # Dashboard admin, CRUD ementa, QR, utilizadores
│   └── staffController.js   # Dashboard staff, atualizar reservas
├── middlewares/
│   ├── authMiddleware.js     # isAuthenticated, isAdmin, isStaff
│   └── uploadMiddleware.js   # Configuração Multer para imagens
├── models/                  # (Prisma gere os modelos via schema)
├── routes/
│   ├── publicRoutes.js
│   ├── authRoutes.js
│   ├── adminRoutes.js
│   └── staffRoutes.js
├── views/
│   ├── partials/            # Layout, navegação, rodapé
│   ├── public/              # Páginas públicas (index, menu, reservar)
│   ├── auth/                # Login
│   ├── admin/               # Painel de administração
│   └── staff/               # Painel do funcionário
├── public/
│   ├── css/custom.css       # Estilos personalizados
│   ├── images/uploads/      # Imagens carregadas (via multer)
│   └── js/main.js           # JavaScript do cliente
├── tests/                   # Testes Jest + Supertest
├── prisma/
│   ├── schema.prisma        # Schema da base de dados
│   └── seed.js              # Script de seed
├── .env.example
├── .gitignore
├── app.js                   # Configuração do Express (sem listen)
├── server.js                # Ponto de entrada (app.listen)
├── jest.config.js
└── package.json
```

## 🗃️ Base de Dados

### Modelos Prisma

- **User** — Utilizadores com papéis (admin, funcionario, cliente)
- **Reservation** — Reservas de mesa ou encomendas
- **DailyMenu** — Pratos da ementa diária

### Comandos da Base de Dados

```bash
npm run db:migrate    # Executar migrações
npm run db:seed       # Popular com dados iniciais
npm run db:studio     # Abrir Prisma Studio (interface visual)
```

## 🔒 Segurança

- Palavras-passe hashadas com **bcrypt** (salt rounds: 12)
- **Helmet** ativado em todas as rotas
- **express-session** com configuração segura
- Controlo de acesso baseado em papéis via middleware
- Validação server-side com **express-validator**
- Upload de ficheiros: validação de MIME type (JPG/PNG/WebP), máximo 5MB, nomes UUID

## 🔧 Resolução de Problemas

### Erro de ligação ao MySQL
```
Error: Can't reach database server at `localhost:3306`
```
**Solução:** Verifique se o MySQL está a correr e se as credenciais no `.env` estão corretas.

### Erro do Prisma Client
```
Error: @prisma/client did not initialize yet
```
**Solução:** Execute `npx prisma generate` para regenerar o cliente Prisma.

### Erro de sessões
```
Warning: connect.session() MemoryStore is not designed for a production environment
```
**Nota:** Em produção, utilize um store como `connect-redis` ou `express-mysql-session`.

### Imagens não aparecem
Verifique que a pasta `public/images/uploads/` existe e tem permissões de escrita.

## 📄 Licença

ISC
