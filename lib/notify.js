// ntfy.sh üzerinden ücretsiz push bildirimi.
// Her kullanıcı telefonuna "ntfy" uygulamasını kurup kendi kanalına abone olur.
const SUFFIX = 'lryachts-7k3mq2'; // kanal adlarını tahmin edilmez yapan ek

export const topicFor = (user) => {
  const slug = user.toLowerCase().replace('İ', 'i').replace('ı', 'i');
  return `tmsraporlar-${slug}-${SUFFIX}`;
};

// başlıkta Türkçe karakter desteği (RFC 2047)
const enc = (t) => '=?UTF-8?B?' + btoa(unescape(encodeURIComponent(t))) + '?=';

export async function notifyUsers(users, title, body, url) {
  await Promise.allSettled(users.map((u) =>
    fetch(`https://ntfy.sh/${topicFor(u)}`, {
      method: 'POST',
      body,
      headers: {
        'Title': enc(title),
        'Tags': 'sailboat',
        ...(url ? { 'Click': url } : {}),
      },
    })
  ));
  // E-posta (opsiyonel, Resend anahtarı varsa sunucu tarafında gönderilir)
  try {
    await fetch('/api/notify-email', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ users, title, body, url }),
    });
  } catch {}
}
