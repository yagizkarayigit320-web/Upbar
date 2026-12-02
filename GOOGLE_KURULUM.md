# Google ile giriş kurulumu (bir kerelik)

Uygulama verileri senin Google Drive'ında, **yalnızca bu uygulamanın görebildiği gizli bir klasörde**
(`appDataFolder`) saklar. Drive'ında görünen bir dosya oluşmaz, başka hiçbir yere veri gitmez.

Google'ın bu uygulamaya izin vermesi için bir kerelik Google Cloud ayarı gerekiyor (~10 dakika, ücretsiz).
Ekran adları İngilizce/Türkçe arayüze göre biraz farklı olabilir; ikisini de yazdım.

## 1. Proje oluştur
1. https://console.cloud.google.com adresine Google hesabınla gir.
2. Üstteki proje seçiciden **New project / Yeni proje** → ad: `Upbar` → **Create / Oluştur**.
3. Üstte yeni projenin seçili olduğundan emin ol.

## 2. Google Drive API'yi aç
1. Sol menü → **APIs & Services / API'ler ve Hizmetler** → **Library / Kitaplık**.
2. `Google Drive API` ara → aç → **Enable / Etkinleştir**.

## 3. İzin ekranını ayarla
1. Sol menü → **Google Auth Platform** (eski adı: *OAuth consent screen / OAuth izin ekranı*) → **Get started / Başlayın**.
2. Uygulama adı: `Upbar`, destek e-postası: kendi e-postan → İleri.
3. **Audience / Kitle**: `External / Harici` → İleri → iletişim e-postası: kendi e-postan → kabul et → **Create / Oluştur**.
4. **Audience / Kitle** sayfasında **Test users / Test kullanıcıları** → **Add users** → kendi Gmail adresini ekle → Kaydet.
5. **Data access / Veri erişimi** → **Add or remove scopes** → şu üçünü ekle → Güncelle → Kaydet:
   - `https://www.googleapis.com/auth/drive.appdata` (verilerin yedeği)
   - `https://www.googleapis.com/auth/userinfo.email` (bağlı e-posta)
   - `https://www.googleapis.com/auth/userinfo.profile` (profil fotoğrafı)

> Uygulama "test" aşamasındayken Google yaklaşık haftada bir tekrar giriş isteyebilir; uygulamada
> "Google oturumu sona erdi" yazarsa tekrar **Google ile giriş yap**'a basman yeterli, veriler kaybolmaz.
> İstersen **Audience** sayfasında **Publish app / Uygulamayı yayınla** diyebilirsin; Google ek doğrulama
> isterse yayınlamadan test aşamasında kullanmaya devam et.

## 4. Android istemcisi oluştur
1. **Google Auth Platform** → **Clients / İstemciler** → **Create client / İstemci oluştur**.
2. Application type / Uygulama türü: **Android**.
3. Ad: `Upbar Android`
4. Package name / Paket adı:
   ```
   com.antrenman.takip
   ```
5. SHA-1 certificate fingerprint / SHA-1 sertifika parmak izi (`app/imza.keystore` dosyasının imzası):
   ```
   78:ED:61:B2:91:54:B0:DB:93:44:93:04:76:1B:82:9A:32:AC:2B:CF
   ```
6. **Create / Oluştur**. İndirmen gereken bir dosya yok.

## 5. Telefonda
1. Projeyi GitHub'a yükle, yeni APK'yı **eskisini silmeden** üzerine kur.
2. Uygulama → **Kişisel** → **Google ile giriş yap** → hesabını seç → izin ver.
3. Hepsi bu. Bundan sonra her değişiklik birkaç saniye içinde Google hesabına kaydedilir.
   Uygulamayı silsen ya da telefon değiştirsen, giriş yapınca tüm programların ve kiloların geri gelir.

## Hata alırsan
| Uygulamadaki mesaj | Sebep |
| --- | --- |
| "Google Cloud ayarı eksik ... (kod 10)" | 4. adımdaki paket adı veya SHA-1 yanlış ya da istemci oluşturulmamış. |
| "Drive erişimi reddedildi (403)" | 2. adımda Google Drive API açılmamış. |
| Google ekranında "Erişim engellendi / uygulama test aşamasında" | 3.4'te kendi Gmail'ini test kullanıcısı olarak ekle. |
| "İnternet bağlantısı yok" | Telefonun internete bağlı olduğundan emin ol. |
| "Giriş iptal edildi" / "Giriş ekranı kapatıldı" | Google'ın "Bu uygulama doğrulanmadı" uyarısında **Devam**'a basılmadı (bkz. aşağıda), ya da hesap test kullanıcısı değil (3.4). |
| "Giriş başarısız (kod ...)" | Kodu ve mesajı not et; çoğunlukla 3. veya 4. adımdaki bir ayardır. |

### "Google bu uygulamayı doğrulamadı" uyarısı
Uygulama test aşamasında olduğu için giriş sırasında Google bu uyarıyı gösterir. Normaldir:
**Devam / Continue**'ya bas (bazı telefonlarda önce **Gelişmiş / Advanced** → **Upbar'a git**), sonra çıkan izin
ekranında kutucukların **hepsini işaretle** ve **Devam**'a bas. "Geri dön" ya da geri tuşu girişi iptal eder.

`app/imza.keystore` dosyasını değiştirme: SHA-1 bu dosyadan gelir, değişirse giriş çalışmaz.

## Adımlar (Health Connect)
Adımlar için Google Cloud ayarı gerekmez. Google Fit'in uygulamalara veri veren bağlantısı 1 Mayıs 2024'ten beri
yeni uygulamalara kapalı ve 2026 sonunda tamamen kaldırılıyor; adımlar bu yüzden telefondaki
**Health Connect**'ten okunur:
1. Google Fit → Profil → Ayarlar (dişli) → **Health Connect ile senkronize et**'i aç.
   (Samsung Health, Fitbit vb. kullanıyorsan onların ayarlarında da Health Connect eşitlemesi var.)
2. Uygulama → Kişisel → **Adımlar** → **İzin ver** → "Adımlar" okuma iznini aç.
Android 13 ve öncesinde Health Connect Play Store'dan yüklenir; Android 14 ve sonrasında telefonda hazır gelir.
