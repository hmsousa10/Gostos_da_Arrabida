const QRCode = require('qrcode');

function menuDate(date = new Date()) {
  // A coluna MySQL DATE guarda o dia civil, sem hora nem fuso horário.
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
}

function menuUrl() {
  const baseUrl = process.env.APP_URL || 'http://localhost:3000';
  return `${baseUrl.replace(/\/+$/, '')}/menu`;
}

async function sendMenuQr(_req, res, next) {
  try {
    const image = await QRCode.toBuffer(menuUrl(), {
      type: 'png',
      width: 400,
      margin: 4,
      color: { dark: '#8B4513', light: '#FFF8F0' },
    });

    res.set('Content-Type', 'image/png');
    res.set('Content-Disposition', 'inline; filename="qrcode-menu.png"');
    res.send(image);
  } catch (error) {
    next(error);
  }
}

module.exports = { menuDate, menuUrl, sendMenuQr };
