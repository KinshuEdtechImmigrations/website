// Kinshu Edtech form handler for Vercel (Vercel can't run contact.php).
// vercel.json rewrites /contact.php here, so the HTML forms work unchanged on both
// Hostinger (PHP) and Vercel (this function).
// Enquiries are created as leads in the Kinshu CRM (Supabase RPC submit_website_lead).
// The publishable key is public by design; the database only lets it call that RPC.

const CRM_URL = 'https://xrrntzztteecprqaudlu.supabase.co';
const CRM_RPC_URL = `${CRM_URL}/rest/v1/rpc/submit_website_lead_v2`;
// Work visa resumes go to the private bucket website-resumes. The public key can only add files
// under incoming/ (no read, overwrite or delete); staff open them from the lead in the CRM.
const RESUME_UPLOAD_URL = `${CRM_URL}/storage/v1/object/website-resumes/incoming/`;
const RESUME_MAX = 4 * 1024 * 1024; // Vercel caps the request body at 4.5 MB
const RESUME_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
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
    // Saved to the CRM's newsletter list (Marketing / Admin > Newsletter).
    try {
      const res = await fetch(`${CRM_URL}/rest/v1/rpc/subscribe_newsletter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CRM_KEY },
        body: JSON.stringify({
          p_email: email,
          p_page: oneLine(field(form, 'page', 50)) || null,
          p_utm_source: oneLine(field(form, 'utm_source', 60)) || null,
          p_utm_campaign: oneLine(field(form, 'utm_campaign', 60)) || null,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const out = res.ok ? await res.json().catch(() => null) : null;
      if (!out || out.ok !== true) {
        console.error('Newsletter save failed', res.status, out ? JSON.stringify(out) : (await res.text().catch(() => '')).slice(0, 300));
        if (out && out.error === 'invalid_email') return respond(request, false, 'Please enter a valid email address.', 422);
        return respond(request, false, FAIL, 502);
      }
    } catch (e) {
      console.error('Newsletter save error', e);
      return respond(request, false, FAIL, 502);
    }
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

  // Optional resume, only for Work Visa enquiries.
  let resumePath = null, resumeName = null;
  const file = form.get('resume');
  if (file && typeof file === 'object' && file.size > 0 && data.interest === 'Work Visa') {
    const ext = (String(file.name || '').match(/\.([a-z]+)$/i) || [])[1]?.toLowerCase();
    if (!RESUME_TYPES[ext]) return respond(request, false, 'Please upload your resume as a PDF or Word file.', 422);
    if (file.size > RESUME_MAX) return respond(request, false, 'Your resume is larger than 4 MB. Please upload a smaller file.', 422);
    const path = `${crypto.randomUUID()}.${ext}`;
    try {
      const up = await fetch(RESUME_UPLOAD_URL + path, {
        method: 'POST',
        headers: { apikey: CRM_KEY, 'Content-Type': RESUME_TYPES[ext], 'x-upsert': 'false' },
        body: await file.arrayBuffer(),
        signal: AbortSignal.timeout(15000),
      });
      if (up.ok) {
        resumePath = `incoming/${path}`;
        resumeName = oneLine(String(file.name)).slice(0, 150);
      } else {
        // Keep the lead even if the file fails; the counsellor can ask for the resume.
        console.error('Resume upload failed', up.status, (await up.text()).slice(0, 300));
      }
    } catch (e) {
      console.error('Resume upload error', e);
    }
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
        p_resume_path: resumePath, p_resume_name: resumeName,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error('CRM lead push failed', res.status, (await res.text()).slice(0, 300));
      return respond(request, false, FAIL, 502);
    }
    if (resumePath) {
      const out = await res.json().catch(() => null);
      if (out && out.resume === false) console.error('Resume not linked to lead:', out.resume_error, resumePath);
    }
  } catch (e) {
    console.error('CRM lead push error', e);
    return respond(request, false, FAIL, 502);
  }

  return respond(request, true, 'Thank you! Our counsellor will contact you shortly.');
}
