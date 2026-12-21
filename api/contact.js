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

// Emails go out through Resend from the verified domain kinshuedtech.com.
// RESEND_API_KEY is a sending-only key kept in Vercel's environment settings.
// A failed email never fails the form: the lead or signup is already saved in the CRM.
const RESEND_KEY = process.env.RESEND_API_KEY || '';
const MAIL_FROM = process.env.MAIL_FROM || 'Kinshu Edtech <no-reply@kinshuedtech.com>';
const MAIL_REPLY_TO = process.env.MAIL_REPLY_TO || 'info@kinshuedtech.com';
const ALERT_TO = (process.env.ALERT_TO || 'kinshuedtech@gmail.com').split(',').map((v) => v.trim()).filter(Boolean);
// Job applications from careers.html; defaults to the same inbox as enquiry alerts.
const CAREERS_TO = process.env.CAREERS_TO ? process.env.CAREERS_TO.split(',').map((v) => v.trim()).filter(Boolean) : ALERT_TO;

const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function mailLayout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#212121">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#212121;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">Kinshu <span style="color:#ff3115">Edtech</span></td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 14px;font-size:20px;color:#212121">${escHtml(title)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:18px 28px;background:#fafafa;color:#777777;font-size:12px;line-height:1.5">Kinshu Edtech Pvt. Ltd. &middot; Office No. 9132, 9th Floor, Gaur City Mall, Greater Noida, U.P. 201318<br>+91-859-572-3480 &middot; info@kinshuedtech.com</td></tr>
</table></td></tr></table></body></html>`;
}

async function sendMail({ to, subject, html, text, replyTo }) {
  if (!RESEND_KEY) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: MAIL_FROM, to, subject, html, text, reply_to: replyTo || MAIL_REPLY_TO }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error('Email failed', res.status, (await res.text()).slice(0, 300));
  } catch (e) {
    console.error('Email error', e);
  }
}

const sendAll = (mails) => Promise.allSettled(mails.map(sendMail));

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

  const rawType = field(form, 'form_type', 20);
  const type = rawType === 'newsletter' || rawType === 'career' ? rawType : 'enquiry';
  const email = oneLine(field(form, 'email', 150));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond(request, false, 'Please enter a valid email address.', 422);
  }

  if (type === 'career') {
    // Job applications are emailed to the team with the CV attached. They are not CRM leads.
    const app = {
      name: oneLine(field(form, 'name', 100)), phone: oneLine(field(form, 'phone', 20)),
      role: oneLine(field(form, 'role', 60)), experience: oneLine(field(form, 'experience', 40)),
      message: field(form, 'message', 2000),
    };
    if (!app.name || !app.role) return respond(request, false, 'Please fill in your name and the role you are applying for.', 422);
    if (!/^[0-9+\-\s()]{8,20}$/.test(app.phone)) return respond(request, false, 'Please enter a valid phone number.', 422);
    const cv = form.get('resume');
    if (!cv || typeof cv !== 'object' || !cv.size) return respond(request, false, 'Please attach your CV.', 422);
    const ext = (String(cv.name || '').match(/\.([a-z]+)$/i) || [])[1]?.toLowerCase();
    if (!RESUME_TYPES[ext]) return respond(request, false, 'Please upload your CV as a PDF or Word file.', 422);
    if (cv.size > RESUME_MAX) return respond(request, false, 'Your CV is larger than 4 MB. Please upload a smaller file.', 422);
    if (!RESEND_KEY) { console.error('Career application not sent: RESEND_API_KEY missing'); return respond(request, false, FAIL, 502); }
    const fileName = `CV - ${app.name.replace(/[^\w .-]/g, '').slice(0, 60) || 'applicant'}.${ext}`;
    const rows = [['Name', app.name], ['Phone', app.phone], ['Email', email], ['Role', app.role], ['Experience', app.experience], ['Message', app.message]].filter(([, v]) => v);
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: MAIL_FROM, to: CAREERS_TO, reply_to: email,
          subject: `Job application: ${app.name} - ${app.role}`,
          html: mailLayout('New job application', `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">${rows.map(([k, v]) => `<tr><td style="border-bottom:1px solid #eeeeee;color:#777777;width:130px;vertical-align:top">${escHtml(k)}</td><td style="border-bottom:1px solid #eeeeee">${escHtml(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table><p style="margin-top:16px">The CV is attached. Reply to this email to contact the applicant.</p>`),
          text: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nThe CV is attached.',
          attachments: [{ filename: fileName, content: Buffer.from(await cv.arrayBuffer()).toString('base64') }],
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) { console.error('Career email failed', res.status, (await res.text()).slice(0, 300)); return respond(request, false, FAIL, 502); }
    } catch (e) {
      console.error('Career email error', e);
      return respond(request, false, FAIL, 502);
    }
    await sendMail({
      to: [email], subject: 'We have received your application - Kinshu Edtech',
      html: mailLayout(`Thank you, ${app.name.split(' ')[0]}!`, `<p>We have received your application for <b>${escHtml(app.role)}</b>. If your profile matches an opening, our team will call you on <b>${escHtml(app.phone)}</b>.</p>`),
      text: `Thank you! We have received your application for ${app.role}. If your profile matches an opening, our team will call you on ${app.phone}.`,
    });
    return respond(request, true, 'Thank you! We have received your application.');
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
    await sendAll([
      {
        to: [email],
        subject: 'You are subscribed to Kinshu Edtech updates',
        html: mailLayout('Thanks for subscribing!', `<p>You will now get intake deadlines, fee changes and new work visa routes from Kinshu Edtech, a few times a month.</p>
<p>Planning to study or work abroad? <a href="https://kinshu-website.vercel.app/contact.html#assessment" style="color:#ff3115;font-weight:bold">Get your free assessment</a> or reply to this email.</p>
<p style="color:#777777;font-size:13px">Did not sign up? Reply with "unsubscribe" and we will remove you.</p>`),
        text: 'Thanks for subscribing to Kinshu Edtech updates. You will get intake deadlines, fee changes and new work visa routes a few times a month. Did not sign up? Reply "unsubscribe".',
      },
      {
        to: ALERT_TO,
        subject: `New newsletter subscriber: ${email}`,
        html: mailLayout('New newsletter subscriber', `<p><b>${escHtml(email)}</b> subscribed on the website.</p><p>The full list is in the CRM under Newsletter.</p>`),
        text: `New newsletter subscriber: ${email}. The full list is in the CRM under Newsletter.`,
        replyTo: email,
      },
    ]);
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

  const first = data.name.split(' ')[0];
  const rows = [
    ['Name', data.name], ['Phone', data.phone], ['Email', email], ['Interested in', data.interest],
    ['Country', data.country], ['Qualification', data.qualification], ['Resume', resumePath ? `Uploaded (${resumeName}), see the lead's Documents tab in the CRM` : ''],
    ['Message', data.message], ['Page', data.page], ['UTM source', data.utm_source], ['UTM campaign', data.utm_campaign],
  ].filter(([, v]) => v);
  await sendAll([
    {
      to: [email],
      subject: 'We have received your enquiry - Kinshu Edtech',
      html: mailLayout(`Thank you, ${first}!`, `<p>We have received your request for a free assessment${data.interest ? ` (<b>${escHtml(data.interest)}</b>${data.country ? `, ${escHtml(data.country)}` : ''})` : ''}.</p>
<p>A counsellor will call you on <b>${escHtml(data.phone)}</b>, usually within one working day.</p>
<p>Need us sooner? Call or WhatsApp <a href="https://wa.me/918595723480" style="color:#ff3115;font-weight:bold">+91-859-572-3480</a>, or simply reply to this email.</p>`),
      text: `Thank you, ${first}! We have received your request for a free assessment. A counsellor will call you on ${data.phone}, usually within one working day. Need us sooner? Call or WhatsApp +91-859-572-3480.`,
    },
    {
      to: ALERT_TO,
      subject: `New enquiry: ${data.name} - ${data.interest}${data.country ? ' - ' + data.country : ''}`,
      html: mailLayout('New website enquiry', `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">${rows.map(([k, v]) => `<tr><td style="border-bottom:1px solid #eeeeee;color:#777777;width:130px;vertical-align:top">${escHtml(k)}</td><td style="border-bottom:1px solid #eeeeee">${escHtml(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
<p style="margin-top:16px">This lead is already in the CRM. <a href="https://kinshu-crm.vercel.app" style="color:#ff3115;font-weight:bold">Open the CRM</a></p>`),
      text: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nThis lead is already in the CRM.',
      replyTo: email,
    },
  ]);

  return respond(request, true, 'Thank you! Our counsellor will contact you shortly.');
}
