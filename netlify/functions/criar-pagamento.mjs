// Vida Relax: cria o pagamento no Mercado Pago (Checkout Pro, API de Orders) e devolve o endereço
// para onde o cliente é levado para pagar.
// Os preços ficam AQUI, no servidor: o navegador só diz o modelo e a forma de pagamento,
// então ninguém consegue mudar o valor pelo navegador.
// A chave do Mercado Pago fica na variável de ambiente MP_ACCESS_TOKEN da Netlify
// (nunca no código). Sem ela, o checkout responde 503 e a página manda para o WhatsApp.

const PRODUTOS = {
  'aura':                   { titulo: 'iRest Aura - Azul', cartao: 15900, pix: 14310 },
  'aura-bege-branco':       { titulo: 'iRest Aura - Branca', cartao: 15900, pix: 14310 },
  'quantum':                { titulo: 'iRest Quantum - Azul', cartao: 22900, pix: 20500 },
  'quantum-preta':          { titulo: 'iRest Quantum - Preta', cartao: 22900, pix: 20500 },
  'maesthron':              { titulo: 'iRest Maesthron - Preto com Marrom', cartao: 54900, pix: 49410 },
  'maesthron-branco-bege':  { titulo: 'iRest Maesthron - Branco com Bege', cartao: 54900, pix: 49410 },
  'maesthron-branco-cinza': { titulo: 'iRest Maesthron - Branco com Cinza', cartao: 54900, pix: 49410 },
};

// Venda online só com frete grátis já anunciado no site (SC e SP).
// Outros estados: a página manda para o WhatsApp, onde o frete é calculado caso a caso.
const ESTADOS_ONLINE = ['SC', 'SP'];
const PARCELAS_MAX = 10;
const QTD_MAX_LINHA = 5;   // por modelo/cor
const QTD_MAX_TOTAL = 10;  // no carrinho inteiro; acima disso, WhatsApp

function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function cpfValido(c) {
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let soma = 0;
    for (let i = 0; i < t; i++) soma += +c[i] * (t + 1 - i);
    if (((soma * 10) % 11) % 10 !== +c[t]) return false;
  }
  return true;
}

