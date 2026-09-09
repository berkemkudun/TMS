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

---

# Proje Yük Listesi (`/yuk`)

Projelerde kullanılan cihazları tek tek seçip, hangi mahalde kaç adet kullanıldığını
belirleyerek **standart Excel formatında** proje yük listesi üreten modül.

## Ne yapar?

- **Cihaz kütüphanesi** — marka, model, cihaz adı, fotoğraf, ölçüler (en × boy × yükseklik),
  gerilim / akım / güç / faz ve serbest teknik bilgiler. Bir kez tanımlanır, tüm projelerde
  tekrar kullanılır.
- **Mahal kütüphanesi** — yat ve villa projelerinde sık kullanılan mahaller hazır listeden
  tek tıkla eklenir.
- **Projeler** — mahal ekle, kütüphaneden cihaz seç, adet gir. Aynı cihaz farklı mahallere
  farklı adetlerle eklenebilir. Toplam cihaz ve toplam yük otomatik hesaplanır.
- **Listeleme** — mahal bazlı liste, cihaz bazlı toplam adet, marka/tip dağılımı,
  toplam elektriksel yük, fotoğraf, ölçüler ve teknik bilgiler.
- **Excel çıktısı** — kendi standart dosyanız şablon olarak kullanılır.

## Kurulum

1. Supabase → **SQL Editor → New query** → `update-v7.sql` içeriğini yapıştırıp **Run**.
2. Fotoğraflar için **Storage**’da `photos` adında **public** bucket bulunmalı
   (rapor uygulaması için zaten oluşturulduysa yeterlidir).
3. Uygulamada **Ayarlar** sayfası tabloların hazır olup olmadığını denetler.

## Excel şablonu nasıl çalışır?

**Excel Şablonları** sayfasından mevcut projelerinizden birinin `.xlsx` dosyasını yükleyin.
Dosyadan şunlar okunur ve yeni projelerde birebir uygulanır:

| Okunan | Açıklama |
|---|---|
| Sayfa adı | Çıktının sayfa adı aynı olur |
| Başlık satırı ve üstündeki kapak satırı | Konumu, metni ve biçimi korunur |
| Sütun başlıkları ve genişlikleri | Karakter cinsinden birebir |
| Hücre renkleri | ARGB ve **tema renkleri + tint** dâhil |
| Yazı tipi, boyut, kalınlık, renk | Başlık ve gövde ayrı ayrı |
| Kenarlıklar ve hizalama | Kaydırma (wrap), dikey/yatay hizalama |
| Satır yükseklikleri | Başlık ve gövde için ayrı |
| Fotoğraf sütunu | Görsellerin bulunduğu sütundan tespit edilir |
| Dondurma, otomatik filtre, kılavuz çizgi, sayfa yönü | Aynen uygulanır |

Sütun başlıkları (`LOCATION`, `PRODUCT CODE`, `BRAND`, `PRODUCT DETAIL`, `PRODUCT PHOTO`,
`PRODUCT TYPE`, `NUMBER OF PRODUCT`, `PRODUCT DIMENSIONS`, `SUPPLY`, `LOAD`, ayrıca
`MODEL`/`CODE`/`DEVICES`/`IMAGE`/`QUANTITY`/`SIZE` gibi karşılıkları) otomatik tanınır.
Yanlış eşleşen sütunu şablon ekranından elle düzeltebilirsiniz — ekranda canlı önizleme vardır.

**Mahal renk döngüsü:** şablonda mahal blokları dönüşümlü renklerle boyanmışsa, bu renk
sırası öğrenilir ve yeni projede her mahal grubu aynı sırayla boyanır. Bir sütun baştan
sona tek renkse (ör. `SUPPLY`/`LOAD` sütunlarının kendi rengi) o renk sabit kalır.

Çıktıda ayrıca:

