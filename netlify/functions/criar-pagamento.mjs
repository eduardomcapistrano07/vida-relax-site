// Vida Relax: cria o pagamento no Mercado Pago (Checkout Pro) e devolve o endereço
// para onde o cliente é levado para pagar.
// Os preços ficam AQUI, no servidor: o navegador só diz o modelo e a forma de pagamento,
// então ninguém consegue mudar o valor pelo navegador.
// A chave do Mercado Pago fica na variável de ambiente MP_ACCESS_TOKEN da Netlify
// (nunca no código). Sem ela, o checkout responde 503 e a página manda para o WhatsApp.

const PRODUTOS = {
  'aura':                   { titulo: 'iRest Aura', cartao: 15900, pix: 14310 },
  'aura-bege-branco':       { titulo: 'iRest Aura - Bege com Branco', cartao: 15900, pix: 14310 },
  'quantum':                { titulo: 'iRest Quantum', cartao: 22900, pix: 20500 },
  'maesthron':              { titulo: 'iRest Maesthron', cartao: 54900, pix: 49410 },
  'maesthron-branco-bege':  { titulo: 'iRest Maesthron - Branco com Bege', cartao: 54900, pix: 49410 },
  'maesthron-branco-cinza': { titulo: 'iRest Maesthron - Branco com Cinza', cartao: 54900, pix: 49410 },
};

// Venda online só com frete grátis já anunciado no site (SC e SP).
// Outros estados: a página manda para o WhatsApp, onde o frete é calculado caso a caso.
const ESTADOS_ONLINE = ['SC', 'SP'];
const PARCELAS_MAX = 10;

function resposta(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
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

  const produto = PRODUTOS[dados.modelo];
  const forma = dados.forma === 'pix' ? 'pix' : dados.forma === 'cartao' ? 'cartao' : null;
  const uf = limpar(dados.uf, 2).toUpperCase();
  const nome = limpar(dados.nome, 80);
  const email = limpar(dados.email, 120);
  const telefone = limpar(dados.telefone, 20).replace(/\D/g, '');
  const cep = limpar(dados.cep, 9).replace(/\D/g, '');

  if (!produto || !forma) return resposta(400, { erro: 'modelo' });
  if (!ESTADOS_ONLINE.includes(uf)) return resposta(400, { erro: 'estado' });
  if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || telefone.length < 10 || cep.length !== 8) {
    return resposta(400, { erro: 'contato' });
  }

  const site = process.env.URL || 'https://vidarelaxpoltronas.com.br';
  const base = (process.env.CONTEXT === 'production' ? site : (process.env.DEPLOY_PRIME_URL || site));
  const pedido = 'VR-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const valor = forma === 'pix' ? produto.pix : produto.cartao;

  // Pix: esconde cartão e boleto. Cartão: esconde Pix e boleto, até 10 parcelas.
  // O "sem juros" (vendedor absorve o custo) é ligado no painel do Mercado Pago, não aqui.
  const metodos = forma === 'pix'
    ? { excluded_payment_types: [{ id: 'credit_card' }, { id: 'debit_card' }, { id: 'prepaid_card' }, { id: 'ticket' }], installments: 1 }
    : { excluded_payment_types: [{ id: 'bank_transfer' }, { id: 'ticket' }, { id: 'atm' }], installments: PARCELAS_MAX, default_installments: PARCELAS_MAX };

  const partes = nome.split(/\s+/);
  const preferencia = {
    items: [{
      id: dados.modelo,
      title: produto.titulo + (forma === 'pix' ? ' (Pix, 10% off)' : ''),
      description: 'Poltrona de massagem ' + produto.titulo + '. Frete grátis com entrega.',
      category_id: 'home',
      quantity: 1,
      currency_id: 'BRL',
      unit_price: valor,
    }],
    payer: {
      name: partes[0],
      surname: partes.slice(1).join(' ') || undefined,
      email,
      phone: { area_code: telefone.slice(0, 2), number: telefone.slice(2) },
      address: { zip_code: cep },
    },
    payment_methods: metodos,
    back_urls: {
      success: base + '/checkout/obrigado/?status=aprovado',
      pending: base + '/checkout/obrigado/?status=pendente',
      failure: base + '/checkout/obrigado/?status=recusado',
    },
    auto_return: 'approved',
    external_reference: pedido,
    statement_descriptor: 'VIDA RELAX',
    metadata: { modelo: dados.modelo, forma, uf, cep },
    expires: true,
    expiration_date_to: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  };

  let r;
  try {
    r = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Idempotency-Key': pedido },
      body: JSON.stringify(preferencia),
    });
  } catch (e) {
    return resposta(502, { erro: 'mercado_pago' });
  }
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok || !corpo.init_point) {
    console.error('Mercado Pago recusou a preferência', r.status, JSON.stringify(corpo).slice(0, 500));
    return resposta(502, { erro: 'mercado_pago' });
  }
  return resposta(200, { url: corpo.init_point, pedido, valor });
};

export const config = { path: '/api/criar-pagamento' };
