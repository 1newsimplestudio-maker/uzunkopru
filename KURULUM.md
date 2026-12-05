# Uzunköprü'de Yaşam — Ücretsiz Otomatik Hava Durumu Sistemi Kurulum Rehberi

Bu proje **100% ücretsiz (0 TL)** çalışacak şekilde tasarlanmıştır:
- **Hava Durumu Verisi:** Open-Meteo (Ücretsiz, API anahtarı gerekmez)
- **Site & Kart Üretimi:** Vercel Hobby Plan (Ücretsiz)
- **Zamanlayıcı (Cron):** Vercel Cron Jobs (Ücretsiz — her sabah ~08:00 TR saatinde otomatik çalışır)
- **Paylaşım:** Meta (Facebook) Graph API — Kendi sayfanız olduğu için **App Review gerekmez** ve **ücretsizdir**

---

## Adım 1: Projeyi GitHub'a Yükleyin

Bilgisayarınızda Git kurulu olmasa bile doğrudan tarayıcıdan 1 dakikada yükleyebilirsiniz:

1. [github.com](https://github.com) adresine girip yeni bir repo oluşturun (örnek ad: `uzunkopru-hava-durumu`, **Private** veya **Public** olabilir).
2. Repo sayfasında **"uploading an existing file"** linkine tıklayın.
3. Bilgisayarınızdaki `hava-durumu-site` klasörünün **içindeki tüm dosya ve klasörleri** (`api`, `assets`, `public`, `.github`, `package.json`, `vercel.json`, `KURULUM.md`) sürükleyip bırakın ve **Commit changes** deyin.

---

## Adım 2: Vercel'e Ücretsiz Bağlayın

1. [vercel.com](https://vercel.com) adresine **GitHub ile Giriş Yap (Continue with GitHub)** seçeneğiyle girin (Ücretsiz Hobby plan).
2. **Add New → Project** deyip az önce açtığınız `uzunkopru-hava-durumu` reposunu seçin.
3. Ayarlara dokunmadan **Deploy** butonuna basın (~20 saniyede siteniz yayına girer!).
4. Yayına girince sitenizi açtığınızda **canlı Uzunköprü hava durumu gönderi ve hikaye kartları anında çalışıyor olacak!** (İsterseniz bu aşamada bile her gün tek tıkla PNG indirip manuel paylaşabilirsiniz.)

---

## Adım 3: Facebook Sayfa ID ve "Süresiz" Page Access Token Alma (App Review Gerektirmez!)

Kendi Facebook sayfanıza otomatik paylaşım yapmak için şu adımları sadece **1 kez** yapmanız yeterlidir:

### 3.1. Meta Uygulaması Oluşturma
1. [developers.facebook.com](https://developers.facebook.com) adresine Facebook hesabınızla girin (**My Apps → Create App**).
2. Kullanım amacı olarak **Other (Diğer) → Business (İşletme)** seçip uygulamaya bir isim verin (örnek: `Uzunkopru Hava Bot`).
3. Uygulama açıldıktan sonra sol menüden **App Settings → Basic** kısmından **App ID** ve **App Secret** değerlerini not alın.
   *(Uygulama **Development Mode**'da kalabilir; sayfa yöneticisi siz olduğunuz için onay/App Review gerekmez.)*

### 3.2. Kısa Süreli Token Alma
1. [Graph API Explorer](https://developers.facebook.com/tools/explorer/) sayfasını açın.
2. Sağ üstten **Meta App** olarak kendi uygulamanızı seçin.
3. **User or Page** kısmından **Get User Access Token** seçin.
4. **Permissions** alanına şu 3 izni ekleyin:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
5. **Generate Access Token** butonuna basıp **"Uzunköprü'de Yaşam"** sayfanıza izin verin. Çıkan token'ı kopyalayın (`KISA_TOKEN`).

### 3.3. Süresiz (Never-Expiring) Sayfa Token'ına Çevirme
1. Tarayıcınızda şu adresi kendi bilgilerinizle açın (60 günlük kullanıcı token'ı verir):
   ```
   https://graph.facebook.com/v22.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=KISA_TOKEN
   ```
   Ekrandaki `access_token` değerini kopyalayın (`UZUN_USER_TOKEN`).

2. Şimdi şu adresi açın:
   ```
   https://graph.facebook.com/v22.0/me/accounts?access_token=UZUN_USER_TOKEN
   ```
3. Çıkan JSON listesinde **"Uzunköprü'de Yaşam"** sayfanızı bulun:
   - `"id"` değeri → **`FB_PAGE_ID`**
   - `"access_token"` değeri → **`FB_PAGE_ACCESS_TOKEN`** *(Bu token **süresizdir**!)*

> **Kontrol:** İsterseniz [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/) aracına `FB_PAGE_ACCESS_TOKEN` yapıştırıp **Expires: Never** yazdığını doğrulayabilirsiniz. *(Facebook hesap şifrenizi değiştirirseniz token sıfırlanır, o zaman 3.2 ve 3.3 adımlarını tekrarlayabilirsiniz.)*

---

## Adım 4: Vercel'e Anahtarları Ekleyin ve Yayınlayın

1. Vercel projenizde **Settings → Environment Variables** sekmesine girin ve şu 3 değişkeni ekleyin:
   - `FB_PAGE_ID` = Sayfanızın ID'si
   - `FB_PAGE_ACCESS_TOKEN` = Süresiz Sayfa Token'ı
   - `CRON_SECRET` = Kendi belirlediğiniz güçlü bir şifre (örnek: `uzunkopru2026_gizli_sifre`)
2. **Deployments** sekmesinden son dağıtımın sağındaki **... → Redeploy** butonuna basın.

---

## Adım 5: Test Edin!

1. Vercel sitenizi açın. Sağ üstte yeşil **"Facebook API Bağlı • Otomatik Yayın Aktif"** yazısını göreceksiniz.
2. Sağ alttaki panelde `CRON_SECRET` şifrenizi girin:
   - Önce **"Güvenli Test (Paylaşmadan Dene)"** ile kart üretimini kontrol edin.
   - Sonra **"Şimdi Facebook'ta Paylaş"** diyerek ilk otomatik gönderi ve hikayenizi yayınlayın!
3. Artık sistem `vercel.json` içindeki Cron Job ile **her sabah ~08:00'de** otomatik olarak Uzunköprü hava durumu kartlarını hazırlayıp hem gönderi hem hikaye olarak paylaşacaktır.

### Saat Değiştirmek İsterseniz
`vercel.json` dosyasındaki `"schedule": "0 5 * * *"` UTC saatidir:
- `0 4 * * *` → Türkiye saati ~07:00
- `0 5 * * *` → Türkiye saati ~08:00 (varsayılan)
- `0 6 * * *` → Türkiye saati ~09:00