function limpar(texto, max) {
  return String(texto || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
}

export default async (req) => {
  if (req.method !== 'POST') return resposta(405, { erro: 'metodo' });

  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return resposta(503, { erro: 'checkout_desligado' });

  let dados;
  try { dados = await req.json(); } catch (e) { return resposta(400, { erro: 'dados' }); }

  // Carrinho: [{ modelo, qtd }]. Aceita também o formato antigo ({ modelo }).
  const brutos = Array.isArray(dados.itens) ? dados.itens : (dados.modelo ? [{ modelo: dados.modelo, qtd: 1 }] : []);
  const juntos = {};
  for (const it of brutos.slice(0, 20)) {
    const q = Math.floor(Number(it && it.qtd));
    if (!it || !PRODUTOS[it.modelo] || !(q >= 1 && q <= QTD_MAX_LINHA)) return resposta(400, { erro: 'modelo' });
    juntos[it.modelo] = (juntos[it.modelo] || 0) + q;
  }
  const linhas = Object.keys(juntos).map((m) => ({ modelo: m, qtd: juntos[m], produto: PRODUTOS[m] }));
  const unidades = linhas.reduce((n, l) => n + l.qtd, 0);
  if (!linhas.length || unidades > QTD_MAX_TOTAL || linhas.some((l) => l.qtd > QTD_MAX_LINHA)) return resposta(400, { erro: 'modelo' });
  const forma = dados.forma === 'pix' ? 'pix' : dados.forma === 'cartao' ? 'cartao' : null;
  const uf = limpar(dados.uf, 2).toUpperCase();
  const nome = limpar(dados.nome, 80);
  const email = limpar(dados.email, 120);
  let telefone = limpar(dados.telefone, 20).replace(/\D/g, '');
  if (telefone.length > 11 && telefone.startsWith('55')) telefone = telefone.slice(2); // tira o +55
  const cep = limpar(dados.cep, 9).replace(/\D/g, '');
  const cpf = limpar(dados.cpf, 14).replace(/\D/g, '');
  const rua = limpar(dados.rua, 100);
  const numero = limpar(dados.numero, 10);
  const complemento = limpar(dados.complemento, 60);
  const bairro = limpar(dados.bairro, 55);
  const cidade = limpar(dados.cidade, 40);

  if (!forma) return resposta(400, { erro: 'modelo' });
  if (!ESTADOS_ONLINE.includes(uf)) return resposta(400, { erro: 'estado' });
  if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || telefone.length < 10 || cep.length !== 8 || !cpfValido(cpf)) {
    return resposta(400, { erro: 'contato' });
  }
  if (!rua || !numero || !bairro || !cidade) return resposta(400, { erro: 'endereco' });

  const site = process.env.URL || 'https://vidarelaxpoltronas.com.br';
  const base = (process.env.CONTEXT === 'production' ? site : (process.env.DEPLOY_PRIME_URL || site));
  const pedido = 'VR-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const valor = linhas.reduce((t, l) => t + l.qtd * (forma === 'pix' ? l.produto.pix : l.produto.cartao), 0);

  // API de Orders do Checkout Pro (POST /v1/orders), que substitui a de Preferences.
  // Pix: bloqueia cartão e boleto. Cartão: bloqueia Pix e boleto, até 10 parcelas sem juros.
  const pagamento = forma === 'pix'
    ? { not_allowed_types: ['credit_card', 'debit_card', 'prepaid_card', 'ticket', 'atm'], max_installments: 1 }
    : { not_allowed_types: ['bank_transfer', 'ticket', 'atm'], max_installments: PARCELAS_MAX,
        installments: { interest_free: { type: 'range', values: [1, PARCELAS_MAX] } } };

  const partes = nome.split(/\s+/);
  const descricao = linhas.map((l) => (l.qtd > 1 ? l.qtd + 'x ' : '') + l.produto.titulo).join(', ');
  const pedidoMp = {
    type: 'online',
    processing_mode: 'manual',
    capture_mode: 'automatic_async',
    total_amount: valor.toFixed(2),
    external_reference: pedido,
    expiration_time: 'P1D',
    description: limpar('Poltronas de massagem: ' + descricao + '. Frete grátis com entrega.', 250),
    payer: {
      email,
      first_name: partes[0],
      last_name: partes.slice(1).join(' ') || undefined,
      phone: { area_code: telefone.slice(0, 2), number: telefone.slice(2) },
      identification: { type: 'CPF', number: cpf },
      address: { zip_code: cep, street_name: rua, street_number: numero, complement: complemento || undefined, neighborhood: bairro, city: cidade, state: uf },
    },
    items: linhas.map((l) => ({
      title: l.produto.titulo + (forma === 'pix' ? ' (Pix, 10% off)' : ''),
      quantity: l.qtd,
      unit_price: (forma === 'pix' ? l.produto.pix : l.produto.cartao).toFixed(2),
      external_code: l.modelo,
      category_id: 'home',
      warranty: true,
    })),
    config: {
      statement_descriptor: 'VIDA RELAX',
      online: {
        success_url: base + '/checkout/obrigado/?status=aprovado&pedido=' + pedido,
        pending_url: base + '/checkout/obrigado/?status=pendente&pedido=' + pedido,
        failure_url: base + '/checkout/obrigado/?status=recusado&pedido=' + pedido,
        auto_return: 'approved',
      },
      payment_method: pagamento,
    },
  };

  // Em 11/12 o Mercado Pago recusou o "sem juros" pela API ("invalid installment_type").
  // Então: tenta com o sem juros; se recusar por isso, cria a order sem essa parte e o
  // parcelamento segue o que estiver configurado na conta do Mercado Pago.
  async function criar(corpoPedido, chave) {
    const r = await fetch('https://api.mercadopago.com/v1/orders', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Idempotency-Key': chave },
      body: JSON.stringify(corpoPedido),
    });
    return { r, corpo: await r.json().catch(() => ({})) };
  }

  let res;
  try {
    res = await criar(pedidoMp, pedido);
    if (!res.r.ok && /installment/i.test(JSON.stringify(res.corpo)) && pagamento.installments) {
      console.error('Mercado Pago recusou o sem juros; tentando sem ele', res.r.status, JSON.stringify(res.corpo).slice(0, 400));
      delete pagamento.installments;
      res = await criar(pedidoMp, pedido + '-2');
    }
  } catch (e) {
    return resposta(502, { erro: 'mercado_pago' });
  }
  const corpo = res.corpo;
  if (!res.r.ok || !corpo.checkout_url) {
    console.error('Mercado Pago recusou a order', res.r.status, JSON.stringify(corpo).slice(0, 800));
    return resposta(502, { erro: 'mercado_pago' });
  }
  return resposta(200, { url: corpo.checkout_url, pedido, valor });
};

export const config = { path: '/api/criar-pagamento' };
