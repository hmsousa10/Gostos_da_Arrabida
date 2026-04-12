// Gostos d' Arrábida — JavaScript do cliente

document.addEventListener('DOMContentLoaded', function () {
  // Toggle do menu mobile
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', function () {
      mobileMenu.classList.toggle('hidden');
    });
  }

  // Auto-fechar flash messages após 5 segundos
  const flashMessages = document.querySelectorAll('[class*="bg-green-100"], [class*="bg-red-100"]');
  flashMessages.forEach(function (msg) {
    if (msg.closest('main') || msg.closest('.max-w-4xl')) {
      setTimeout(function () {
        msg.style.transition = 'opacity 0.5s';
        msg.style.opacity = '0';
        setTimeout(function () { msg.remove(); }, 500);
      }, 5000);
    }
  });

  // Slider de pratos na página inicial (3 por vez)
  const pratosSlider = document.querySelector('[data-pratos-slider]');
  if (pratosSlider) {
    const pratoCards = Array.from(pratosSlider.querySelectorAll('[data-prato-slide]'));
    const prevButton = pratosSlider.querySelector('[data-pratos-prev]');
    const nextButton = pratosSlider.querySelector('[data-pratos-next]');
    const itemsPorPagina = 3;
    const totalPaginas = Math.ceil(pratoCards.length / itemsPorPagina);
    let paginaAtual = 0;

    const updateSlider = function () {
      pratoCards.forEach(function (card, index) {
        const inicio = paginaAtual * itemsPorPagina;
        const fim = inicio + itemsPorPagina;
        card.classList.toggle('hidden', index < inicio || index >= fim);
      });

      if (prevButton) {
        prevButton.disabled = paginaAtual === 0;
        prevButton.setAttribute('aria-disabled', String(prevButton.disabled));
      }
      if (nextButton) {
        nextButton.disabled = paginaAtual >= totalPaginas - 1;
        nextButton.setAttribute('aria-disabled', String(nextButton.disabled));
      }
    };

    if (prevButton && nextButton && totalPaginas > 1) {
      prevButton.addEventListener('click', function () {
        paginaAtual = Math.max(paginaAtual - 1, 0);
        updateSlider();
      });
      nextButton.addEventListener('click', function () {
        paginaAtual = Math.min(paginaAtual + 1, totalPaginas - 1);
        updateSlider();
      });
    }

    updateSlider();
  }
});
