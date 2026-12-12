exports.handler = async (event) => {
  const SUPABASE_URL = 'https://hypkxnzjljqlryxsixyp.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh5cGt4bnpqbGpxbHJ5eHNpeHlwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzQzODQsImV4cCI6MjExMTU1MDM4NH0.UOkq8cd-jbS5KqwSDgy4HLzcgeOSzYhFGrUGMgoyru0';
  const RESEND_KEY = process.env.RESEND_API_KEY;

  if (!RESEND_KEY) {
    return { statusCode: 500, body: JSON.stringify({ error: 'RESEND_API_KEY not set' }) };
  }

  const headers = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY };

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const from = weekAgo.toISOString().split('T')[0];
  const to = now.toISOString().split('T')[0];

  try {
    const producersRes = await fetch(SUPABASE_URL + '/rest/v1/vendors?select=id,name,email&email=not.is.null', { headers });
    const producers = await producersRes.json();

    let sent = 0;
    for (const p of producers) {
      if (!p.email) continue;

      const salesRes = await fetch(SUPABASE_URL + '/rest/v1/sale_items?vendor_id=eq.' + p.id + '&select=line_total,quantity', { headers });
      const sales = await salesRes.json();

      if (!Array.isArray(sales) || !sales.length) continue;

      const totalSales = sales.reduce((s, i) => s + Number(i.line_total || 0), 0);
      const totalUnits = sales.reduce((s, i) => s + Number(i.quantity || 0), 0);

      const html = `<h2>Weekly Summary for ${p.name}</h2><p>Period: ${from} to ${to}</p><p>Total Sales: $${totalSales.toFixed(2)}</p><p>Units Sold: ${totalUnits}</p>`;

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + RESEND_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Farm Fresh Montana <info@farmfreshmt.com>',
          to: [p.email],
          subject: 'Weekly Sales Summary',
          html
        })
      });
      sent++;
    }

    return { statusCode: 200, body: JSON.stringify({ sent }) };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
