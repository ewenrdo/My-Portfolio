function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

export function buildVerificationEmailHtml({ code, eventTitle, courseName, expiresMinutes = 15 }) {
    return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f4f6fb;color:#172033;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;border-collapse:separate">
        <tr><td style="padding:32px 28px">
          <p style="margin:0 0 10px;color:#3446b3;font-size:12px;font-weight:bold;letter-spacing:1.2px">EMPLOI DU TEMPS · DLMI</p>
          <h1 style="margin:0 0 20px;color:#172033;font-size:24px;line-height:1.3">Confirmez votre proposition</h1>
          <p style="margin:0 0 4px;color:#667187;font-size:14px">${escapeHtml(courseName)}</p>
          <p style="margin:0 0 24px;color:#303b52;font-size:16px;font-weight:bold">${escapeHtml(eventTitle)}</p>
          <div style="padding:22px 12px;border-radius:10px;background:#f4f6fb;color:#3446b3;text-align:center">
            <span style="font-family:Courier New,monospace;font-size:32px;font-weight:bold;letter-spacing:6px">${escapeHtml(code)}</span>
          </div>
          <p style="margin:20px 0 0;color:#7a8497;font-size:12px;line-height:1.6">Ce code expire dans ${escapeHtml(expiresMinutes)} minutes. Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function buildVerificationEmailText({ code, eventTitle, courseName, expiresMinutes = 15 }) {
    return `EMPLOI DU TEMPS · DLMI

Confirmez votre proposition

${courseName}
${eventTitle}

Votre code de confirmation : ${code}

Ce code expire dans ${expiresMinutes} minutes. Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet email.`;
}
