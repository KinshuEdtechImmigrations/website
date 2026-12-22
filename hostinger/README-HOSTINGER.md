# Moving the new Kinshu website to Hostinger

Do this only after Sir approves replacing the old site. No VPS is needed: the current
Business Web Hosting plan runs it (static pages + one PHP file).

## What runs where
- Pages, images, CSS, JS: Hostinger (public_html)
- Form handler: contact.php on Hostinger (PHP + cURL, both on by default)
- Leads, newsletter, resumes: Kinshu CRM (Supabase), unchanged
- Emails: Resend, from no-reply@kinshuedtech.com (domain already verified)
- Chatbot: Kinshu assistant, loads from https://kinshu-crm.vercel.app/chatbot.js (answers only on kinshuedtech.com, www.kinshuedtech.com and kinshu-website.vercel.app)

## Steps (hPanel > Websites > kinshuedtech.com > File Manager)
1. Back up the old site: select everything in public_html > Compress > download the zip.
2. Delete the old files from public_html. The zip brings its own .htaccess (HTTPS + non-www redirect,
   404 page, caching); if the old .htaccess had custom rules, merge them into the new one.
3. Upload kinshu-website-hostinger.zip into public_html and Extract it there.
4. Create kinshu-config.php ONE LEVEL ABOVE public_html from kinshu-config.sample.php
   and paste a Resend sending key (resend.com > API Keys). Never put it inside public_html.
5. Test: open http://www.kinshuedtech.com (should land on https://kinshuedtech.com) and a wrong URL
   (should show the 404 page). Then open kinshuedtech.com, submit the assessment (once as Work Visa with a PDF),
   subscribe to the newsletter, then check the CRM and both inboxes.

Backups: every enquiry and signup is also written to kinshu-leads/*.csv, next to kinshu-config.php.
Do not change the domain's MX, SPF or the resend/send DNS records; email depends on them.
