/* Vida Relax — barra fixa de WhatsApp nas páginas de produto (celular).
   Aparece depois que o botão principal "Falar no WhatsApp" sai da tela
   e some quando ele volta a aparecer. Sem biblioteca. */
(function () {
  var bar = document.getElementById('vr-buybar');
  if (!bar) return;
  var link = bar.querySelector('a');
  var mq = window.matchMedia('(max-width: 900px)');
  var visible = false;

  function setVisible(v) {
    if (v === visible) return;
    visible = v;
    bar.classList.toggle('is-visible', v);
    bar.setAttribute('aria-hidden', v ? 'false' : 'true');
    if (link) link.tabIndex = v ? 0 : -1;
  }

  function update() {
    if (!mq.matches) { document.body.classList.remove('has-buybar'); setVisible(false); return; }
    document.body.classList.add('has-buybar');
    // O bloco do produto é redesenhado pelo main.js, então o botão é buscado a cada vez.
    var buy = document.querySelector('.pdp-buy-row');
    var passed = buy ? buy.getBoundingClientRect().bottom < 0 : window.scrollY > 600;
    var lightbox = document.body.classList.contains('pdp-lightbox-open');
    setVisible(passed && !lightbox);
  }

  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
