# Over Out (Android)

## APK nasıl alınır?
1. GitHub'da yeni bir depo (repository) oluştur.
2. Zip'i bilgisayarda aç. Klasörün **içindekileri** depoya yükle (*Add file → Upload files*, sürükle-bırak) ve *Commit changes* de.
3. `.github/workflows/build.yml` dosyasının yüklendiğini kontrol et. Yoksa: *Add file → Create new file*,
   dosya adına `.github/workflows/build.yml` yaz, içeriğini yapıştır, kaydet.
4. **Actions** sekmesinde "APK Derle" işleminin yeşil tik almasını bekle.
5. Deponun **Releases** bölümünden `OverOut.apk` dosyasını telefona indir ve kur
   (Android "bilinmeyen kaynaklardan yükleme" izni ister).

Yeni sürümü eskisinin üzerine kurabilirsin, veriler silinmez. `app/imza.keystore` dosyasını silme veya değiştirme.

## Kullanım
- **Gün değiştirme:** hareket kutularını sağa/sola kaydır.
- **Sayfa değiştirme:** başlığı veya 8 haftalık tabloyu kaydır, ya da alt menüye dokun.
- **Kilo / set / tekrar:** oklara bas veya sayıya dokunup yaz. Değişiklikler anında 8 haftalık tabloya yazılır.
  Değerler geçen seferkiyle aynıysa sayıya dokunup "Tamam" demen bugünü kaydeder.
- **Hareket taşıma:** hareket isminin olduğu yerden basılı tut; başka güne götürmek için üstte çıkan gün
  kutusuna veya ekran kenarına sürükle, istediğin yere bırak.
- **Dinlenme sayacı:** hareket isminin yanındaki süreye dokun.
- **8 haftalık kayıt:** her sütun bir haftadır (haftanın son kaydı). Sütuna dokunarak kaydı görebilir veya silebilirsin.
- **Tema, kalori testi, yedek:** Kişisel sayfası.

## Notlar
- Veriler yalnızca telefonda tutulur; internet izni yoktur.
- Başlangıç programı `app/src/main/assets/data.js` dosyasındadır.
