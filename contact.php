<?php
/**
 * Kinshu Edtech enquiry + newsletter handler.
 * - Emails each enquiry to $TO (PHP mail(), works on Hostinger shared hosting).
 * - Also saves every submission to a CSV file OUTSIDE public_html, so no lead is lost
 *   even if an email fails or lands in spam.
 * - Creates each enquiry as a lead in the Kinshu CRM (auto-assigned to a counsellor).
 * Replies with JSON when called by js/kinshu.js, or redirects to thank-you.html otherwise.
 */

$TO        = 'info@kinshuedtech.com';
$FROM      = 'no-reply@kinshuedtech.com';   // must be an address on the kinshuedtech.com domain
$LEADS_DIR = dirname(__DIR__) . '/kinshu-leads';   // one level above public_html

// Kinshu CRM (Supabase). The publishable key is public by design; the database only
// lets it call submit_website_lead, which creates and auto-assigns the lead.
$CRM_RPC_URL = 'https://xrrntzztteecprqaudlu.supabase.co/rest/v1/rpc/submit_website_lead';
$CRM_KEY     = 'sb_publishable_9-11BAGAUJEsC-snMXFs3w_S74HWti6';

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
    $v = isset($_POST[$key]) ? (string)$_POST[$key] : '';
    $v = trim(str_replace(["\r", "\0"], '', $v));
    return mb_substr($v, 0, $max);
}

function one_line($v) { return trim(preg_replace('/\s+/', ' ', $v)); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: contact.html', true, 303);
    exit;
}

// Honeypot: real visitors never fill this hidden field.
if (field('website') !== '') {
    respond(true, 'Thank you!');
}

$type  = field('form_type', 20) === 'newsletter' ? 'newsletter' : 'enquiry';
$email = one_line(field('email', 150));

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 'Please enter a valid email address.', 422);
}

$data = [
    'date'          => date('Y-m-d H:i:s'),
    'type'          => $type,
    'name'          => one_line(field('name', 100)),
    'phone'         => one_line(field('phone', 20)),
    'email'         => $email,
    'interest'      => one_line(field('interest', 50)),
    'country'       => one_line(field('country', 50)),
    'qualification' => one_line(field('qualification', 50)),
    'message'       => field('message', 2000),
    'page'          => one_line(field('page', 50)),
    'utm_source'    => one_line(field('utm_source', 60)),
    'utm_campaign'  => one_line(field('utm_campaign', 60)),
    'ip'            => isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '',
];

if ($type === 'enquiry') {
    if ($data['name'] === '' || $data['interest'] === '') {
        respond(false, 'Please fill in your name and what you are interested in.', 422);
    }
    if (!preg_match('/^[0-9+\-\s()]{8,20}$/', $data['phone'])) {
        respond(false, 'Please enter a valid phone number.', 422);
    }
}

// 1) Save to CSV (outside the web root).
$saved = false;
if (is_dir($LEADS_DIR) || @mkdir($LEADS_DIR, 0750, true)) {
    $file  = $LEADS_DIR . '/' . ($type === 'newsletter' ? 'newsletter-subscribers.csv' : 'enquiries.csv');
    $isNew = !file_exists($file);
    if ($fh = @fopen($file, 'a')) {
        flock($fh, LOCK_EX);
        if ($isNew) fputcsv($fh, array_keys($data));
        // prefix cells that spreadsheets would treat as formulas
        $row = array_map(function ($v) { return preg_match('/^(=|@|[+\-](?![0-9\s]))/', $v) ? "'" . $v : $v; }, array_values($data));
        fputcsv($fh, $row);
        flock($fh, LOCK_UN);
        fclose($fh);
        $saved = true;
    }
}

// 2) Create the lead in the CRM.
$in_crm = false;
if ($type === 'enquiry' && function_exists('curl_init')) {
    $payload = json_encode([
        'p_full_name'     => $data['name'],
        'p_phone'         => $data['phone'],
        'p_email'         => $data['email'],
        'p_interest'      => $data['interest'],
        'p_country'       => $data['country'],
        'p_qualification' => $data['qualification'],
        'p_message'       => $data['message'],
        'p_page'          => $data['page'],
        'p_utm_source'    => $data['utm_source'],
        'p_utm_campaign'  => $data['utm_campaign'],
    ]);
    $ch = curl_init($CRM_RPC_URL);
    curl_setopt_array($ch, [
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $payload,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'apikey: ' . $CRM_KEY,
        ],
    ]);
    $resp   = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $in_crm = $status >= 200 && $status < 300;
    if (!$in_crm) {
        error_log('Kinshu CRM lead push failed (' . $status . '): ' . substr((string) $resp, 0, 300));
    }
}

// 3) Email the team.
if ($type === 'enquiry') {
    $subject = 'New enquiry: ' . ($data['interest'] ?: 'General') . ' - ' . $data['name'];
    $body  = "New website enquiry (kinshuedtech.com)\n\n";
    $body .= "Name:          {$data['name']}\n";
    $body .= "Phone:         {$data['phone']}\n";
    $body .= "Email:         {$data['email']}\n";
    $body .= "Interested in: {$data['interest']}\n";
    $body .= "Country:       {$data['country']}\n";
    $body .= "Qualification: {$data['qualification']}\n";
    $body .= "Page:          {$data['page']}\n";
    $body .= "Time:          {$data['date']}\n\n";
    $body .= "Message:\n{$data['message']}\n";
} else {
    $subject = 'New newsletter subscriber: ' . $email;
    $body    = "New newsletter signup on kinshuedtech.com\n\nEmail: {$email}\nTime: {$data['date']}\n";
}

$headers  = "From: Kinshu Website <{$FROM}>\r\n";
$headers .= "Reply-To: {$email}\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";

$sent = @mail($TO, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers, '-f' . $FROM);

if (!$sent && !$saved && !$in_crm) {
    respond(false, 'Sorry, something went wrong. Please call or WhatsApp us on +91-859-572-3480.', 500);
}

respond(true, $type === 'newsletter' ? 'Thank you for subscribing!' : 'Thank you! Our counsellor will contact you shortly.');
