// Kinshu Edtech form handler for Vercel (Vercel can't run contact.php).
// vercel.json rewrites /contact.php here, so the HTML forms work unchanged on both
// Hostinger (PHP) and Vercel (this function).
// Enquiries are created as leads in the Kinshu CRM (Supabase RPC submit_website_lead).
// The publishable key is public by design; the database only lets it call that RPC.

const CRM_RPC_URL = 'https://xrrntzztteecprqaudlu.supabase.co/rest/v1/rpc/submit_website_lead';
const CRM_KEY = process.env.CRM_PUBLISHABLE_KEY || 'sb_publishable_9-11BAGAUJEsC-snMXFs3w_S74HWti6';
const FAIL = 'Sorry, something went wrong. Please call or WhatsApp us on +91-859-572-3480.';

function field(form, key, max = 200) {
  const v = form.get(key);
  return typeof v === 'string' ? v.replace(/[\r\0]/g, '').trim().slice(0, max) : '';
}
const oneLine = (v) => v.replace(/\s+/g, ' ').trim();

function respond(request, ok, message, status = 200) {
  const ajax = (request.headers.get('x-requested-with') || '').toLowerCase() === 'xmlhttprequest';
  if (ajax) return Response.json({ ok, message }, { status, headers: { 'X-Robots-Tag': 'noindex' } });
  if (ok) return Response.redirect(new URL('/thank-you.html', request.url), 303);
  return new Response(`<p>${message}</p><p><a href="javascript:history.back()">Go back</a></p>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

export async function GET(request) {
  return Response.redirect(new URL('/contact.html', request.url), 303);
}

export async function POST(request) {
  let form;
  try { form = await request.formData(); } catch { return respond(request, false, FAIL, 400); }

  // Honeypot: real visitors never fill this hidden field.
  if (field(form, 'website') !== '') return respond(request, true, 'Thank you!');

  const type = field(form, 'form_type', 20) === 'newsletter' ? 'newsletter' : 'enquiry';
  const email = oneLine(field(form, 'email', 150));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond(request, false, 'Please enter a valid email address.', 422);
  }

  if (type === 'newsletter') {
    // No mailing list is connected on Vercel yet; keep a record in the function logs.
    console.log('Newsletter signup:', email);
    return respond(request, true, 'Thank you for subscribing!');
  }

  const data = {
    name: oneLine(field(form, 'name', 100)),
    phone: oneLine(field(form, 'phone', 20)),
    interest: oneLine(field(form, 'interest', 50)),
    country: oneLine(field(form, 'country', 50)),
    qualification: oneLine(field(form, 'qualification', 50)),
    message: field(form, 'message', 2000),
    page: oneLine(field(form, 'page', 50)),
    utm_source: oneLine(field(form, 'utm_source', 60)),
    utm_campaign: oneLine(field(form, 'utm_campaign', 60)),
  };
  if (!data.name || !data.interest) {
    return respond(request, false, 'Please fill in your name and what you are interested in.', 422);
  }
  if (!/^[0-9+\-\s()]{8,20}$/.test(data.phone)) {
    return respond(request, false, 'Please enter a valid phone number.', 422);
  }

  try {
    const res = await fetch(CRM_RPC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CRM_KEY },
      body: JSON.stringify({
        p_full_name: data.name, p_phone: data.phone, p_email: email,
        p_interest: data.interest, p_country: data.country, p_qualification: data.qualification,
        p_message: data.message, p_page: data.page,
        p_utm_source: data.utm_source, p_utm_campaign: data.utm_campaign,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error('CRM lead push failed', res.status, (await res.text()).slice(0, 300));
      return respond(request, false, FAIL, 502);
    }
  } catch (e) {
    console.error('CRM lead push error', e);
    return respond(request, false, FAIL, 502);
  }

  return respond(request, true, 'Thank you! Our counsellor will contact you shortly.');
}
