<?php
/**
 * Kinshu Edtech enquiry + newsletter handler.
 * - Emails each enquiry to $TO (PHP mail(), works on Hostinger shared hosting).
 * - Also saves every submission to a CSV file OUTSIDE public_html, so no lead is lost
 *   even if an email fails or lands in spam.
 * Replies with JSON when called by js/kinshu.js, or redirects to thank-you.html otherwise.
 */

$TO        = 'info@kinshuedtech.com';
$FROM      = 'no-reply@kinshuedtech.com';   // must be an address on the kinshuedtech.com domain
$LEADS_DIR = dirname(__DIR__) . '/kinshu-leads';   // one level above public_html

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

// 2) Email the team.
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

if (!$sent && !$saved) {
    respond(false, 'Sorry, something went wrong. Please call or WhatsApp us on +91-859-572-3480.', 500);
}

respond(true, $type === 'newsletter' ? 'Thank you for subscribing!' : 'Thank you! Our counsellor will contact you shortly.');
