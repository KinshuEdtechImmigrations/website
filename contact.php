<?php
/**
 * Kinshu Edtech form handler for Hostinger (PHP). Same behaviour as api/contact.js on Vercel:
 * - Enquiries become leads in the Kinshu CRM (Supabase RPC submit_website_lead_v2, auto-assigned).
 * - Work Visa enquiries may attach a resume (PDF/Word, max 4 MB), stored in the CRM's private
 *   bucket website-resumes and shown under the lead's Documents.
 * - Newsletter signups go to the CRM newsletter list (RPC subscribe_newsletter).
 * - Emails via Resend: confirmation to the visitor + alert to the team. A failed email never
 *   fails the form, because the lead is already saved.
 * - Every submission is also appended to a CSV outside public_html as a backup.
 *
 * Secrets: the Resend key is NOT in this file. Put it in kinshu-config.php one level ABOVE
 * public_html (see kinshu-config.sample.php). The CRM publishable key is public by design;
 * the database only lets it call the two RPCs and add files under incoming/.
 */

$CONFIG_FILE = dirname(__DIR__) . '/kinshu-config.php';
$CONFIG = is_file($CONFIG_FILE) ? (include $CONFIG_FILE) : [];
if (!is_array($CONFIG)) $CONFIG = [];
function cfg($key, $default) { global $CONFIG; return isset($CONFIG[$key]) && $CONFIG[$key] !== '' ? $CONFIG[$key] : $default; }

$CRM_URL    = 'https://xrrntzztteecprqaudlu.supabase.co';
$CRM_KEY    = cfg('CRM_PUBLISHABLE_KEY', 'sb_publishable_9-11BAGAUJEsC-snMXFs3w_S74HWti6');
$RESEND_KEY = cfg('RESEND_API_KEY', '');
$MAIL_FROM  = cfg('MAIL_FROM', 'Kinshu Edtech <no-reply@kinshuedtech.com>');
$MAIL_REPLY = cfg('MAIL_REPLY_TO', 'info@kinshuedtech.com');
$ALERT_TO   = array_values(array_filter(array_map('trim', explode(',', cfg('ALERT_TO', 'kinshuedtech@gmail.com')))));
$SITE_URL   = rtrim(cfg('SITE_URL', 'https://kinshuedtech.com'), '/');
$CRM_APP    = 'https://kinshu-crm.vercel.app';
$LEADS_DIR  = dirname(__DIR__) . '/kinshu-leads';
$FAIL       = 'Sorry, something went wrong. Please call or WhatsApp us on +91-859-572-3480.';

$RESUME_MAX   = 4 * 1024 * 1024;
$RESUME_TYPES = [
    'pdf'  => 'application/pdf',
    'doc'  => 'application/msword',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

date_default_timezone_set('Asia/Kolkata');
header('X-Robots-Tag: noindex');

function respond($ok, $msg, $code = 200) {
    $ajax = isset($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest';
    if ($ajax) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'message' => $msg]);
    } elseif ($ok) {
        header('Location: thank-you.html', true, 303);
    } else {
        http_response_code($code);
        header('Content-Type: text/html; charset=utf-8');
        echo '<p>' . htmlspecialchars($msg) . '</p><p><a href="javascript:history.back()">Go back</a></p>';
    }
    exit;
}

function field($key, $max = 200) {
    $v = isset($_POST[$key]) && is_string($_POST[$key]) ? $_POST[$key] : '';
    $v = trim(str_replace(["\r", "\0"], '', $v));
    return mb_substr($v, 0, $max);
}
function one_line($v) { return trim(preg_replace('/\s+/u', ' ', $v)); }
function esc($v) { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }

/** POST to a URL; returns [status, body]. */
function http_post($url, $headers, $body, $timeout = 10) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_HTTPHEADER     => $headers,
    ]);
    $resp   = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$status, (string) $resp];
}

function crm_rpc($name, $params) {
    global $CRM_URL, $CRM_KEY;
    return http_post("$CRM_URL/rest/v1/rpc/$name",
        ['Content-Type: application/json', 'apikey: ' . $CRM_KEY], json_encode($params));
}

function mail_layout($title, $body_html) {
    return '<!doctype html><html><body style="margin:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#212121">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#212121;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">Kinshu <span style="color:#ff3115">Edtech</span></td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 14px;font-size:20px;color:#212121">' . esc($title) . '</h1>
' . $body_html . '
</td></tr>
<tr><td style="padding:18px 28px;background:#fafafa;color:#777777;font-size:12px;line-height:1.5">Kinshu Edtech Pvt. Ltd. &middot; Office No. 9132, 9th Floor, Gaur City Mall, Greater Noida, U.P. 201318<br>+91-859-572-3480 &middot; info@kinshuedtech.com</td></tr>
</table></td></tr></table></body></html>';
}

