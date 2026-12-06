import { escapeHtml, PIXEO_HELP_URL, PIXEO_SITE_URL, safeUrl, type RenderedEmail } from "./render";

export interface ReplyEmailInput {
  storeName?: string | null;
  message: string;
  createdAt?: string | Date | null;
  senderName?: string | null;
  attachmentUrl?: string | null;
  dashboardUrl: string;
  assetBaseUrl?: string;
}

const FONT_BODY = "Arial,Helvetica,sans-serif";
const FONT_HEADING = "Georgia,'Times New Roman',serif";
const MAX_PREVIEW_CHARS = 600;

function formatReceivedDate(value: string | Date | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/London",
  }).format(safeDate);
}

function attachmentLabel(url: string): string {
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean).pop();
    return seg ? decodeURIComponent(seg) : "View attachment";
  } catch {
    return "View attachment";
  }
}

function bulletproofReplyButton(label: string, url: string): string {
  const eLabel = escapeHtml(label);
  const eUrl = escapeHtml(url);
  return (
    `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto;"><tr><td align="center">` +
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${eUrl}" style="height:48px;v-text-anchor:middle;width:260px;" arcsize="50%" stroke="f" fillcolor="#231815"><w:anchorlock/><center style="font-family:Arial,sans-serif;font-size:16px;font-weight:bold;color:#FFFFFF;">${eLabel}</center></v:roundrect><![endif]-->` +
    `<!--[if !mso]><!--><a href="${eUrl}" style="background-color:#231815;color:#FFFFFF;display:inline-block;border-radius:24px;width:260px;text-align:center;font:700 16px/48px ${FONT_BODY};text-decoration:none;">${eLabel}</a><!--<![endif]-->` +
    `</td></tr></table>`
  );
}

