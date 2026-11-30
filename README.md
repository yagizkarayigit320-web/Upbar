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
- **Gün değiştirme:** üstteki alanı sağa/sola kaydır.
- **Sayfa değiştirme:** alttaki alanı veya başlığı kaydır, ya da alt menüye dokun.
- **Kilo / set / tekrar:** oklara bas veya sayıya dokunup yaz. Değerlerin aynı kaldığı harekette ✓ tuşuna bas.
- **Hareket taşıma:** hareket isminin olduğu yerden basılı tut; başka güne götürmek için üstte çıkan gün
  kutusuna veya ekran kenarına sürükle, istediğin yere bırak.
- **Dinlenme sayacı:** dinlenme süresine dokun.
- **8 haftalık kayıt:** her sütun bir haftadır (haftanın son kaydı). Sütuna dokunarak kaydı görebilir veya silebilirsin.
- **Kayıt saati, tema, kalori testi, yedek:** Kişisel sayfası.

## Notlar
- Veriler yalnızca telefonda tutulur; internet izni yoktur.
- Kayıt saatinde uygulama kapalıysa kayıt bir sonraki açılışta, antrenman gününün tarihiyle yapılır.
- Başlangıç programı `app/src/main/assets/data.js` dosyasındadır.