/** Sends through Resend; never throws, never fails the form. */
function send_mail($to, $subject, $html, $text, $reply_to = null) {
    global $RESEND_KEY, $MAIL_FROM, $MAIL_REPLY;
    if ($RESEND_KEY === '' || !$to) return;
    list($status, $resp) = http_post('https://api.resend.com/emails',
        ['Authorization: Bearer ' . $RESEND_KEY, 'Content-Type: application/json'],
        json_encode(['from' => $MAIL_FROM, 'to' => $to, 'subject' => $subject, 'html' => $html,
                     'text' => $text, 'reply_to' => $reply_to ?: $MAIL_REPLY]), 8);
    if ($status < 200 || $status >= 300) error_log("Kinshu email failed ($status): " . substr($resp, 0, 300));
}

function save_csv($name, $row) {
    global $LEADS_DIR;
    if (!is_dir($LEADS_DIR) && !@mkdir($LEADS_DIR, 0750, true)) return;
    $file  = "$LEADS_DIR/$name";
    $isNew = !file_exists($file);
    if ($fh = @fopen($file, 'a')) {
        flock($fh, LOCK_EX);
        if ($isNew) fputcsv($fh, array_keys($row));
        // prefix cells that spreadsheets would treat as formulas
        fputcsv($fh, array_map(function ($v) { return preg_match('/^(=|@|[+\-](?![0-9\s]))/', (string) $v) ? "'" . $v : $v; }, array_values($row)));
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function uuid4() {
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: contact.html', true, 303);
    exit;
}

// Honeypot: real visitors never fill this hidden field.
if (field('website') !== '') respond(true, 'Thank you!');

$raw_type = field('form_type', 20);
$type  = in_array($raw_type, ['newsletter', 'career'], true) ? $raw_type : 'enquiry';
$email = one_line(field('email', 150));
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) respond(false, 'Please enter a valid email address.', 422);

/* ---------------- Job application (careers.html): emailed with the CV attached, not a CRM lead ---------------- */
if ($type === 'career') {
    $a = [
        'name' => one_line(field('name', 100)), 'phone' => one_line(field('phone', 20)),
        'role' => one_line(field('role', 60)), 'experience' => one_line(field('experience', 40)),
        'message' => field('message', 2000),
    ];
    if ($a['name'] === '' || $a['role'] === '') respond(false, 'Please fill in your name and the role you are applying for.', 422);
    if (!preg_match('/^[0-9+\-\s()]{8,20}$/', $a['phone'])) respond(false, 'Please enter a valid phone number.', 422);
    $f = isset($_FILES['resume']) ? $_FILES['resume'] : null;
    if (!$f || is_array($f['name']) || $f['error'] === UPLOAD_ERR_NO_FILE) respond(false, 'Please attach your CV.', 422);
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE || $f['size'] > $RESUME_MAX) respond(false, 'Your CV is larger than 4 MB. Please upload a smaller file.', 422);
    $ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
    if (!isset($RESUME_TYPES[$ext])) respond(false, 'Please upload your CV as a PDF or Word file.', 422);
    if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) respond(false, $FAIL, 400);
    if ($RESEND_KEY === '') { error_log('Kinshu career application not sent: no Resend key'); respond(false, $FAIL, 502); }
    $careers_to = array_values(array_filter(array_map('trim', explode(',', cfg('CAREERS_TO', implode(',', $ALERT_TO))))));
    $rows = array_filter(['Name' => $a['name'], 'Phone' => $a['phone'], 'Email' => $email, 'Role' => $a['role'],
        'Experience' => $a['experience'], 'Message' => $a['message']], function ($v) { return $v !== ''; });
    $table = ''; $text = '';
    foreach ($rows as $k => $v) {
        $table .= '<tr><td style="border-bottom:1px solid #eeeeee;color:#777777;width:130px;vertical-align:top">' . esc($k) . '</td><td style="border-bottom:1px solid #eeeeee">' . nl2br(esc($v), false) . '</td></tr>';
        $text .= "$k: $v\n";
    }
    $fname = 'CV - ' . (substr(preg_replace('/[^\w .-]/', '', $a['name']), 0, 60) ?: 'applicant') . '.' . $ext;
    list($status, $resp) = http_post('https://api.resend.com/emails',
        ['Authorization: Bearer ' . $RESEND_KEY, 'Content-Type: application/json'],
        json_encode(['from' => $MAIL_FROM, 'to' => $careers_to, 'reply_to' => $email,
            'subject' => 'Job application: ' . $a['name'] . ' - ' . $a['role'],
            'html' => mail_layout('New job application', '<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">' . $table . '</table><p style="margin-top:16px">The CV is attached. Reply to this email to contact the applicant.</p>'),
            'text' => $text . "\nThe CV is attached.",
            'attachments' => [['filename' => $fname, 'content' => base64_encode(file_get_contents($f['tmp_name']))]]]), 15);
    if ($status < 200 || $status >= 300) { error_log("Kinshu career email failed ($status): " . substr($resp, 0, 300)); respond(false, $FAIL, 502); }
    $first = explode(' ', $a['name'])[0];
    send_mail([$email], 'We have received your application - Kinshu Edtech',
        mail_layout("Thank you, $first!", '<p>We have received your application for <b>' . esc($a['role']) . '</b>. If your profile matches an opening, our team will call you on <b>' . esc($a['phone']) . '</b>.</p>'),
        "Thank you! We have received your application for {$a['role']}. If your profile matches an opening, our team will call you on {$a['phone']}.");
    respond(true, 'Thank you! We have received your application.');
}