export function renderReplyEmail(input: ReplyEmailInput): RenderedEmail {
  const storeName = input.storeName?.trim() || "your PixeoCommerce project";
  const senderName = input.senderName?.trim() || "The PixeoCommerce team";
  const dashboardUrl = safeUrl(input.dashboardUrl) || `${PIXEO_SITE_URL}/dashboard`;
  const assetBase = (safeUrl(input.assetBaseUrl) || PIXEO_SITE_URL).replace(/\/$/, "");
  const receivedDate = formatReceivedDate(input.createdAt);

  const trimmed = (input.message || "").trim();
  const isTruncated = trimmed.length > MAX_PREVIEW_CHARS;
  const excerpt = isTruncated
    ? `${trimmed.slice(0, MAX_PREVIEW_CHARS).trimEnd()}...`
    : trimmed;
  const preheader = trimmed.replace(/\s+/g, " ").slice(0, 90);

  const formattedHtmlMessage = escapeHtml(excerpt).replace(/\r?\n/g, "<br>");
  const truncatedLinkHtml = isTruncated
    ? `<br><br><a href="${escapeHtml(dashboardUrl)}" style="color:#9B3D2E;font-weight:700;text-decoration:none;">Read the full message in your dashboard.</a>`
    : "";

  const safeAttachment = safeUrl(input.attachmentUrl);
  const attachmentHtml = safeAttachment
    ? `<tr><td style="padding:14px 32px 0;font:400 14px/20px ${FONT_BODY};color:#6B5B55;">Attachment: <a href="${escapeHtml(safeAttachment)}" style="color:#9B3D2E;font-weight:700;text-decoration:underline;overflow-wrap:anywhere;">${escapeHtml(attachmentLabel(safeAttachment))}</a></td></tr>`
    : "";

  const subject = `New reply about ${storeName}`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>${escapeHtml(subject)}</title>
  <style>
    :root{color-scheme:light dark;supported-color-schemes:light dark}
    body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
    a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
    @media(max-width:520px){
      .outer{padding:16px 8px!important}
      .gutter{padding-left:20px!important;padding-right:20px!important}
    }
    @media(prefers-color-scheme:dark){
      .canvas{background-color:#1F1A18!important}
      .card{background-color:#2A2321!important;border-color:#4A3A35!important;color:#F8EFEA!important}
      .quote{background-color:#352B28!important;color:#F8EFEA!important}
      .muted{color:#C8B6AF!important}
      .heading{color:#F8EFEA!important}
    }
  </style>
</head>
<body class="canvas" bgcolor="#F6D3C7" style="margin:0;padding:0;background-color:#F6D3C7;">
  <div aria-hidden="true" style="display:none;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}</div>
  <table role="presentation" class="canvas" bgcolor="#F6D3C7" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F6D3C7;">
    <tr>
      <td class="outer" align="center" style="padding:28px 16px;">
        <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
          <tr>
            <td align="center" style="padding:0 0 20px;">
              <img src="${escapeHtml(assetBase)}/images/email/wordmark-2x.png" alt="PixeoCommerce" width="200" height="28" style="display:block;margin:0 auto;border:0;width:200px;height:28px;color:#231815;font:700 24px/28px ${FONT_HEADING};">
            </td>
          </tr>
          <tr>
            <td>
              <table role="presentation" class="card" bgcolor="#FFFCF7" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFFCF7;border:1px solid #EBC9BE;border-radius:16px;color:#231815;font-family:${FONT_BODY};">
                <tr>
                  <td class="gutter" style="padding:28px 32px 0;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td valign="top" align="left" style="font:400 13px/18px ${FONT_BODY};color:#6B5B55;">
                          <div class="muted" style="color:#6B5B55;">Project</div>
                          <div class="heading" style="margin-top:2px;font:700 15px/20px ${FONT_BODY};color:#231815;">${escapeHtml(storeName)}</div>
                        </td>
                        <td valign="top" align="right" style="font:400 13px/18px ${FONT_BODY};color:#6B5B55;">
                          <div class="muted" style="color:#6B5B55;">Received</div>
                          <div class="heading" style="margin-top:2px;font:700 15px/20px ${FONT_BODY};color:#231815;">${escapeHtml(receivedDate)}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td class="gutter" align="center" style="padding:18px 32px 0;">
                    <img src="${escapeHtml(assetBase)}/images/email/reply-mascot-2x.png" alt="" width="120" height="120" style="display:block;margin:0 auto;border:0;width:120px;height:120px;">
                    <h1 class="heading" style="margin:16px 0 8px;font:400 30px/36px ${FONT_HEADING};color:#231815;">You have a new reply</h1>
                    <p class="muted" style="margin:0;font:400 16px/24px ${FONT_BODY};color:#5A4A44;">${escapeHtml(senderName)} replied about <strong class="heading" style="color:#231815;">${escapeHtml(storeName)}</strong>.</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding:22px 0;">
                    <!--[if mso]>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-top:2px dashed #E3B5A6;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr></table>
                    <![endif]-->
                    <!--[if !mso]><!-->
                    <img src="${escapeHtml(assetBase)}/images/email/receipt-divider.png" alt="" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;">
                    <!--<![endif]-->
                  </td>
                </tr>
                <tr>
                  <td class="gutter" style="padding:0 32px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;">
                      <tr>
                        <td class="quote" bgcolor="#FBEDE7" style="background-color:#FBEDE7;border-left:3px solid #9B3D2E;padding:16px 18px;font:400 15px/23px ${FONT_BODY};color:#231815;word-break:break-word;">
                          ${formattedHtmlMessage}${truncatedLinkHtml}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                ${attachmentHtml}
                <tr>
                  <td class="gutter" align="center" style="padding:26px 32px 0;">
                    ${bulletproofReplyButton("Reply in Dashboard →", dashboardUrl)}
                  </td>
                </tr>
                <tr>
                  <td class="gutter muted" align="center" style="padding:18px 32px 28px;font:400 13px/20px ${FONT_BODY};color:#6B5B55;">
                    <div>Replying to this email won&apos;t reach us.</div>
                    <div>Please reply in your dashboard.</div>
                    <div style="margin-top:10px;font-size:14px;">Need help? <a href="${escapeHtml(PIXEO_HELP_URL)}" style="color:#9B3D2E;font-weight:700;text-decoration:none;">Contact support</a></div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="muted" align="center" style="padding:18px 12px 0;font:400 12px/18px ${FONT_BODY};color:#6B5B55;">
              PixeoCommerce · You&apos;re receiving this because you have an active project with us.
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts = [
    "PixeoCommerce.",
    `Project: ${storeName}`,
    `Received: ${receivedDate}`,
    "",
    "You have a new reply",
    `${senderName} replied about ${storeName}.`,
    "",
    excerpt,
    isTruncated ? `Read the full message in your dashboard: ${dashboardUrl}` : null,
    safeAttachment ? `Attachment: ${safeAttachment}` : null,
    "",
    `Reply in Dashboard: ${dashboardUrl}`,
    "Replying to this email won't reach us. Please reply in your dashboard.",
    `Need help? Contact support: ${PIXEO_HELP_URL}`,
  ].filter((line): line is string => line !== null);

  return {
    subject,
    html,
    text: textParts.join("\n"),
  };
}
