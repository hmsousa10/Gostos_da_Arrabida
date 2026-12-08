const nodemailer = require('nodemailer');

let transporter;

/**
 * Inicializa o transportador de email.
 * A demonstração usa Mailpit. O desenvolvimento manual usa Ethereal.
 * Em produção, usa as credenciais SMTP definidas nas variáveis de ambiente.
 */
async function getTransporter() {
  if (transporter) return transporter;

  if (process.env.DEMO_MODE === 'true') {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'mailpit',
      port: Number(process.env.EMAIL_PORT || 1025),
      secure: false,
    });
  } else if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    // Criar conta de teste Ethereal
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      console.log('📧 Email configurado com Ethereal (desenvolvimento)');
      console.log(`   Utilizador: ${testAccount.user}`);
    } catch {
      // Fallback se Ethereal não estiver disponível
      transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST || 'smtp.ethereal.email',
        port: parseInt(process.env.EMAIL_PORT || '587'),
        secure: false,
        auth: {
          user: process.env.EMAIL_USER || '',
          pass: process.env.EMAIL_PASS || '',
        },
      });
    }
  } else {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT || '587'),
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  return transporter;
}

/**
 * Envia um email de confirmação de reserva.
 */
async function enviarConfirmacaoReserva(reserva) {
  const transport = await getTransporter();
  const fromAddress = process.env.EMAIL_FROM || "Gostos d'Arrábida <noreply@gostos-arrabida.pt>";
  const demoMode = process.env.DEMO_MODE === 'true';

  const tipoTexto = reserva.tipo === 'mesa' ? 'Reserva de Mesa' : 'Encomenda';
  const dataFormatada = new Date(reserva.data_hora).toLocaleString('pt-PT', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  const htmlContent = `
    <div style="font-family: 'Georgia', serif; max-width: 600px; margin: 0 auto; background-color: #FFF8F0; border: 1px solid #D4A574; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #8B4513; padding: 20px; text-align: center;">
        <h1 style="color: #FFF8F0; margin: 0; font-size: 24px;">🍞 Gostos d' Arrábida</h1>
        <p style="color: #D4A574; margin: 5px 0 0;">Pastelaria &amp; Restaurante</p>
      </div>
      <div style="padding: 30px;">
        <h2 style="color: #8B4513;">Confirmação de ${tipoTexto}</h2>
        <p>Olá <strong>${reserva.nome_cliente}</strong>,</p>
        <p>Recebemos o seu pedido de ${tipoTexto.toLowerCase()}. Aqui estão os detalhes:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr style="border-bottom: 1px solid #D4A574;">
            <td style="padding: 8px; font-weight: bold; color: #8B4513;">Tipo:</td>
            <td style="padding: 8px;">${tipoTexto}</td>
          </tr>
          <tr style="border-bottom: 1px solid #D4A574;">
            <td style="padding: 8px; font-weight: bold; color: #8B4513;">Data/Hora:</td>
            <td style="padding: 8px;">${dataFormatada}</td>
          </tr>
          ${reserva.numero_pessoas ? `
          <tr style="border-bottom: 1px solid #D4A574;">
            <td style="padding: 8px; font-weight: bold; color: #8B4513;">Nº Pessoas:</td>
            <td style="padding: 8px;">${reserva.numero_pessoas}</td>
          </tr>` : ''}
          ${reserva.detalhes ? `
          <tr style="border-bottom: 1px solid #D4A574;">
            <td style="padding: 8px; font-weight: bold; color: #8B4513;">Detalhes:</td>
            <td style="padding: 8px;">${reserva.detalhes}</td>
          </tr>` : ''}
        </table>
        <div style="background-color: #FFF3E0; padding: 15px; border-radius: 5px; border-left: 4px solid #E8A040;">
          <p style="margin: 0; color: #8B4513;"><strong>${demoMode
            ? 'Esta reserva é fictícia e foi criada para testar a aplicação.'
            : '⏰ Confirmaremos a sua reserva dentro de 2 horas.'}</strong></p>
        </div>
        <hr style="border: none; border-top: 1px solid #D4A574; margin: 20px 0;">
        ${demoMode ? '' : `<p style="color: #666; font-size: 14px;">
          📍 Rua Fábrica da Lã 216 218, 4400-706 Vila Nova de Gaia<br>
          📞 +351 22 403 6301<br>
          ⭐ 4.5 estrelas no Google (460+ avaliações)
        </p>`}
      </div>
      <div style="background-color: #8B4513; padding: 15px; text-align: center;">
        <p style="color: #D4A574; margin: 0; font-size: 12px;">© Gostos d' Arrábida — Todos os direitos reservados</p>
      </div>
    </div>
  `;

  const info = await transport.sendMail({
    from: fromAddress,
    to: reserva.email_cliente,
    subject: demoMode ? 'Confirmação de reserva de teste' : "Confirmação de Reserva — Gostos d' Arrábida",
    html: htmlContent,
  });

  // Em desenvolvimento, mostrar URL de pré-visualização
  if (process.env.NODE_ENV === 'development') {
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`📧 Pré-visualização do email: ${previewUrl}`);
    }
  }

  return info;
}

/**
 * Envia email com credenciais para novo funcionário.
 */
async function enviarCredenciaisFuncionario(nome, email, passwordTemp) {
  const transport = await getTransporter();
  const fromAddress = process.env.EMAIL_FROM || "Gostos d'Arrábida <noreply@gostos-arrabida.pt>";

  const htmlContent = `
    <div style="font-family: 'Georgia', serif; max-width: 600px; margin: 0 auto; background-color: #FFF8F0; border: 1px solid #D4A574; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #8B4513; padding: 20px; text-align: center;">
        <h1 style="color: #FFF8F0; margin: 0;">🍞 Gostos d' Arrábida</h1>
      </div>
      <div style="padding: 30px;">
        <h2 style="color: #8B4513;">Bem-vindo(a) à equipa!</h2>
        <p>Olá <strong>${nome}</strong>,</p>
        <p>Foi criada uma conta para si no sistema de gestão do Gostos d' Arrábida.</p>
        <div style="background-color: #FFF3E0; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Palavra-passe temporária:</strong> ${passwordTemp}</p>
        </div>
        <p style="color: #E53E3E;">⚠️ Por favor, altere a sua palavra-passe após o primeiro login.</p>
      </div>
    </div>
  `;

  const info = await transport.sendMail({
    from: fromAddress,
    to: email,
    subject: "Conta criada — Gostos d' Arrábida",
    html: htmlContent,
  });

  if (process.env.NODE_ENV === 'development') {
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`📧 Pré-visualização do email: ${previewUrl}`);
    }
  }

  return info;
}

module.exports = { getTransporter, enviarConfirmacaoReserva, enviarCredenciaisFuncionario };