$page         = one_line(field('page', 50));
$utm_source   = one_line(field('utm_source', 60));
$utm_campaign = one_line(field('utm_campaign', 60));

/* ---------------- Newsletter ---------------- */
if ($type === 'newsletter') {
    save_csv('newsletter-subscribers.csv', ['date' => date('Y-m-d H:i:s'), 'email' => $email, 'page' => $page]);
    list($status, $resp) = crm_rpc('subscribe_newsletter', [
        'p_email' => $email, 'p_page' => $page ?: null,
        'p_utm_source' => $utm_source ?: null, 'p_utm_campaign' => $utm_campaign ?: null,
    ]);
    $out = json_decode($resp, true);
    if ($status < 200 || $status >= 300 || !is_array($out) || empty($out['ok'])) {
        error_log("Kinshu newsletter save failed ($status): " . substr($resp, 0, 300));
        if (is_array($out) && isset($out['error']) && $out['error'] === 'invalid_email') {
            respond(false, 'Please enter a valid email address.', 422);
        }
        respond(false, $FAIL, 502);
    }
    send_mail([$email], 'You are subscribed to Kinshu Edtech updates',
        mail_layout('Thanks for subscribing!', '<p>You will now get intake deadlines, fee changes and new work visa routes from Kinshu Edtech, a few times a month.</p>
<p>Planning to study or work abroad? <a href="' . esc($SITE_URL) . '/contact.html#assessment" style="color:#ff3115;font-weight:bold">Get your free assessment</a> or reply to this email.</p>
<p style="color:#777777;font-size:13px">Did not sign up? Reply with "unsubscribe" and we will remove you.</p>'),
        'Thanks for subscribing to Kinshu Edtech updates. You will get intake deadlines, fee changes and new work visa routes a few times a month. Did not sign up? Reply "unsubscribe".');
    send_mail($ALERT_TO, 'New newsletter subscriber: ' . $email,
        mail_layout('New newsletter subscriber', '<p><b>' . esc($email) . '</b> subscribed on the website.</p><p>The full list is in the CRM under Newsletter.</p>'),
        "New newsletter subscriber: $email. The full list is in the CRM under Newsletter.", $email);
    respond(true, 'Thank you for subscribing!');
}

/* ---------------- Enquiry ---------------- */
$d = [
    'name'          => one_line(field('name', 100)),
    'phone'         => one_line(field('phone', 20)),
    'interest'      => one_line(field('interest', 50)),
    'country'       => one_line(field('country', 50)),
    'qualification' => one_line(field('qualification', 50)),
    'message'       => field('message', 2000),
];
if ($d['name'] === '' || $d['interest'] === '') respond(false, 'Please fill in your name and what you are interested in.', 422);
if (!preg_match('/^[0-9+\-\s()]{8,20}$/', $d['phone'])) respond(false, 'Please enter a valid phone number.', 422);

// Optional resume, only for Work Visa enquiries.
$resume_path = null;
$resume_name = null;
$f = isset($_FILES['resume']) ? $_FILES['resume'] : null;
if ($f && is_array($f['name']) === false && $f['error'] !== UPLOAD_ERR_NO_FILE && $d['interest'] === 'Work Visa') {
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE || $f['size'] > $RESUME_MAX) {
        respond(false, 'Your resume is larger than 4 MB. Please upload a smaller file.', 422);
    }
    $ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
    if (!isset($RESUME_TYPES[$ext])) respond(false, 'Please upload your resume as a PDF or Word file.', 422);
    if ($f['error'] === UPLOAD_ERR_OK && $f['size'] > 0 && is_uploaded_file($f['tmp_name'])) {
        $path = uuid4() . '.' . $ext;
        list($status, $resp) = http_post("$CRM_URL/storage/v1/object/website-resumes/incoming/$path",
            ['apikey: ' . $CRM_KEY, 'Content-Type: ' . $RESUME_TYPES[$ext], 'x-upsert: false'],
            file_get_contents($f['tmp_name']), 15);
        if ($status >= 200 && $status < 300) {
            $resume_path = "incoming/$path";
            $resume_name = mb_substr(one_line((string) $f['name']), 0, 150);
        } else {
            // Keep the lead even if the file fails; the counsellor can ask for the resume.
            error_log("Kinshu resume upload failed ($status): " . substr($resp, 0, 300));
        }
    }
}

