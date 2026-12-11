/* Vida Relax — checkout do Mercado Pago (página /checkout/ e /checkout/obrigado/).
   Os valores aqui são só para mostrar na tela. O valor cobrado vem do servidor
   (netlify/functions/criar-pagamento.mjs). */
(function () {
  var WA = 'https://wa.me/5548991324458?text=';
  var PRODUTOS = {
    'aura':                   { nome: 'iRest Aura', cor: '', cartao: 15900, pix: 14310, img: '/img/optimized/ab66170794012747.webp' },
    'aura-bege-branco':       { nome: 'iRest Aura', cor: 'Bege com Branco', cartao: 15900, pix: 14310, img: '/img/optimized/0739b0eeb5a6960f.webp' },
    'quantum':                { nome: 'iRest Quantum', cor: '', cartao: 22900, pix: 20500, img: '/img/optimized/fb8448012b82493f.webp' },
    'maesthron':              { nome: 'iRest Maesthron', cor: '', cartao: 54900, pix: 49410, img: '/img/optimized/8bb4c702907d4f6b.webp' },
    'maesthron-branco-bege':  { nome: 'iRest Maesthron', cor: 'Branco com Bege', cartao: 54900, pix: 49410, img: '/img/optimized/282f5e77a67b935c.webp' },
    'maesthron-branco-cinza': { nome: 'iRest Maesthron', cor: 'Branco com Cinza', cartao: 54900, pix: 49410, img: '/img/optimized/e97a500c18bfcaaf.webp' }
  };
  function reais(v) { return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function evento(nome, dados) { if (typeof gtag === 'function') gtag('event', nome, dados); }
  function guardar(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function ler(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  var params = new URLSearchParams(location.search);

  /* ---------- Página de checkout ---------- */
  var form = document.getElementById('ck-form');
  if (form) {
    var id = params.get('modelo');
    if (!PRODUTOS[id]) id = 'aura';
    var p = PRODUTOS[id];
    var titulo = p.nome + (p.cor ? ' — ' + p.cor : '');
    document.title = 'Comprar ' + titulo + ' | Vida Relax';
    document.getElementById('ck-nome').textContent = titulo;
    document.getElementById('ck-img').src = p.img;
    document.getElementById('ck-img').alt = titulo;
    document.getElementById('ck-preco').textContent = reais(p.pix) + ' no Pix ou ' + reais(p.cartao) + ' em até 10x sem juros';
    document.getElementById('ck-pix').textContent = 'Pix: ' + reais(p.pix);
    document.getElementById('ck-cartao').textContent = 'Cartão: ' + reais(p.cartao);
    document.getElementById('ck-parcelas').textContent = 'em até 10x de ' + reais(p.cartao / 10) + ' sem juros';
    document.getElementById('ck-voltar').href = '/poltronas/irest-' + id + '/';

    var aviso = document.getElementById('ck-aviso');
    var botao = document.getElementById('ck-pagar');
    var uf = document.getElementById('ck-u');
    var cep = document.getElementById('ck-c');

    function mostrar(html, erro) {
      aviso.innerHTML = html;
      aviso.classList.toggle('ck-erro', !!erro);
      aviso.hidden = !html;
    }
    function linkWa(msg, texto) {
      return '<a href="' + WA + encodeURIComponent(msg) + '" target="_blank" rel="noopener">' + texto + '</a>';
    }
    function foraDaArea() {
      mostrar('A compra online é para Santa Catarina e São Paulo, onde o frete é grátis. Para outros estados, o frete é calculado pela sua cidade: ' +
        linkWa('Olá! Quero comprar a ' + titulo + ' e moro fora de SC e SP. Meu CEP é ' + cep.value + '.', 'fale com a gente no WhatsApp') + '.', false);
    }
    uf.addEventListener('change', function () { if (uf.value === 'OUTRO') foraDaArea(); else mostrar(''); });
    cep.addEventListener('input', function () {
      var d = cep.value.replace(/\D/g, '').slice(0, 8);
      cep.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var dados = {
        modelo: id,
        forma: (form.querySelector('input[name="forma"]:checked') || {}).value,
        nome: form.nome.value.trim(),
        email: form.email.value.trim(),
        telefone: form.telefone.value.trim(),
        cep: cep.value.trim(),
        uf: uf.value
      };
      if (dados.uf === 'OUTRO') { foraDaArea(); return; }
      var falta = [];
      if (dados.nome.split(/\s+/).length < 2) falta.push('nome completo');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dados.email)) falta.push('e-mail');
      if (dados.telefone.replace(/\D/g, '').length < 10) falta.push('WhatsApp com DDD');
      if (dados.cep.replace(/\D/g, '').length !== 8) falta.push('CEP');
      if (!dados.uf) falta.push('estado');
      if (falta.length) { mostrar('Confira: ' + falta.join(', ') + '.', true); return; }

      var valor = dados.forma === 'pix' ? p.pix : p.cartao;
      evento('begin_checkout', { currency: 'BRL', value: valor, payment_type: dados.forma, items: [{ item_id: id, item_name: titulo, price: valor, quantity: 1 }] });
      botao.disabled = true;
      botao.textContent = 'Abrindo o Mercado Pago...';
      mostrar('');
      fetch('/api/criar-pagamento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.ok && res.j.url) {
            guardar('vr_pedido', { pedido: res.j.pedido, id: id, titulo: titulo, valor: res.j.valor, forma: dados.forma });
            location.href = res.j.url;
            return;
          }
          throw res;
        })
        .catch(function () {
          botao.disabled = false;
          botao.textContent = 'Ir para o pagamento';
          mostrar('Não conseguimos abrir o pagamento agora. ' +
            linkWa('Olá! Tentei comprar a ' + titulo + ' pelo site e não consegui finalizar.', 'Finalize pelo WhatsApp') + ' que a gente ajuda.', true);
        });
    });
  }

  /* ---------- Página de retorno ---------- */
  var fim = document.getElementById('ck-fim');
  if (fim) {
    var status = params.get('status');
    var pagamento = params.get('payment_id') || params.get('collection_id') || params.get('order_id') || '';
    var ref = params.get('external_reference') || '';
    var pedido = ler('vr_pedido') || {};
    var t = document.getElementById('ck-titulo');
    var x = document.getElementById('ck-texto');
    var wa = document.getElementById('ck-wa');
    var codigo = ref || params.get('pedido') || pedido.pedido || '';
    var msg = 'Olá! Acabei de fazer o pedido ' + codigo + (pedido.titulo ? ' da ' + pedido.titulo : '') + ' pelo site.';
    if (status === 'aprovado') {
      t.textContent = 'Pagamento aprovado. Obrigado!';
      x.textContent = 'Seu pedido ' + codigo + ' está confirmado. Em breve a gente chama você no WhatsApp para combinar a entrega.';
      var transacao = pagamento || codigo;
      if (transacao && !ler('vr_purchase_' + transacao) && pedido.valor) {
        evento('purchase', { transaction_id: transacao, currency: 'BRL', value: pedido.valor, payment_type: pedido.forma,
          items: [{ item_id: pedido.id, item_name: pedido.titulo, price: pedido.valor, quantity: 1 }] });
        guardar('vr_purchase_' + transacao, 1);
      }
    } else if (status === 'pendente') {
      t.textContent = 'Pagamento em análise';
      x.textContent = 'O Mercado Pago ainda está confirmando o pagamento do pedido ' + codigo + '. Assim que aprovar, a gente chama você no WhatsApp.';
    } else if (status === 'recusado') {
      t.textContent = 'O pagamento não foi concluído';
      x.textContent = 'Nada foi cobrado. Você pode tentar de novo ou finalizar com a gente pelo WhatsApp.';
      msg = 'Olá! Tentei comprar' + (pedido.titulo ? ' a ' + pedido.titulo : '') + ' pelo site e o pagamento não foi concluído.';
    }
    wa.href = WA + encodeURIComponent(msg);
  }
})();
