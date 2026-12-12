type DigestUpdate = { message: string; url: string };
export const digestTimeZone = "Asia/Kolkata";
const indiaOffset = 330 * 60_000;

export function nextDigestAt(now: Date) {
  const local = new Date(now.getTime() + indiaOffset);
  const cutoff = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 3) - indiaOffset;
  return new Date(now.getTime() < cutoff ? cutoff : cutoff + 86_400_000);
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: digestTimeZone });

export function digestEmail(updates: DigestUpdate[], scheduledFor: Date, frontendOrigin: string, unsubscribe: string) {
  const entries = updates.map(({ message, url }) => {
    const target = new URL(url, frontendOrigin);
    const isBlog = /^\/blog\/[^/]+\/?$/.test(target.pathname);
    return { message, isBlog, url: isBlog ? new URL(target.pathname, frontendOrigin).href : target.href };
  });
  const groups = [
    { title: "New blog posts", action: "Read post", items: entries.filter(({ isBlog }) => isBlog) },
    { title: "Project updates", action: "View commit", items: entries.filter(({ isBlog }) => !isBlog) },
  ].filter(({ items }) => items.length);
  const date = dateFormat.format(scheduledFor);
  const text = [
    `Portfolio updates · ${date}`,
    ...groups.map(({ title, items }) => `${title}\n${items.map(({ message, url }) => `• ${message}\n  ${url}`).join("\n")}`),
    `Unsubscribe: ${unsubscribe}`,
  ].join("\n\n");
  const sections = groups.map(({ title, action, items }) => `
    <h2 style="font:700 19px Arial,sans-serif;color:#25221e;margin:24px 0 8px">${title}</h2>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
      ${items.map(({ message, url }) => `<tr><td style="border-bottom:1px solid #e5dbcf;padding:12px 0">
        <strong style="color:#25221e">${escapeHtml(message)}</strong><br>
        <a href="${escapeHtml(url)}" style="color:#913b29;font-size:14px">${action}</a>
      </td></tr>`).join("")}
    </table>`).join("");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <body style="margin:0;background:#f4efe8;color:#25221e;font:16px/1.6 Arial,sans-serif">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fffdf8;border:1px solid #e5dbcf;border-radius:12px">
          <tr><td style="padding:24px 28px;background:#28231f;color:#fffdf8">
            <p style="font-size:14px;margin:0">${escapeHtml(date)}</p>
            <h1 style="font:700 30px Georgia,serif;margin:4px 0 0">Portfolio updates</h1>
            <p style="margin:4px 0 0">Harish Nigam</p>
          </td></tr>
          <tr><td style="padding:0 28px 24px">${sections}</td></tr>
          <tr><td style="padding:20px 28px;background:#f4efe8;color:#625b51;font-size:14px">
            <p style="margin:0 0 12px">You’re receiving this because you subscribed to portfolio updates.</p>
            <a href="${escapeHtml(unsubscribe)}" style="display:inline-block;color:#25221e;background:#fffdf8;border:1px solid #9a897b;border-radius:6px;padding:8px 14px;font-weight:bold;text-decoration:none">Unsubscribe</a>
          </td></tr>
        </table>
      </td></tr></table>
    </body></html>`;
  return { subject: `Portfolio updates · ${date}`, text, html };
}
