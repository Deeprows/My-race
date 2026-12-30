// Cloudflare Worker that confirms a Paystack payment before the game adds coins.
// Secrets/vars: PAYSTACK_SECRET (secret), ALLOWED_ORIGIN (e.g. https://deeprows.github.io), CURRENCY (e.g. NGN).
// Keep PACKS in step with public/store-config.json. Amounts are in whole currency units.
const PACKS = { c130: [130, 1500], c550: [550, 6000], c1040: [1040, 10000], c2130: [2130, 20000], c5700: [5700, 50000] };

export default {
  async fetch(req, env) {
    const headers = { 'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN, 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json' };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    if (req.method !== 'POST') return reply({ ok: false }, 405);
    const { reference, wallet } = await req.json().catch(() => ({}));
    if (!/^[\w.=-]{6,100}$/.test(reference || '')) return reply({ ok: false }, 400);
    const res = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), { headers: { Authorization: 'Bearer ' + env.PAYSTACK_SECRET } });
    if (!res.ok) return reply({ ok: false }, 502);
    const { data } = await res.json();
    let meta = data?.metadata; if (typeof meta === 'string') { try { meta = JSON.parse(meta); } catch { meta = null; } }
    const pack = PACKS[meta?.pack];
    const good = data?.status === 'success' && pack && data.currency === env.CURRENCY && data.amount === pack[1] * 100 && meta.wallet === wallet;
    return good ? reply({ ok: true, coins: pack[0] }) : reply({ ok: false }, 402);
  }
};