- Fotoğraflar fotoğraf sütununa, hücreye **ortalanmış** olarak gömülür (en-boy oranı korunur).
- Adet sütununa canlı `SUM` formülü ile **TOPLAM** satırı eklenir.
- **MAHAL ÖZETİ**, **CİHAZ ÖZETİ** ve **PROJE BİLGİSİ** sayfaları eklenir
  (şablon ekranından kapatılabilir).

Şablon yüklemezseniz, uygulamayla gelen **TMS Standart Yük Listesi** biçimi kullanılır.

## Yük hesabı

Bir cihazın gücü şu sırayla belirlenir:

1. Girilen **güç (W)** değeri
2. Girilen **gerilim × akım** (trifazede `P = √3·U·I·cosφ`)
3. Serbest metinde geçen güç — ör. `≈0.91 A @ 230 V (210 W max consumption)` → **210 W**
4. Serbest metinden çıkarılan **gerilim × akım**

Böylece eski listelerden gelen metin hâlindeki değerler de toplamlara katılır.
`Pasif` işaretli cihazlar (hoparlör vb.) yük hesabına girmez.

## Proje kayıtları neden bozulmaz?

Bir cihaz projeye eklendiğinde, cihazın **o andaki tüm bilgileri** proje satırına kopyalanır
(*snapshot*). Kütüphanedeki cihazı sonradan değiştirseniz — hatta silseniz — eski projeler
ve Excel çıktıları aynen kalır.

Kütüphanede değişen bir cihaz varsa proje sayfasında uyarı çıkar; ilgili satırın
**⟳ Kütüphaneden tazele** düğmesiyle, değişen alanların eski/yeni karşılaştırmasını
gördükten sonra güncel bilgileri alabilirsiniz.

Cihazın fotoğrafını değiştirdiğinizde eski görsel **silinmez**; böylece o fotoğrafı kullanan
eski projelerin Excel çıktıları bozulmaz.

## Yedekleme

**Ayarlar → Veri yedeği** ile cihaz kütüphanesi, mahaller, şablonlar ve tüm projeler tek bir
JSON dosyasına aktarılır; aynı ekrandan geri yüklenir.

## Teklif Formu

Aynı proje hem **yük listesi** hem **teklif formu** üretir — mahaller ve cihazlar ortaktır,
teklife yalnızca fiyat bilgisi eklenir.

### Kurulum

Supabase → **SQL Editor** → `update-v8.sql` çalıştırın. Cihazlara fiyat alanları,
projelere teklif alanları ve firma künyesi tablosu eklenir.

### Fiyatlar nereden gelir?

1. **Cihaz kütüphanesi** — her cihazın satış fiyatı, para birimi, maliyeti ve tedarikçi
   iskontosu tanımlanır. Teklifte varsayılan olarak bu fiyat kullanılır.
2. **Proje satırı** — Teklif sekmesindeki tabloda satırın fiyatını yazarak yalnızca o proje
   için değiştirebilirsiniz; kütüphanedeki fiyat değişmez.
3. **Genel fiyat farkı** — Teklif ayarlarındaki yüzde tüm birim fiyatlara uygulanır.

Fiyat da cihazın anlık görüntüsüne (snapshot) dondurulur: kütüphanedeki zam **eski
teklifleri değiştirmez**.

### Teklif formunda neler var?

- Müşteri adı, **TEKLİF FORMU** başlığı, firma şubeleri ve proje künyesi (ad, adres,
  açıklama, tarih, teklif no)
- `PROJECT DETAILS` bandı, ardından **mahal bazlı gruplar**:
  MODEL · BRAND · DESCRIPTION · IMAGE · TYPE · QTY. · PRICE · TOTAL PRICE
- Her grubun sonunda **ARA TOPLAM**, en altta **mahal bazlı özet**,
  **PROJE GENEL TOPLAMI KDV HARİÇ**, **KDV** ve **GENEL TOPLAM**
- Ödeme koşulları ve notlar
- Fotoğraflar IMAGE sütununa gömülür

