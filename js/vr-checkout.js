/* Vida Relax — checkout do Mercado Pago (página /checkout/ e /checkout/obrigado/).
   Os valores aqui são só para mostrar na tela. O valor cobrado vem do servidor
   (netlify/functions/criar-pagamento.mjs). */
(function () {
  var WA = 'https://wa.me/5548991324458?text=';
  /* Cada cor é um código próprio (o mesmo que o servidor conhece). */
  var PRODUTOS = {
    'aura':                   { grupo: 'aura', nome: 'iRest Aura', cor: 'Azul', cartao: 15900, pix: 14310, img: '/img/optimized/ab66170794012747.webp' },
    'aura-bege-branco':       { grupo: 'aura', nome: 'iRest Aura', cor: 'Branca', cartao: 15900, pix: 14310, img: '/img/optimized/0739b0eeb5a6960f.webp' },
    'quantum':                { grupo: 'quantum', nome: 'iRest Quantum', cor: 'Azul', cartao: 22900, pix: 20500, img: '/img/optimized/fb8448012b82493f.webp' },
    'quantum-preta':          { grupo: 'quantum', nome: 'iRest Quantum', cor: 'Preta', cartao: 22900, pix: 20500, img: '/img/optimized/quantum-preta.webp' },
    'maesthron':              { grupo: 'maesthron', nome: 'iRest Maesthron', cor: 'Preto com Marrom', cartao: 54900, pix: 49410, img: '/img/optimized/8bb4c702907d4f6b.webp' },
    'maesthron-branco-bege':  { grupo: 'maesthron', nome: 'iRest Maesthron', cor: 'Branco com Bege', cartao: 54900, pix: 49410, img: '/img/optimized/282f5e77a67b935c.webp' },
    'maesthron-branco-cinza': { grupo: 'maesthron', nome: 'iRest Maesthron', cor: 'Branco com Cinza', cartao: 54900, pix: 49410, img: '/img/optimized/e97a500c18bfcaaf.webp' }
  };
  var QTD_MAX_LINHA = 5, QTD_MAX_TOTAL = 10;
  function reais(v) { return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function evento(nome, dados) { if (typeof gtag === 'function') gtag('event', nome, dados); }
  function guardar(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function ler(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function titulo(id) { var p = PRODUTOS[id]; return p.nome + ' — ' + p.cor; }
  function cpfValido(c) {
    c = String(c).replace(/\D/g, '');
    if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
    for (var t = 9; t < 11; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += +c[i] * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== +c[t]) return false;
    }
    return true;
  }
  function coresDo(grupo) { return Object.keys(PRODUTOS).filter(function (k) { return PRODUTOS[k].grupo === grupo; }); }
  var params = new URLSearchParams(location.search);

  /* Carrinho guardado no navegador: [{ id, qtd }] */
  function lerCarrinho() {
    var c;
    try { c = JSON.parse(localStorage.getItem('vr_carrinho') || '[]'); } catch (e) { c = []; }
    return (Array.isArray(c) ? c : []).filter(function (i) { return i && PRODUTOS[i.id] && i.qtd >= 1; })
      .map(function (i) { return { id: i.id, qtd: Math.min(QTD_MAX_LINHA, Math.floor(i.qtd)) }; });
  }
  function salvarCarrinho(c) { try { localStorage.setItem('vr_carrinho', JSON.stringify(c)); } catch (e) {} }
  function unidades(c) { return c.reduce(function (n, i) { return n + i.qtd; }, 0); }
  function adicionar(c, id) {
    if (unidades(c) >= QTD_MAX_TOTAL) return false;
    for (var k = 0; k < c.length; k++) if (c[k].id === id) { if (c[k].qtd >= QTD_MAX_LINHA) return false; c[k].qtd++; return true; }
    c.push({ id: id, qtd: 1 });
    return true;
  }

  /* ---------- Página de checkout (carrinho) ---------- */
  var form = document.getElementById('ck-form');
  if (form) {
    var carrinho = lerCarrinho();
    var vindo = params.get('modelo');
    if (PRODUTOS[vindo]) {
      /* Veio do botão "Comprar online": entra no carrinho uma vez só (recarregar a página não soma de novo). */
      if (!carrinho.some(function (i) { return i.id === vindo; })) adicionar(carrinho, vindo);
      salvarCarrinho(carrinho);
      document.getElementById('ck-voltar').href = '/poltronas/irest-' + vindo + '/';
      if (history.replaceState) history.replaceState(null, '', location.pathname);
    }

    var lista = document.getElementById('ck-itens');
    var aviso = document.getElementById('ck-aviso');
    var botao = document.getElementById('ck-pagar');
    var uf = document.getElementById('ck-u');
    var cep = document.getElementById('ck-c');

    function formaAtual() { return (form.querySelector('input[name="forma"]:checked') || {}).value || 'pix'; }
    function total(forma) { return carrinho.reduce(function (t, i) { return t + i.qtd * PRODUTOS[i.id][forma === 'pix' ? 'pix' : 'cartao']; }, 0); }
    function resumoTexto() { return carrinho.map(function (i) { return (i.qtd > 1 ? i.qtd + 'x ' : '') + titulo(i.id); }).join(', '); }

    function desenhar() {
      salvarCarrinho(carrinho);
      if (!carrinho.length) {
        lista.innerHTML = '<p class="ck-vazio">Seu carrinho está vazio. Escolha uma poltrona abaixo.</p>';
      } else {
        lista.innerHTML = carrinho.map(function (it, n) {
          var p = PRODUTOS[it.id], cores = coresDo(p.grupo);
          var blocoCor = cores.length > 1
            ? '<fieldset class="ck-cores"><legend>Cor</legend>' + cores.map(function (k) {
                return '<label class="ck-cor"><input type="radio" name="cor-' + n + '" value="' + k + '"' + (k === it.id ? ' checked' : '') + ' data-linha="' + n + '">' +
                  '<img src="' + PRODUTOS[k].img + '" alt="" loading="lazy">' + esc(PRODUTOS[k].cor) + '</label>';
              }).join('') + '</fieldset>'
            : '<p class="ck-cor-unica">Cor: ' + esc(p.cor) + '</p>';
          return '<div class="ck-item">' +
            '<img src="' + p.img + '" alt="' + esc(titulo(it.id)) + '">' +
            '<div><h3>' + esc(p.nome) + '</h3>' +
            '<p class="ck-item-preco">' + reais(p.pix) + ' no Pix ou ' + reais(p.cartao) + ' no cartão (cada)</p>' + blocoCor +
            '<div class="ck-linha"><span class="ck-qtd" aria-label="Quantidade">' +
              '<button type="button" data-menos="' + n + '" aria-label="Menos uma"' + (it.qtd <= 1 ? ' disabled' : '') + '>−</button>' +
              '<span>' + it.qtd + '</span>' +
              '<button type="button" data-mais="' + n + '" aria-label="Mais uma"' + (it.qtd >= QTD_MAX_LINHA || unidades(carrinho) >= QTD_MAX_TOTAL ? ' disabled' : '') + '>+</button></span>' +
              '<button type="button" class="ck-remover" data-remover="' + n + '">Remover</button></div>' +
            '</div></div>';
        }).join('');
      }
      var tPix = total('pix'), tCartao = total('cartao');
      document.getElementById('ck-tot-pix').textContent = reais(tPix);
      document.getElementById('ck-tot-cartao').textContent = reais(tCartao);
      document.getElementById('ck-totais').hidden = !carrinho.length;
      document.getElementById('ck-pix').textContent = 'Pix: ' + reais(tPix);
      document.getElementById('ck-cartao').textContent = 'Cartão: ' + reais(tCartao);
      document.getElementById('ck-parcelas').textContent = 'em até 10x de ' + reais(tCartao / 10) + ' sem juros';
      document.title = carrinho.length ? 'Comprar ' + resumoTexto() + ' | Vida Relax' : 'Seu carrinho | Vida Relax';
      botao.disabled = !carrinho.length;
    }

    lista.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mais != null) adicionar(carrinho, carrinho[+b.dataset.mais].id);
      else if (b.dataset.menos != null) { var it = carrinho[+b.dataset.menos]; if (it.qtd > 1) it.qtd--; }
      else if (b.dataset.remover != null) carrinho.splice(+b.dataset.remover, 1);
      desenhar();
    });
    lista.addEventListener('change', function (e) {
      var r = e.target;
      if (r.name && r.name.indexOf('cor-') === 0) {
        var n = +r.dataset.linha, novo = r.value;
        var outra = -1;
        carrinho.forEach(function (i, k) { if (k !== n && i.id === novo) outra = k; });
        if (outra >= 0) { /* mesma cor já está no carrinho: junta as duas linhas */
          carrinho[outra].qtd = Math.min(QTD_MAX_LINHA, carrinho[outra].qtd + carrinho[n].qtd);
          carrinho.splice(n, 1);
        } else carrinho[n].id = novo;
        desenhar();
      }
    });
    document.getElementById('ck-add-btn').addEventListener('click', function () {
      var g = document.getElementById('ck-add-sel').value;
      if (!adicionar(carrinho, coresDo(g)[0])) {
        mostrar('Para mais de ' + QTD_MAX_TOTAL + ' poltronas, ou mais de ' + QTD_MAX_LINHA + ' iguais, ' +
          linkWa('Olá! Quero comprar várias poltronas pelo site.', 'fale com a gente no WhatsApp') + '.', false);
      }
      desenhar();
    });
    form.addEventListener('change', function (e) { if (e.target.name === 'forma') desenhar(); });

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
        linkWa('Olá! Quero comprar ' + (resumoTexto() || 'uma poltrona') + ' e moro fora de SC e SP. Meu CEP é ' + cep.value + '.', 'fale com a gente no WhatsApp') + '.', false);
    }
    uf.addEventListener('change', function () { if (uf.value === 'OUTRO') foraDaArea(); else mostrar(''); });
    var cpf = document.getElementById('ck-cpf');
    var ultimoCep = '';
    cpf.addEventListener('input', function () {
      var d = cpf.value.replace(/\D/g, '').slice(0, 11);
      cpf.value = d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
    });
    cep.addEventListener('input', function () {
      var d = cep.value.replace(/\D/g, '').slice(0, 8);
      cep.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
      if (d.length === 8 && d !== ultimoCep) {
        ultimoCep = d;
        /* Preenche rua, bairro, cidade e estado pelo CEP (ViaCEP). Se falhar, o cliente digita. */
        fetch('https://viacep.com.br/ws/' + d + '/json/').then(function (r) { return r.json(); }).then(function (j) {
          if (!j || j.erro) { mostrar('Não achamos esse CEP. Confira o número ou preencha o endereço.', true); return; }
          if (j.logradouro && !form.rua.value) form.rua.value = j.logradouro;
          if (j.bairro && !form.bairro.value) form.bairro.value = j.bairro;
          if (j.localidade) form.cidade.value = j.localidade;
          uf.value = (j.uf === 'SC' || j.uf === 'SP') ? j.uf : 'OUTRO';
          if (uf.value === 'OUTRO') foraDaArea(); else { mostrar(''); form.numero.focus(); }
        }).catch(function () {});
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!carrinho.length) return;
      var dados = {
        itens: carrinho.map(function (i) { return { modelo: i.id, qtd: i.qtd }; }),
        forma: formaAtual(),
        nome: form.nome.value.trim(),
        email: form.email.value.trim(),
        telefone: form.telefone.value.trim(),
        cpf: cpf.value.trim(),
        cep: cep.value.trim(),
        rua: form.rua.value.trim(),
        numero: form.numero.value.trim(),
        complemento: form.complemento.value.trim(),
        bairro: form.bairro.value.trim(),
        cidade: form.cidade.value.trim(),
        uf: uf.value
      };
      if (dados.uf === 'OUTRO') { foraDaArea(); return; }
      var falta = [];
      if (dados.nome.split(/\s+/).length < 2) falta.push('nome completo');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dados.email)) falta.push('e-mail');
      if (!cpfValido(dados.cpf)) falta.push('CPF');
      if (dados.telefone.replace(/\D/g, '').length < 10) falta.push('WhatsApp com DDD');
      if (dados.cep.replace(/\D/g, '').length !== 8) falta.push('CEP');
      if (!dados.uf) falta.push('estado');
      if (!dados.rua) falta.push('rua');
      if (!dados.numero) falta.push('número');
      if (!dados.bairro) falta.push('bairro');
      if (!dados.cidade) falta.push('cidade');
      if (falta.length) { mostrar('Confira: ' + falta.join(', ') + '.', true); return; }

      var preco = dados.forma === 'pix' ? 'pix' : 'cartao';
      var itensGa = carrinho.map(function (i) { return { item_id: i.id, item_name: titulo(i.id), price: PRODUTOS[i.id][preco], quantity: i.qtd }; });
      var valor = total(dados.forma);
      var texto = resumoTexto();
      evento('begin_checkout', { currency: 'BRL', value: valor, payment_type: dados.forma, items: itensGa });
      botao.disabled = true;
      botao.textContent = 'Abrindo o Mercado Pago...';
      mostrar('');
      fetch('/api/criar-pagamento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
        .then(function (res) {
          if (res.ok && res.j.url) {
            var endereco = dados.rua + ', ' + dados.numero + (dados.complemento ? ' (' + dados.complemento + ')' : '') + ' - ' + dados.bairro + ', ' + dados.cidade + '/' + dados.uf;
            var registro = {
              'form-name': 'pedido', 'subject': 'Novo pedido do site ' + res.j.pedido + ' - ' + reais(res.j.valor),
              pedido: res.j.pedido, situacao: 'Aguardando pagamento no Mercado Pago (confira no painel do Mercado Pago pelo código)',
              itens: texto, total: reais(res.j.valor), forma: dados.forma === 'pix' ? 'Pix' : 'Cartão (até 10x)',
              nome: dados.nome, cpf: dados.cpf, email: dados.email, telefone: dados.telefone, endereco: endereco, cep: dados.cep
            };
            /* Manda a cópia do pedido (Netlify Forms) e segue para o Mercado Pago; não espera mais que 2,5 s. */
            var ir = function () { location.href = res.j.url; };
            var t = setTimeout(ir, 2500);
            fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(registro).toString() })
              .then(function () { clearTimeout(t); ir(); }, function () { clearTimeout(t); ir(); });
            guardar('vr_pedido', { pedido: res.j.pedido, titulo: texto, endereco: dados.rua + ', ' + dados.numero + (dados.complemento ? ' (' + dados.complemento + ')' : '') + ' - ' + dados.bairro + ', ' + dados.cidade + '/' + dados.uf + ', CEP ' + dados.cep, valor: res.j.valor, forma: dados.forma, itens: itensGa });
            return;
          }
          throw res;
        })
        .catch(function () {
          botao.disabled = false;
          botao.textContent = 'Ir para o pagamento';
          mostrar('Não conseguimos abrir o pagamento agora. ' +
            linkWa('Olá! Tentei comprar ' + texto + ' pelo site e não consegui finalizar.', 'Finalize pelo WhatsApp') + ' que a gente ajuda.', true);
        });
    });

    desenhar();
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
    var msg = 'Olá! Acabei de fazer o pedido ' + codigo + (pedido.titulo ? ' (' + pedido.titulo + ')' : '') + ' pelo site.' + (pedido.endereco ? ' Endereço de entrega: ' + pedido.endereco + '.' : '');
    if (status === 'aprovado') {
      t.textContent = 'Pagamento aprovado. Obrigado!';
      try { localStorage.removeItem('vr_carrinho'); } catch (e) {}
      x.textContent = 'Seu pedido ' + codigo + ' está confirmado. Em breve a gente chama você no WhatsApp para combinar a entrega.';
      var transacao = pagamento || codigo;
      if (transacao && !ler('vr_purchase_' + transacao) && pedido.valor) {
        evento('purchase', { transaction_id: transacao, currency: 'BRL', value: pedido.valor, payment_type: pedido.forma,
          items: pedido.itens || [] });
        guardar('vr_purchase_' + transacao, 1);
      }
    } else if (status === 'pendente') {
      t.textContent = 'Pagamento em análise';
      x.textContent = 'O Mercado Pago ainda está confirmando o pagamento do pedido ' + codigo + '. Assim que aprovar, a gente chama você no WhatsApp.';
    } else if (status === 'recusado') {
      t.textContent = 'O pagamento não foi concluído';
      x.textContent = 'Nada foi cobrado. Você pode tentar de novo ou finalizar com a gente pelo WhatsApp.';
      msg = 'Olá! Tentei comprar' + (pedido.titulo ? ' ' + pedido.titulo : '') + ' pelo site e o pagamento não foi concluído.';
    }
    wa.href = WA + encodeURIComponent(msg);
  }
})();
