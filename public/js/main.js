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
});