Bütün toplamlar **canlı Excel formülüdür** — müşteriyle görüşürken adet veya fiyatı Excel’de
değiştirdiğinizde ara toplamlar ve genel toplam kendiliğinden güncellenir.

### Maliyet ve kârlılık

**Teklif + maliyet dökümü** düğmesi, teklife ayrıca **MALİYET & KÂRLILIK** sayfası ekler:
satır bazında birim satış/maliyet, satış ve maliyet toplamı, kâr, kârlılık yüzdesi ve
kur girildiyse ₺ karşılığı. Bu sayfa yalnızca iç kullanım içindir; müşteriye gönderilecek
dosyada **Teklif formu** düğmesini kullanın.

### Hizmet kalemleri

Mühendislik, montaj, programlama gibi cihaz olmayan kalemler **+ Hizmet kalemi** ile
eklenir. Kütüphaneye yazılmaz, yalnızca o projede kalır ve teklifte normal satır gibi görünür.

## Excel’den ürün içe aktarma

**Cihaz Kütüphanesi → ⬆ Excel’den içe aktar** ile mevcut yük listesi veya teklif
dosyalarınızdaki ürünler kütüphaneye alınır:

- Sayfa, başlık satırı ve sütun anlamları otomatik bulunur; yanlış eşleşeni açılır menüden
  düzeltirsiniz, liste anında yeniden okunur.
- Marka + model eşleşen ürünler **kütüphanede** olarak işaretlenir ve varsayılan olarak
  seçilmez — mükerrer kayıt oluşmaz.
- Fiyat sütunu varsa para birimi hücre biçiminden anlaşılır (€, $, ₺, £).
- Ara toplam, ödeme koşulu gibi ürün olmayan satırlar elenir.

Dosya 4 MB’ı aşıyorsa (Vercel istek sınırı) bir kopyasından fotoğrafları silip yükleyin —
içe aktarma için fotoğraflar gerekmez.

## Vercel'e dağıtım

Modül Vercel'in sunucusuz fonksiyon sınırlarına göre ayarlanmıştır:

| Sınır | Nasıl ele alındı |
|---|---|
| Fonksiyon süresi (Hobby: 60 sn) | `maxDuration`: Excel üretimi 60 sn, şablon okuma 30 sn |
| İstek gövdesi 4,5 MB | Şablon yüklemede sınır 4 MB; aşılırsa ne yapılacağını söyleyen Türkçe hata döner |
| Yanıt gövdesi 4,5 MB (arabellekli) | Excel **akışla** gönderilir (`Transfer-Encoding: chunked`), böylece büyük dosyalar da inebilir |
| Fonksiyon paketi boyutu | İzlenen paket ~1,7 MB — `exceljs` yalnızca sunucu tarafına giriyor |
| Dosya sistemi yok | Hiçbir yerde diske yazılmıyor; her şey bellekte ve Supabase Storage'da |

Ek önlemler:

- **Fotoğraflar tarayıcıda küçültülür** (en uzun kenar 1000 px). Böylece hem yükleme
  hem de Excel çıktısı hafif kalır; 250 KB altındaki görseller olduğu gibi yüklenir.
- Excel üretilirken fotoğraflar için toplam bütçe uygulanır. Bütçe aşılırsa dosya yine
  üretilir, atlanan fotoğraf sayısı `X-Yuk-Uyari` başlığıyla bildirilir ve arayüzde uyarı çıkar.
- Şablon çözümlemesi sırasında hata olursa akış başlamadan **JSON hata** döner;
  bozuk/yarım dosya inmez.

### Ortam değişkenleri

Yük listesi modülü ek değişken istemez; rapor uygulamasıyla aynı Supabase bağlantısını
kullanır (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).

Süre sınırını artırmak isterseniz (çok fotoğraflı büyük projeler için) Vercel'de Pro plana
geçip `app/api/yuk/export/route.js` içindeki `maxDuration` değerini yükseltebilirsiniz.
