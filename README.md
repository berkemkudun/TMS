# TMS Raporlar

Fotoğraftan kusur/servis raporu çıkaran, proje takibi, ekip içi paylaşım ve mesajlaşma içeren mobil öncelikli web uygulaması. TMS Teknoloji Yönetim Sistemleri (yat, villa, rezidans ve kurumsal otomasyon). Kullanıcılar: MBB, ADY, BK, ECP.

## Kurulum (adım adım)

### 1. Supabase (veritabanı + fotoğraf deposu, ücretsiz)
1. supabase.com'da hesap aç, "New project" de.
2. Sol menüden **SQL Editor** → New query → bu klasördeki `supabase.sql` içeriğini yapıştır → **Run**.
3. Sol menüden **Storage** → **New bucket** → isim: `photos` → **Public bucket** kutusunu işaretle → oluştur.
4. **Project Settings → API** sayfasından şu ikisini kopyala: `Project URL` ve `anon public` key.

### 2. Anthropic API (Claude analizi)
1. console.anthropic.com'a gir, **API Keys** bölümünden bir anahtar oluştur.

### 3. Vercel'e deploy
1. Bu klasörü GitHub'a yükle (yeni repo).
2. vercel.com → **New Project** → repoyu seç.
3. **Environment Variables** kısmına şunları ekle:

| İsim | Değer |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `ANTHROPIC_API_KEY` | Anthropic anahtarın |
| `PASS_MBB` | MBB'nin şifresi |
| `PASS_ADY` | ADY'nin şifresi |
| `PASS_BK` | BK'nin şifresi |
| `PASS_ECP` | ECP'nin şifresi |

4. **Deploy** butonuna bas. Bitti.

## Yerelde çalıştırmak istersen
```bash
npm install
# .env.local dosyası oluşturup yukarıdaki değişkenleri yaz
npm run dev
```

## Notlar
- Şifreler Vercel ortam değişkenlerinde tutulur; değiştirmek için Vercel'de değeri güncelle ve redeploy et.
- Bu MVP'de Supabase RLS kapalı; uygulama link + şifre ile korunuyor. İleride gerçek auth'a (Supabase Auth) geçiş kolayca yapılabilir.
