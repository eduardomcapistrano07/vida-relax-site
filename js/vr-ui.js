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

/* Fotos que ampliam ao clicar (links com a classe vr-zoom). */
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll('a.vr-zoom'));
  if (!links.length) return;
  var box = document.createElement('div');
  box.className = 'vr-lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Foto ampliada');
  box.innerHTML = '<img alt=""><button type="button" class="vr-lb-close" aria-label="Fechar">&times;</button>' +
    '<button type="button" class="vr-lb-prev" aria-label="Foto anterior">&lsaquo;</button>' +
    '<button type="button" class="vr-lb-next" aria-label="Próxima foto">&rsaquo;</button>';
  document.body.appendChild(box);
  var img = box.querySelector('img');
  var current = 0;
  var lastFocus = null;

  function show(i) {
    current = (i + links.length) % links.length;
    var a = links[current];
    img.src = a.getAttribute('href');
    var inner = a.querySelector('img');
    img.alt = inner ? inner.alt : '';
  }
  function open(i) {
    lastFocus = document.activeElement;
    show(i);
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    box.querySelector('.vr-lb-close').focus();
  }
  function close() {
    box.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  links.forEach(function (a, i) {
    a.addEventListener('click', function (e) { e.preventDefault(); open(i); });
  });
  box.querySelector('.vr-lb-close').addEventListener('click', close);
  box.querySelector('.vr-lb-prev').addEventListener('click', function () { show(current - 1); });
  box.querySelector('.vr-lb-next').addEventListener('click', function () { show(current + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
})();
