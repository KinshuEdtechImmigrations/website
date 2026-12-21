<?php
// Copy this file to kinshu-config.php and upload it ONE LEVEL ABOVE public_html
// (the same folder that contains public_html), never inside public_html.
// contact.php reads it for the email settings.
return [
    // Resend sending key (resend.com > API Keys > Create, permission "Sending access",
    // domain kinshuedtech.com). Without it the form still saves leads to the CRM, but sends no emails.
    'RESEND_API_KEY' => 're_xxxxxxxxxxxxxxxxxxxxxxxx',
    // Who gets the "new enquiry" alert. Several addresses: separate with commas.
    'ALERT_TO'       => 'kinshuedtech@gmail.com',
    // Job applications from careers.html (defaults to ALERT_TO).
    'CAREERS_TO'     => 'kinshuedtech@gmail.com',
    'MAIL_FROM'      => 'Kinshu Edtech <no-reply@kinshuedtech.com>',
    'MAIL_REPLY_TO'  => 'info@kinshuedtech.com',
    'SITE_URL'       => 'https://kinshuedtech.com',
];
