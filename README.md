# Upbar (Android)

Kişisel antrenman / progressive overload takip uygulaması.

## Sıfırdan GitHub'a kurulum

### 0. Önce: telefondaki verilerini yedekle
Telefonda eski uygulama varsa aç → **Kişisel** → **Yedekle** (eski sürümde "Yedeği dosyaya kaydet").
Yeni uygulama eskisinin üzerine kurulur ve veriler kalır; yedek sadece güvenlik için.

### 1. Yeni depo (repository) aç
1. https://github.com adresine gir ve hesabınla giriş yap.
2. Sağ üstteki **+** → **New repository**.
3. **Repository name:** `upbar`
4. **Private**'ı seç (imza dosyası depoda olduğu için gizli olması daha güvenli).
5. "Add a README file" **işaretli olmasın**. **Create repository**'ye bas.

### 2. Dosyaları yükle
1. `Upbar.zip` dosyasını bilgisayarında bir klasöre çıkar (sağ tık → Tümünü ayıkla).
2. Çıkan `upbar` klasörünün **içine** gir. İçinde `.github`, `app`, `build.gradle`, `README.md` … görmelisin.
3. GitHub'daki boş depo sayfasında **uploading an existing file** bağlantısına tıkla.
4. `upbar` klasörünün **içindeki her şeyi** seç (Ctrl+A) ve tarayıcıdaki yükleme alanına sürükle.
   (Klasörün kendisini değil, içindekileri sürükle.)
5. Yükleme bitince en altta **Commit changes**'e bas.
6. Depo sayfasında `.github` klasörünün göründüğünü kontrol et. Görünmüyorsa:
   **Add file → Create new file** → ad kısmına `.github/workflows/build.yml` yaz →
   bilgisayardaki `upbar/.github/workflows/build.yml` dosyasını Not Defteri ile açıp içeriğini yapıştır → **Commit changes**.

### 3. APK'nın derlenmesini bekle
1. Depoda üstteki **Actions** sekmesine gir. "APK Derle" kendiliğinden başlar.
2. İlk derleme 5-10 dakika sürebilir. **Yeşil tik** çıkınca hazırdır.
3. Kırmızı çarpı çıkarsa üstüne tıkla → kırmızı adımı aç → hata metnini kopyalayıp gönder.
4. "Resource not accessible by integration" hatası alırsan: **Settings → Actions → General →
   Workflow permissions → Read and write permissions** → Save, sonra Actions'ta **Re-run jobs**.

### 4. Telefona kur
1. Telefonda GitHub'a gir (tarayıcıdan, hesabınla) → depo → sağdaki **Releases** → en üstteki sürüm → `Upbar.apk`'yı indir.
2. İndirilen dosyayı aç → "Bilinmeyen kaynaklardan yükleme" iznini ver → **Yükle**.
3. Eski uygulama yüklüyse **silme**, doğrudan üzerine kur; programların ve kiloların kalır.

### 5. (İsteğe bağlı) Google ile giriş ve adımlar
[GOOGLE_KURULUM.md](GOOGLE_KURULUM.md) dosyasındaki adımları bir kez yap.

## Sonraki güncellemeler
Değişen dosyaları aynı depoya yükle (**Add file → Upload files**, aynı klasör yapısıyla) ve **Commit changes** de.
Actions yeni APK'yı derler; Releases'tan indirip eskisinin üzerine kur.

**Silme / değiştirme:** `app/imza.keystore` (imza değişirse telefon güncellemeyi kabul etmez, Google girişi de çalışmaz)
ve paket adı `com.antrenman.takip`.

## Kullanım
- **Programlarım:** sağ alttaki + ile program oluştur ("Yapıştır" ya da "Kendin oluştur"). Programın yanındaki
  daireye dokunarak hangi programı kullanacağını seç. Gün kutusuna dokunarak aç; hareketi basılı tutup sürükleyerek taşı;
  günü basılı tutup başka günün üstüne bırakırsan iki gün yer değiştirir; dişli simgesinden günü taşı / sil.
- **Antrenman:** hareket kutularını sağa/sola kaydırarak gün değiştir. Oklarla ya da sayıya dokunup kiloyu gir.
  Dinlenme süresine dokununca sayaç başlar. Altta son 8/12/16/24 haftanın grafiği (artış yeşil, düşüş kırmızı).
- **Kişisel:** Google hesabı, haftalık toplam yük grafiği (kilo × set × tekrar, günlere göre renkli),
  kalori / su hesaplama, ölçüler, adımlar (Health Connect) ve dosyaya yedekleme.

## Notlar
- Uygulama internetsiz çalışır, veriler telefonda tutulur. Google hesabı bağlıysa değişiklikler internet gelince
  Google Drive'ındaki gizli uygulama klasörüne aktarılır.
- Eski sürümden güncellerken mevcut program otomatik olarak ilk program olur ve kullanılmaya devam eder.