save_csv('enquiries.csv', ['date' => date('Y-m-d H:i:s'), 'name' => $d['name'], 'phone' => $d['phone'],
    'email' => $email, 'interest' => $d['interest'], 'country' => $d['country'],
    'qualification' => $d['qualification'], 'message' => $d['message'], 'page' => $page,
    'utm_source' => $utm_source, 'utm_campaign' => $utm_campaign, 'resume' => (string) $resume_name]);

list($status, $resp) = crm_rpc('submit_website_lead_v2', [
    'p_full_name' => $d['name'], 'p_phone' => $d['phone'], 'p_email' => $email,
    'p_interest' => $d['interest'], 'p_country' => $d['country'], 'p_qualification' => $d['qualification'],
    'p_message' => $d['message'], 'p_page' => $page,
    'p_utm_source' => $utm_source, 'p_utm_campaign' => $utm_campaign,
    'p_resume_path' => $resume_path, 'p_resume_name' => $resume_name,
]);
if ($status < 200 || $status >= 300) {
    error_log("Kinshu CRM lead push failed ($status): " . substr($resp, 0, 300));
    respond(false, $FAIL, 502);
}
if ($resume_path) {
    $out = json_decode($resp, true);
    if (is_array($out) && isset($out['resume']) && $out['resume'] === false) {
        error_log('Kinshu resume not linked to lead: ' . (isset($out['resume_error']) ? $out['resume_error'] : '') . ' ' . $resume_path);
    }
}

$first = explode(' ', $d['name'])[0];
$rows = array_filter([
    'Name' => $d['name'], 'Phone' => $d['phone'], 'Email' => $email, 'Interested in' => $d['interest'],
    'Country' => $d['country'], 'Qualification' => $d['qualification'],
    'Resume' => $resume_path ? "Uploaded ($resume_name), see the lead's Documents tab in the CRM" : '',
    'Message' => $d['message'], 'Page' => $page, 'UTM source' => $utm_source, 'UTM campaign' => $utm_campaign,
], function ($v) { return $v !== ''; });

$what = '';
if ($d['interest'] !== '') $what = ' (<b>' . esc($d['interest']) . '</b>' . ($d['country'] !== '' ? ', ' . esc($d['country']) : '') . ')';
send_mail([$email], 'We have received your enquiry - Kinshu Edtech',
    mail_layout("Thank you, $first!", '<p>We have received your request for a free assessment' . $what . '.</p>
<p>A counsellor will call you on <b>' . esc($d['phone']) . '</b>, usually within one working day.</p>
<p>Need us sooner? Call or WhatsApp <a href="https://wa.me/918595723480" style="color:#ff3115;font-weight:bold">+91-859-572-3480</a>, or simply reply to this email.</p>'),
    "Thank you, $first! We have received your request for a free assessment. A counsellor will call you on {$d['phone']}, usually within one working day. Need us sooner? Call or WhatsApp +91-859-572-3480.");

$table = '';
foreach ($rows as $k => $v) {
    $table .= '<tr><td style="border-bottom:1px solid #eeeeee;color:#777777;width:130px;vertical-align:top">' . esc($k)
        . '</td><td style="border-bottom:1px solid #eeeeee">' . nl2br(esc($v), false) . '</td></tr>';
}
$text = '';
foreach ($rows as $k => $v) $text .= "$k: $v\n";
send_mail($ALERT_TO, 'New enquiry: ' . $d['name'] . ' - ' . $d['interest'] . ($d['country'] !== '' ? ' - ' . $d['country'] : ''),
    mail_layout('New website enquiry', '<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;width:100%;font-size:14px">' . $table . '</table>
<p style="margin-top:16px">This lead is already in the CRM. <a href="' . $CRM_APP . '" style="color:#ff3115;font-weight:bold">Open the CRM</a></p>'),
    $text . "\nThis lead is already in the CRM.", $email);

respond(true, 'Thank you! Our counsellor will contact you shortly.');
