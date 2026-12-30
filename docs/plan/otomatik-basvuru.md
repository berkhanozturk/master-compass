# Otomatik başvuru ("benim yerime başvur") ürün planı

Hazırlanma tarihi: 4 Aralık 2026. Bu, Berkhan ve arkadaşının karar vermesi için yazılmış bir taslak.
- Kaynaklar link olarak verildi.
- **[TAHMİN]** ile işaretli rakamlar ve yargılar bana ait.
- Hukuki konular hukuk danışmanlığı yerine geçmez. Ücret almaya başlamadan önce bir avukata (KVKK ve tüketici hukuku) danışılmalı.

## 0. Kısa cevap

**Fikir:** Belgeleri bir kez yükle, programları onayla ya da reddet, gerisini sistem yapsın, sen yalnız onay ver.

**Fikrin değeri gerçek:** Alman başvuruları her portalda aynı bilgilerin tekrar tekrar girilmesi, belge yüklenmesi ve takvim takibiyle geçiyor.

**Tam otomasyon (sunucuda çalışan ajanın kullanıcı adına form doldurup göndermesi) MVP için doğru yol değil.** Dört nedeni var:
1. **Uni-assist ticari ajanslarla çalışmıyor.** Temsilciye ancak elle imzalanmış vekaletnameyle izin veriyor ([uni-assist AGB](https://www.uni-assist.de/agb/), [FAQ](https://www.uni-assist.de/faq/bewerbung-planen)).
2. **Kullanıcının yapması gereken adımlar çok.** Hesap açma, e-posta doğrulama, şartları kabul, "bilgilerimin doğru olduğunu beyan ederim" ve ödeme bunlar arasında.
3. **Tarayıcı ajanları yazma işlemlerinde güvenilmez.** Web Bench'in form doldurma ve giriş içeren WRITE görevlerinde en iyi ajan ~%47 başarıya ulaştı; insan gözetimiyle ~%71 (ikincil kaynak: [rtrvr.ai](https://rtrvr.ai/blog/web-bench-results), [Skyvern blog](https://www.skyvern.com/blog/web-bench-a-new-way-to-compare-ai-browser-agents)).
4. **Yüksek riskli veriyi sunucuda tutmak gerekir.** Pasaport, transkript ve oturum çerezleri buna dahil. Bu da KVKK ve GDPR yükünü büyütür.

**Önerilen yol: "Kullanıcı direksiyonda, yazılım yardımcı pilot."**
- **MVP:**
  - Onayla/reddet listesi.
  - Program başına başvuru planı ve belge kontrol listesi.
  - Takvim.
  - Yerelde (tarayıcıda) tutulan bir başvuru dosyası.
  - Kullanıcının kendi oturumunda alanları önceden dolduran bir tarayıcı eklentisi; ilk hedef uni-assist.
  - Gönder, öde ve beyan düğmelerine her zaman kullanıcı basar.
- **İleride:** Gözetimli ajan modu ve ücretli insan operatörü (concierge). Üniversitelerle resmi ortaklık varsa API.

---

## 1. Bugün repoda ne var (planın üzerine oturacağı zemin)

**Yapı:** Tamamen statik bir site. Backend, kullanıcı hesabı ve sunucu tarafı veri yok.
- **Uygulama:**
  - `master-compass/index.html` + `app.js` + `styles.css`.
  - Kullanıcı profili tarayıcıda `localStorage`'da tutuluyor (`master-compass-v1` anahtarı).
  - Profil içeriği: lisans alanı, not, ölçek, konu bazlı ECTS, İngilizce/Almanca, GMAT/GRE, vatandaşlık.
- **Uygunluk hesabı:** `app.js` içindeki `evaluate(p)`. Her program için şu kontrolleri yapıyor:
  - lisans alanı
  - konu ECTS kuralları (`ectsRules`, alternatifler arası VEYA)
  - kısmi mezuniyet
  - not: modifiye Bavyera formülü, uni-assist usulü ilk ondalıkta kesme, VPD notu seçeneği
  - bonus puan
  - İngilizce, Almanca, GMAT/GRE
  - harç
  - son başvuru tarihi
  - VPD için güvenli talep tarihi
- **Sonuç ve arayüz:** Her program dört durumdan birine düşüyor: `eligible` / `action` / `incomplete` / `no`. Arayüzde ayrıca bir "Shortlist" (`state.saved`) var.
- **Veri:**
  - `master-compass/data/<üniversite>.js` dosyaları `window.PROGRAMS` dizisine ekleme yapıyor. Toplam 179 program, 32 okul, WS 2027/28 dönemi.
  - Şema: `data/SCHEMA.md`.
  - Başvuruyla ilgili alanlar:
    - `application.route`: serbest metin; örnek: "Get a VPD from uni-assist first …, then apply online in Cologne's KLIPS portal".
    - `application.vpd`, `vpdWeeks`, `opens`, `deadline`, `eu`.
    - `documents`: serbest metin listesi.
    - `fees`, `sources`, `caveats`, `lastChecked`.
- **Portal çeşitliliği (veriden):** uni-assist (VPD'li ve VPD'siz), KLIPS (Köln), TUMonline, LMU portalları, STiNE (Hamburg), WueStudy, SPUR (Regensburg), AlmaWeb (Leipzig), RWTHonline, Bonn portalı, UDE portalı, özel okulların kendi portalları (WHU, FS, HHL, ESMT). Yani tek bir "başvuru formu" yok; en az 15 farklı arayüz var.
- **CI:**
  - `scripts/check-data.js` her push'ta veri şemasını doğruluyor.
  - Hata varsa GitHub Pages'e yayın durur.
  - Haftalık link kontrolü (lychee) kırık link için issue açıyor.
- **Yayın:** GitHub Pages; `pages.yml` `master-compass/` klasörünü yayımlıyor.
- **Lisans:** Repoda **LICENSE dosyası yok**. Satış hedefi için kritik (bkz. §9).

**Bunun sonuçları:**
1. **Onayla/reddet listesi hemen yapılabilir.** `state.saved` mantığı genişletilerek backend olmadan kurulabilir.
2. **Program başına yapılandırılmış başvuru verisi yok.** `route` ve `documents` serbest metin. Otomasyonun ilk ön koşulu bu verinin yapılandırılması.
3. **Belge kasası ve sunucu tarafı ajan, statik siteden backend'li bir servise geçiş demek.** Bu, güvenlik, hukuk ve maliyet açısından ürünün karakterini değiştirir. MVP'de belgeler kullanıcının cihazında kalırsa bu geçiş ertelenebilir.

---

## 2. Alman yüksek lisans başvurusu gerçekte nasıl işliyor

| Konu | Gerçek durum | Kaynak |
|---|---|---|
| **uni-assist** | 2003'te kurulmuş bir dernek (e.V.). 150'den fazla üye üniversite (kaynaklar 153 ile ~180 arası diyor). Yabancı belgeleri ön kontrolden geçirir. Ya başvuruyu üniversiteye iletir ya da VPD verir. | [Basın kiti](https://www.uni-assist.de/fileadmin/Downloads/Ueber_uns/Pressemitteilung/20_Jahre/uni-assist-Press_Kit.pdf) |
| **Hesap (My assist)** | Kayıt sonrası e-postayla aktivasyon linki gelir; 24 saat geçerli. Bilgiler kimlik belgesiyle aynı olmalı. **Tek hesap kuralı var:** birden fazla hesap açılırsa hesaplar bloke edilebilir. Kayıtta AGB ve gizlilik metni kabul edilir. | [Hesap sayfası](https://www.uni-assist.de/en/how-to-apply/apply-online/create-your-my-assist-account/), [FAQ](https://www.uni-assist.de/en/faqs/apply-online/) |
| **Ücret** | Dönem başına ilk tercih 75 €, aynı dönemdeki her ek tercih 30 €. İade edilmez. Kart (3-D Secure) veya havaleyle ödenir. Başkası da ödeyebilir. | [Ücretler](https://www.uni-assist.de/en/how-to-apply/pay-all-fees/handling-fees/), [FAQ](https://www.uni-assist.de/en/faqs/pay-all-fees/) |
| **Süre** | Normalde 4–6 hafta. 1 Aralık 2026 itibarıyla Türkiye dahil tüm bölgeler için 4–5 hafta. Son tarihten sonra gelen belgeler değerlendirilmez. | [Süreler](https://www.uni-assist.de/bewerben/bewerbung-planen/fristen-bearbeitungszeit/) |
| **VPD** | uni-assist'in verdiği ön değerlendirme belgesi; Alman ölçeğine çevrilmiş notu içerir. Başvuran indirir ve **üniversitenin kendi portalına kendisi yükler**. 1 yıl geçerli. Son tarihten en az 8 hafta önce talep edilmesi önerilir. | [VPD](https://www.uni-assist.de/en/how-to-apply/plan-your-application/vpd/) |
| **Belge gönderimi** | Kural olarak "tamamen dijital"; tek dosya en fazla 10 MB PDF. **İstisna:** üniversite onaylı (beglaubigt) kopya isterse ıslak imzalı kopyalar posta ile gönderilir; taranmış onaylı kopya kabul edilmez. | [FAQ](https://www.uni-assist.de/en/faqs/apply-online/), [Onaylı kopya](https://www.uni-assist.de/en/how-to-apply/assemble-your-documents/certified-copies-and-translations/) |
| **Türkiye'ye özel kurallar** | Çeviriler yalnız yeminli tercümandan kabul edilir ve tercüman damgasında bunun **Türkçe** yazması gerekir. Transkript tercihen e-Devlet'ten alınır. e-Okul PDF'i kabul edilir, ekran görüntüsü edilmez. e-Devlet barkodunun onaylı kopya yerine geçtiğine dair bir ifade bulunamadı. | [uni-assist – Türkiye](https://www.uni-assist.de/en/tools/info-country-by-country/details-country/country/tr/) |
| **Temsil ve ajanslar** | AGB § 1(4): başvuran, elle imzalanmış vekaletname ile temsilci atayabilir. uni-assist "kommerziellen Agenturen" ile çalışmadığını açıkça söylüyor. Otomatik erişim veya şifre paylaşımı hakkında açık bir madde bulunamadı. Gizlilik metninin tamamı okunamadı. | [AGB](https://www.uni-assist.de/agb/), [Vekaletname örneği](https://www.uni-assist.de/fileadmin/Downloads/Bewerbung/vollmacht_auskuenfte_handlungen_en.pdf) |
| **API ve ortaklık** | Herkese açık bir API ya da ajans/partner programı bulunamadı. | aynı kaynaklar |
| **Üniversite portalları** | Kamu üniversitelerinin büyük kısmı HISinOne kullanıyor (HIS üyelerinin ~%83'ü, 2023). Diğerleri: TUMonline/CAMPUSonline, KLIPS, STiNE, PORTA, STUMS vb. E-posta doğrulaması yaygın (örnek: HAW Hamburg, Greifswald HISinOne). CAPTCHA en azından bazı formlarda var (UDE). | [HIS up2date](https://www.his.de/fileadmin/his/downloads/HISup2date_Ausgabe_15.pdf), [HAW Hamburg](https://haw-hamburg.de/fileadmin/Studium/Studierendensekretariat/PDF/Bewerbung_Schritt_f%C3%BCr_Schritt.pdf), [UDE](https://www.uni-due.de/abz/studierende/download_registrierung.php) |
| **Beyanlar** | Formlarda "tüm bilgileri eksiksiz ve doğru verdiğimi beyan ederim" türü teyitler var. Freiburg'da başvuranın kendi işi olduğunun teyidi isteniyor ve yanlış beyan "ordnungswidrig" (idari suç). | [Münster](https://professional-school-portal.uni-muenster.de/files/9d44a59d-e8fc-4bb0-8190-11979aa3c52a/download), [Freiburg](https://master.econ.uni-freiburg.de/data/UFR-Bestaetigung-fuer-Bewerbung-Confirmation-for-application.pdf/at_download/file) |
| **hochschulstart (DoSV)** | Esasen lisans programlarını kapsar. Yüksek lisans için genelde gerekmez (örnek: HM). Gerekirse BID/BAN numaraları My assist'e girilir. **Bizim kapsamda neredeyse önemsiz.** | [hochschulstart FAQ](https://www.hochschulstart.de/faq), [HM](https://hm.edu/studium_1/bewerbung/faq_immatrikulation.en.html) |
| **APS ve dMAT** | APS yalnız Çin, Vietnam ve Hindistan için zorunlu. Hindistan'da işletme, ekonomi ve mühendislik yüksek lisans adaylarına yaz dönemi 2027'den itibaren dMAT da zorunlu. Türkiye için APS yok. | [Saarland](https://www.uni-saarland.de/en/studies/international/further-info/certificate-authenticity-aps.html), [aps-india.de](https://aps-india.de/) |
| **Onaylı kopya kuralları** | Üniversiteye göre değişir. Heidelberg: başvuruda yükleme, kayıtta onaylı kopya. FAU: başvuruda da onaylı kopya. Hamburg: kayıtta istemiyor, sonradan isteyebilir. | [Heidelberg](https://uni-heidelberg.de/en/study/application-enrolment/starting-in-an-advanced-academic-semester/documents-required-for-application-to-higher-academic-semesters-masters-degree-programmes), [FAU](https://fau.eu/study/from-abroad/important-information/notes-on-certification-of-documents), [Hamburg](https://www.uni-hamburg.de/en/campuscenter/bewerbung/bachelor-staatsexamen/zulassung-einschreibung/amtliche-beglaubigung.html) |
| **Başvuru ücretleri (özel okullar)** | WHU MiM 100 €, Frankfurt School MiM 100 €, ESMT MGM 75 €. | [WHU](https://www.whu.edu/en/programs/master-of-science-programs/master-in-management/application-admissions/), [FS](https://www.frankfurt-school.de/en/home/programmes/master/master-in-management), [ESMT](https://esmt.berlin/master-programs/master-global-management/admissions) |
| **Son tarihler** | Her üniversite kendisi belirler. Örnekler: Marburg ekonomi 01.04–15.07, TU Chemnitz 01.04–15.07, HWR Berlin 15.03–15.05. Bizim verideki tarihler (`application.deadline`) zaten program bazında. | [Marburg](https://www.uni-marburg.de/de/studium/nach-dem-abschluss/masterstudium/masterbewerbung/bewerbungsfristen-master), [TU Chemnitz](https://www.tu-chemnitz.de/wirtschaft/fakultaet/studieninteressierte.php.en) |
| **Vize** | Bloke hesap yılda 11.904 €. Auswärtiges Amt'ın Auslandsportal'ı 28 uzun süreli amaç için çevrimiçi başvuru alıyor, öğrenim de dahil; biyometri için şahsen gitmek yine şart. Türkiye'de başvurular iDATA üzerinden. Türkiye'deki temsilciliklerin öğrenci vizesini Auslandsportal'dan alıp almadığı ve resmi bekleme süreleri doğrulanamadı. | [Sperrkonto](https://www.auswaertiges-amt.de/en/sperrkonto/388600), [Auslandsportal](https://www.auswaertiges-amt.de/de/2775146-2775146), [Türkiye temsilcilikleri](https://tuerkei.diplo.de/tr-de/service/05-VisaEinreise/-/2170670) |

**Ürün için çıkarımlar:**
- **Tipik bir Türk başvuranın akışı:**
  1. uni-assist hesabı açılır.
  2. Belgeler yüklenir.
  3. Tercih sayısına göre ücret ödenir.
  4. Değerlendirme beklenir (4–6 hafta).
  5. Yol iki türlüdür:
     - **a)** uni-assist başvuruyu üniversiteye iletir.
     - **b)** VPD gelir; kullanıcı üniversitenin kendi portalında ayrı bir hesap açar, formu doldurur ve VPD'yi yükler.
  6. Bazı programlar ek olarak onaylı kopyanın posta ile gönderilmesini ister.
- **Darboğazlar yazılımın çözebileceği yerlerde değil:**
  - Erken başlamak (VPD için 8 hafta).
  - Doğru belgeyi doğru biçimde hazırlamak: yeminli tercüme, e-Devlet transkripti, Diploma Supplement.
  - Program başına motivasyon mektubu ve CV.
  - Son tarihleri kaçırmamak.
- **Form doldurma işin yalnızca bir parçası.** Program başına ~20–40 dakika sürüyor [TAHMİN]. Asıl zaman kaybı planlama, belge hazırlığı ve takip.

---

## 3. Kullanıcı akışı

```
[1 Profil]  ->  [2 Belge kasası]  ->  [3 Uygunluk sonucu]  ->  [4 Onayla/Reddet]
                                                                     |
     +---------------------------------------------------------------+
     v
[5 Başvuru planı] -> [6 Çalıştırma: portal başına] -> [7 Onay noktaları] -> [8 Gönderildi/Takip]
```

1. **Profil (bugün var).** Not, ECTS, diller. MVP'de ek alanlar: kimlik bilgileri (ad, doğum tarihi, uyruk, adres), eğitim geçmişi (lise, üniversite, tarihler), sınav tarihleri. Hepsi kullanıcının cihazında tutulur.
2. **Belge kasası.**
   - Kullanıcı belgeleri tipine göre yükler: pasaport, lise diploması, YKS sonucu, lisans diploması veya öğrenci belgesi, transkript, Diploma Supplement, yeminli tercümeler, dil sertifikası, CV, motivasyon mektubu, referans.
   - Her belge için meta veri tutulur: dil, tercüme olup olmadığı, onaylı kopyası olup olmadığı, son geçerlilik tarihi. Örnek: IELTS/TOEFL "2 yıldan eski olmasın" kuralı (Köln verisinde var).
   - Sistem kontrol eder: PDF mi, 10 MB altında mı, sayfalar eksik mi, tercüme damgası Türkçe mi (manuel onay kutusu), e-Devlet barkodu var mı.
   - MVP'de dosyalar tarayıcıda (IndexedDB) kalır; sunucuya gitmez.
3. **Uygunluk sonucu (bugün var).** Mevcut 4 durum.
4. **Onayla/Reddet sayfası.**
   - Tek sayfada uygun ve "neredeyse uygun" programlar listelenir.
   - Her satırda: son tarih, VPD gerekip gerekmediği, portal, ücret, eksik belge sayısı.
   - Kullanıcı ✓ / ✕ işaretler. ✓ verilenler "başvuru sepeti"ne girer.
   - Sepet toplamı gösterilir: uni-assist ücreti (75 € + 30 € × (n−1)), özel okul ücretleri, VPD gerekiyorsa en geç talep tarihi.
   - Aynı fakülteye tercih sınırı uyarısı verilir. Örnek: Köln WiSo yılda en fazla 3 program.
5. **Başvuru planı (otomatik).** Sepet portal bazında gruplanır:
   - "uni-assist: 4 tercih tek seferde".
   - "Köln KLIPS: VPD geldikten sonra".
   - "WHU: doğrudan".
   Her grup için tarihli bir yapılacaklar listesi ve takvim (.ics dışa aktarma) üretilir.
6. **Çalıştırma.** Teknik seçenekler §4'te. Önerilen MVP:
   - Kullanıcı portalı kendi tarayıcısında açar ve kendisi giriş yapar.
   - Eklenti "Doldur" düğmesi gösterir.
   - Alanlar profil verisinden doldurulur, belgeler doğru yükleme alanlarına önerilir.
   - Eklenti her sayfada neyi doldurduğunu vurgular.
7. **Onay noktaları (atlanamaz).** Bkz. §5.1.
8. **Gönderildi ve takip.**
   - Kullanıcı "gönderdim" işaretler ve başvuru numarasını, gelen e-postayı ve tarihi girer.
   - Durumlar sırasıyla:
     1. uni-assist'te değerlendirmede
     2. eksik belge istendi
     3. iletildi / VPD alındı
     4. üniversitede
     5. kabul / ret
   - Hatırlatmalar: VPD geldi mi, üniversite portalı açıldı mı, onaylı kopya postalandı mı.
   - v1'de gelen e-postaların ayrıştırılması isteğe bağlı olarak eklenebilir.

---

## 4. Teknik seçenekler: dürüst karşılaştırma

| | (1) Destekli ön doldurma: tarayıcı eklentisi ve rehberli kontrol listesi | (2) Sunucu tarafı tarayıcı ajanı: Playwright + LLM, kullanıcının yetki verdiği oturumla | (3) Resmi API veya ortaklık | (4) İnsan operatör (concierge) |
|---|---|---|---|---|
| **Fizibilite** | Yüksek. Chrome/Edge eklentisi (Manifest V3), içerik betikleriyle alan doldurma ve dosya önerme. İş ilanı dünyasında aynı model yaygın (Simplify Copilot, LazyApply). | Teknik olarak mümkün. Hesap açma, e-posta doğrulama, CAPTCHA ve beyan adımlarında kullanıcıya dönmek zorunda; bu da "arka planda" vaadini zayıflatır. | uni-assist ve üniversiteler için herkese açık API bulunamadı. uni-assist ajanslarla çalışmıyor. Kısa vadede **yok**. | Yüksek. Ajansların bugün yaptığı iş. Hukuken uni-assist'te vekaletname gerektirir. |
| **Güvenilirlik** | Yüksek, çünkü insan her sayfayı görüyor. Hatalar görünür ve anında düzeltilebilir. | Orta-düşük. Web Bench WRITE görevlerinde ajanlar %11–47 başarılı, insan gözetimiyle ~%71 (ikincil kaynak, [rtrvr.ai](https://rtrvr.ai/blog/web-bench-results)). Online-Mind2Web'de Operator insan değerlendirmesinde %61 ([arXiv 2504.01382](https://arxiv.org/abs/2504.01382)). Ajanın "başardım" deyip başaramaması bilinen bir hata türü ([Skyvern](https://www.skyvern.com/blog/web-bench-a-new-way-to-compare-ai-browser-agents)). | Olsaydı en yüksek. | Yüksek ama insan hatası var. Kaliteyi süreç ve kontrol listesi belirler. |
| **Başvuru başına maliyet** | Neredeyse sıfır: eklenti kullanıcının makinesinde çalışır. Sabit maliyet: alan eşleme bakımı. | [TAHMİN] Tarayıcı saati kuruş düzeyinde (Browserbase ~0,10–0,12 $/saat, Steel 0,08 $/saat: [Browserbase](https://docs.browserbase.com/account/billing/plans), [Steel](https://docs.steel.dev/overview/pricinglimits)). Karmaşık çok sayfalı formda LLM adımları ~0,5–2 $ ([Browser Use maliyet örneği](https://wetheflywheel.com/en/radar/browser-use-review/)). Yeniden denemeler ve insan kontrolü eklenince gerçek maliyet daha yüksek. | – | [TAHMİN] Başvuru başına 30–90 dk iş. Türkiye'de ajans paketleri 500 € (yalnız başvuru) ile 2.500 € (tam paket) arası ([Deutschstudent](https://deutschstudent.com/almanada-egiim-universite-egitimi), [İnfoyed](https://www.infoyed.com.tr/almanyada-universite-egitimi/), [Orbis](https://orbisedu.com.tr/yurtdisinda-yuksek-lisans/almanya/almanya-universite-yerlestirme-paket-ucretleri/)). |
| **Portal değişince bakım yükü** | Orta. Alan eşlemeleri her portal için ayrı tutulur. Tek bir kod tabanına dayandığı için HISinOne kurulumları benzer olabilir; ama her üniversite kendine göre yapılandırıyor, bu doğrulanmadı. Bozulduğunda kullanıcı elle doldurur, yani **zarif bozulma**. | Daha az seçici gerektirir, çünkü LLM sayfayı "okur". Ama bozulma sessiz olabilir: yanlış alana yanlış değer. Her portalda test hesabı gerekir; bu, gerçek başvuru hesabı demek, sorunlu. | – | Düşük teknik yük, yüksek operasyon yükü. |
| **Hukuk ve ToS riski** | **En düşük.** Başvuran kendisi, kendi hesabında, kendi beyanıyla işlem yapar; yazılım klavye kısayolu gibi çalışır. Yine de portal şartları okunmalı. | **Yüksek.** Oturum çerezi ve şifre sunucuda tutulur. uni-assist'in tek hesap kuralı ve ajans karşıtı tutumu, olağandışı erişim nedeniyle hesap blokesi, CAPTCHA'ya takılma. Giriş yapılmış alanda otomasyon site şartlarına tabidir ([Meta v. Bright Data](https://techcrunch.com/2024/01/24/court-rules-in-favor-of-a-web-scraper-bright-data-which-meta-had-used-and-then-sued); AB'de şartlarla otomatik çıkarım yasaklanabilir: [Ryanair v PR Aviation](https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case)). Yanlış başvurunun sorumluluğu bize kayar. | Düşük, ama mevcut değil. | Orta. "Ticari ajans" konumuna düşer; uni-assist bunlarla çalışmıyor. Vekaletname, sorumluluk sigortası ve sözleşme gerekir. |
| **Karar** | **MVP ve v1 bu.** | Ancak v2'de, **gözetimli** modda, kullanıcının kendi tarayıcısında (ör. eklenti içinden). Sunucuda şifre ve çerez yok. | Takip edilmeli (bkz. §8). | v1'de ek ücretli "son kontrol" hizmeti olarak denenebilir. Form doldurma değil, inceleme. |

**Bir ara yol: kullanıcının kendi tarayıcısında çalışan ajan.**
- Seçenek 2'nin riskli kısmı ajanın sunucuda olması. Aynı LLM yardımı eklentinin içinde, kullanıcının açık oturumunda yapılabilir.
- Bu durumda şifre ve çerez bize hiç gelmez; kullanıcı her adımı ekranda görür.
- Örnekler: OpenAI'nin ajanı giriş, ödeme ve CAPTCHA'da kontrolü kullanıcıya bırakıyor ([OpenAI](https://openai.com/index/introducing-operator/)). Claude for Chrome da tarayıcı içi bir örnek.
- **Prompt injection riski var:** kötü niyetli bir sayfa ajanı yönlendirebilir. Anthropic hiçbir tarayıcı ajanının buna karşı bağışık olmadığını söylüyor ([Anthropic](https://www.anthropic.com/research/prompt-injection-defenses)). Bu yüzden ajan yalnız izinli alan adlarında (portal listesi) çalışmalı ve hiçbir zaman "gönder/öde" düğmesine basmamalı.

---

## 5. Tasarımın etrafından dolaşamayacağı kısıtlar

### 5.1 Kullanıcının kendisinin yapması gerekenler

Ya kullanıcı yapar, ya da her biri tek tek açıkça onaylanır. MVP'de hepsini kullanıcı yapar.

- **Hesap açma:** uni-assist ve her üniversite portalı. Kimlik bilgileri kullanıcıya ait; tek hesap kuralı var.
- **E-posta doğrulama linkine tıklama:** Kullanıcının posta kutusu, ona ait.
- **Şartları ve gizlilik metnini kabul etme:** Kişinin kendi hukuki işlemi.
- **"Bilgilerim doğrudur" beyanı ve imza:** Yanlış beyan idari suç olabilir (Freiburg örneği).
- **Ücret ödeme:** 3-D Secure zaten kullanıcıyı gerektiriyor. Biz para tutmuyoruz, kart bilgisi görmüyoruz.
- **Son "Gönder" düğmesi.**
- **CAPTCHA:** **Aşılmaz, çözdürülmez, servis kullanılmaz.** Kullanıcı kendisi çözer. Bazı tarayıcı altyapıları "CAPTCHA çözme" özelliği sunuyor; bunu kullanmamak bir ürün kuralıdır.

### 5.2 Portal şartları ve bot karşıtı önlemler

- Her hedef portal için şartlar (AGB/Nutzungsbedingungen) okunup bir tabloya geçirilir: otomasyon yasağı, temsil kuralları.
- Yasak açıksa o portalda yalnız kontrol listesi modu çalışır.
- Eklenti hız sınırına takılacak trafik üretmez: insan hızında, tek sekmede, sayfa başına bir doldurma.
- Portal "bot" uyarısı verirse eklenti kendini kapatır.

### 5.3 KVKK ve GDPR

- **Veri türleri:** Pasaport, transkript, diploma, fotoğraf ve adres kişisel veri.
  - GDPR Art. 9'daki özel nitelikli veri listesinde değiller. Fotoğraf yalnız biyometrik tanıma için işlenirse özel nitelik kazanır ([GDPR Recital 51](https://gdpr-info.eu/recitals/no-51/), [Art. 9](https://gdpr-info.eu/art-9-gdpr/)).
  - Kimlik numarası ve pasaport numarası yüksek risklidir.
  - KVKK'da da sağlık ve din gibi özel nitelikli veriler hariç, bunlar genel kişisel veri. Ancak kimlik belgesindeki din hanesi gibi alanlara dikkat [TAHMİN, hukukçuya sorulmalı].
- **MVP mimarisi riski azaltır:** Belgeler ve profil kullanıcının cihazında kalır; sunucuya gönderilmez. Bu durumda işlenen veri yok denecek kadar az olur. Yine de gizlilik metni yazılmalı.
- **Sunucuya veri alındığında (v1+):**
  - **Hukuki dayanak:** Sözleşmenin ifası (KVKK m.5/2-c, GDPR Art. 6(1)(b)). Açık rıza yalnız gerektiği yerde kullanılır.
  - **Yurt dışına aktarım:**
    - Türkiye'den bir AB veya ABD sunucusuna aktarım, KVKK m.9 (2024 değişikliği) kapsamında öncelikle yeterlilik kararı, yoksa standart sözleşme ister.
    - Standart sözleşme imzadan sonra 5 iş günü içinde Kurul'a bildirilmelidir.
    - Açık rıza artık yalnız "arızi" aktarımlar için var; düzenli bir platform işleyişinin dayanağı olamaz ([KVKK – Yurt dışına aktarım](https://www.kvkk.gov.tr/Icerik/2053/Yurtdisina-Aktarim), [Standart sözleşmeler](https://kvkk.gov.tr/Icerik/7991/Standard-Contracts)).
    - Not: kvkk.gov.tr erişimde TLS hatası verdi; bu noktalar arama özetleri ve bir hukuk haber sitesinden doğrulandı.
  - **GDPR'ın uygulanması:** AB'de yerleşik bir şirket kurulursa veya AB'deki kişilere hizmet hedeflenirse doğrudan uygulanır. AB'de yerleşik işleyenler (hosting) de GDPR'a tabidir.
  - **Saklama:** Başvuru dönemi bitince (ör. dönem sonu + 90 gün) belgeler otomatik silinir. Kullanıcı istediği an "tümünü sil" yapabilir.
  - **Şifreleme:** Aktarımda TLS. Depoda belge başına anahtar. Mümkünse istemci tarafında şifreleme; o zaman sunucu belgeyi okuyamaz.
  - **İşleyenler (processors):** Hosting, depolama ve varsa LLM sağlayıcısı. Her biriyle veri işleme sözleşmesi (DPA) yapılır ve VERBİS kaydı gerekip gerekmediği kontrol edilir.
  - **LLM'e belge göndermek ayrı bir aktarımdır.** Mümkünse yalnız gerekli alanlar gönderilir; pasaport görüntüsü gönderilmez.
- **AB Yapay Zeka Yasası:**
  - Kabulü "belirleyen" AI sistemleri yüksek risklidir. Yalnız program öneren bir eşleştirme platformu bu kapsamda değil ([AI Act Service Desk – Annex III](https://ai-act-service-desk.ec.europa.eu/en/education-and-vocational-training)).
  - **Sonuç:** Ürünü "kabul tahmini" diye pazarlamayın. "Gereksinim kontrolü" diye pazarlayın.

### 5.4 Yanlış başvurunun sorumluluğu

- uni-assist AGB § 6'ya göre doğru tercih ve eksiksiz belgeden başvuran sorumlu.
- Biz bir alanı yanlış doldurursak kullanıcı 75 € ücreti ve bir dönemi kaybedebilir.
- **Önlemler:**
  - Her doldurmadan sonra "kontrol et" ekranı: hangi alan hangi kaynaktan, kullanıcı tek tek onaylar.
  - Hizmet şartlarında sorumluluk sınırı ve "son kontrol sizdedir" ifadesi. Tüketici hukukunda bu sınır mutlak değil; avukata sorulmalı.
  - Veri hatalarını azaltmak için `lastChecked`, `caveats` ve kaynak linkleri zaten var; plan ekranında da gösterilmeli.
  - Ücretli hizmette Türkiye'nin Mesafeli Sözleşmeler Yönetmeliği uygulanır: 14 gün cayma hakkı var. Hizmet kullanıcının onayıyla hemen başlatılırsa cayma hakkı istisnası ancak açıkça onay alınırsa işler ([Mevzuat, m.15](https://www.lexpera.com.tr/mevzuat/yonetmelikler/mesafeli-sozlesmeler-yonetmeligi)).

### 5.5 Giriş bilgileri

- **Şifre saklamayın.** MVP ve v1'de kullanıcı her zaman kendisi giriş yapar; eklenti yalnız açık oturumda çalışır.
- Sunucuya oturum çerezi gönderilmez.
- Kullanıcı şifre yöneticisi kullanıyorsa onu kullanmaya devam eder.
- Bir gün sunucu tarafı mod yapılırsa:
  - Kısa ömürlü, kullanıcının o an başlattığı bir oturum aktarımı kullanılır.
  - Oturum her çalıştırmada yeniden başlatılır.
  - Hiçbir zaman şifre alınmaz.

---

## 6. Mimari taslak (mevcut repo üzerine)

### 6.1 Bileşenler

```
master-compass/ (statik site, GitHub Pages — bugünkü)
  app.js            uygunluk + yeni: sepet, plan, takvim
  apply/            yeni sayfa(lar): belge kasası, onayla/reddet, plan, takip
  data/*.js         program verisi + yeni yapılandırılmış alanlar
  portals/*.js      yeni: portal tanımları ve alan eşlemeleri
extension/          yeni: Chrome/Edge MV3 eklentisi (ön doldurma, yükleme önerisi)
scripts/check-data.js  genişletilir: yeni alanların doğrulaması
(v1+) api/          isteğe bağlı backend: hesap, şifreli yedek, hatırlatma e-postası
```

- **Veri yolu (MVP):** Site ile eklenti, aynı makinede kullanıcının dışa aktardığı bir "başvuru paketi" üzerinden konuşur:
  - Ya JSON dosyası ve ayrı belge dosyaları,
  - ya da eklentinin sitenin sayfasından `postMessage` ile aldığı veri.
- Sunucu yok. Site statik kaldığı için bugünkü CI ve GitHub Pages yayını aynen çalışır.

### 6.2 Veri modeli eklemeleri

**Program verisi (`data/*.js`, SCHEMA.md'ye eklenecek):**
```js
application: {
  // mevcut: route, vpd, vpdWeeks, opens, deadline, note, eu
  portal: "uni-assist" | "uni-assist-vpd" | "own",   // yeni: yapılandırılmış yol
  portalId: "klips-koeln",                            // yeni: portals/ içindeki tanım
  applyUrl: "https://...",                            // yeni: başvuru giriş sayfası
  maxChoices: { scope: "wiso-koeln", n: 3 },          // yeni, isteğe bağlı
  certifiedCopies: "none" | "at-enrolment" | "by-post-at-application", // yeni
},
documentsRequired: [                                  // yeni: documents[] yanına, tipli
  { type: "transcript", lang: ["de","en"], translation: "sworn", certified: false },
  { type: "motivation-letter", maxWords: 1000 },
]
```

**Portal tanımı (`portals/<id>.js`, yeni):**
```js
{ id: "uni-assist", name: "uni-assist My assist", baseUrl: "https://my.uni-assist.de",
  tosReviewed: "2026-12-04", automationAllowed: "unclear", captchaSeen: false,
  pages: [ { match: "/profile", fields: [ { selector: "#firstName", from: "applicant.givenName" }, ... ] } ],
  uploads: [ { selector: "...", docType: "transcript" } ],
  lastVerified: "YYYY-MM-DD" }
```
- `check-data.js` genişletilir:
  - Her `portalId` bir portal tanımına işaret etmeli.
  - Her `from` yolu başvuran şemasında var olmalı.
  - `lastVerified` 180 günü geçerse uyarı verilmeli.
- Haftalık link kontrolü `applyUrl` alanlarını da kapsar.

**Başvuran profili (yalnız cihazda, MVP):**
- Mevcut `state.profile`'a eklenecek alanlar: `applicant.{givenName, familyName, birthDate, birthPlace, nationality, passportNo?, address, email, phone}`, `education[]` (okul, ülke, başlangıç-bitiş, not, ölçek), `tests[]` (tür, skor, tarih).
- Pasaport numarası isteğe bağlı olmalı ve ayrı bir uyarıyla istenmeli.

**Belge deposu (IndexedDB, cihazda):**
```js
{ id, type, fileName, mime, size, sha256, lang, isTranslation, translator: "sworn", certifiedCopyAvailable, issuedAt, expiresAt?, notes }
```

**Başvuru çalıştırması (durum makinesi):**
```
draft -> planned -> waiting_user_account -> prefilling -> needs_user (checkpoint)
      -> user_reviewing -> submitted_by_user -> fee_paid_by_user
      -> at_uni_assist -> (missing_docs <-> at_uni_assist) -> forwarded | vpd_received
      -> (vpd_received -> own_portal_prefilling -> ... -> submitted_to_university)
      -> decision_admitted | decision_rejected | withdrawn | failed(reason)
```
- Her geçişte `actor` (`user` / `extension` / `system`), zaman damgası ve kısa açıklama tutulur.
- `failed` durumu her zaman bir "elle devam et" yolu sunar.

**Denetim günlüğü (audit log):**
- Her doldurma kaydı: hangi alan, hangi değer kaynağı, hangi sayfa, zaman.
- Her kullanıcı onayı da kaydedilir.
- Değerin kendisi değil özeti (hash) tutulur.
- Kullanıcı günlüğü indirebilir. Bir anlaşmazlıkta "biz ne yaptık, kullanıcı ne onayladı" sorusunun cevabı burada.

### 6.3 İnsan onay kapıları

| Kapı | Ne zaman | Kullanıcı ne görür |
|---|---|---|
| G0 | Sepeti onaylarken | Program listesi, toplam ücret, son tarihler, tercih limitleri |
| G1 | Her portal için ilk girişte | "Hesabı siz açın / giriş yapın" + link. Eklenti bekler. |
| G2 | Her sayfa doldurulduktan sonra | Doldurulan alanlar vurgulu. "Doğru mu?" Kullanıcı düzeltir veya onaylar. |
| G3 | Belge yüklemelerinde | "Bu alana `transcript_tr_en.pdf` yüklenecek." Kullanıcı onaylar. |
| G4 | Beyan, şart kabulü, ödeme, gönder | Eklenti **hiçbir şey yapmaz**. Yalnız "Bu adımı siz yapın" der. |
| G5 | Gönderim sonrası | Başvuru numarası ve tarih girilir; takip başlar. |

### 6.4 Hataların gösterilmesi

- **Alan bulunamazsa:** O alan kırmızı listelenir ("bu alanı elle doldurun: değer burada"). Kopyala düğmesi sunulur.
- **Portal yapısı değişmişse:** Sayfa eşleşmezse eklenti doldurmaz. "Bu portal için eşleme güncel değil" der. Kullanıcı isterse anonim bir hata raporu gönderir; kişisel veri içermez, yalnız URL yolu ve alan sayısı.
- Her program kartında "son doğrulama tarihi" ve "bilinen sorun" rozeti gösterilir.

---

## 7. Aşamalı yol haritası

### MVP (2–4 hafta, tek kişi + Claude)

**Kapsam:**
1. Onayla/reddet sayfası ve sepet. Toplam uni-assist ücreti, VPD tarihleri, tercih limiti uyarıları.
2. Yapılandırılmış başvuru verisi: önce yalnız **uni-assist kullanan programlar ve VPD'li programlar** için `portal`, `applyUrl`, `certifiedCopies`, `documentsRequired`. `check-data.js` doğrulaması.
3. Başvuru planı ve takvim. Portal bazında tarihli adımlar, `.ics` dışa aktarma.
4. Belge kontrol listesi ve yerel belge kasası (IndexedDB). Türkiye'ye özel ipuçları: yeminli tercüme damgası Türkçe olmalı, e-Devlet transkripti tercih edilir, Diploma Supplement 4.2.
5. Yerel takip ekranı. Manuel durum güncellemesi ve hatırlatma.
6. **İsteğe bağlı, zaman kalırsa:** yalnız **uni-assist** için ön doldurma eklentisi (profil ve eğitim geçmişi sayfaları). Gönder, öde ve beyan adımları yok.

**Kapsam dışı:**
- Sunucu, kullanıcı hesabı, ödeme alma.
- Üniversitelerin kendi portalları.
- LLM ajanı, e-posta okuma, motivasyon mektubu yazma.

**Başarı ölçütü:**
- 10–20 gerçek Türk kullanıcı sepet ve plan oluşturur.
- Bunların en az yarısı planı izleyerek uni-assist başvurusu yapar ve "faydalı" der.
- Eklenti yapıldıysa uni-assist formunda alanların en az %80'i doğru dolar ve kullanıcı yalnız kontrol eder.

**Dikkat:**
- uni-assist alan eşlemesini çıkarmak gerçek bir hesabın içini görmeyi gerektirir. Bu Berkhan'ın kendi hesabı olabilir.
- Test için sahte veriyle hesap açmak tek hesap kuralı ve beyan yükümlülüğü nedeniyle **yapılmamalı**.
- Eşleme yalnız gerçek başvuru yapan kullanıcıların kendi oturumunda, onların izniyle doğrulanmalı.

### v1 (2–4 ay)

**Kapsam:**
- **Eklenti genişler:** En çok kullanılan 3–5 üniversite portalı (KLIPS, TUMonline, HISinOne tabanlı bir portal, WueStudy), VPD sonrası akış için.
- **İsteğe bağlı hesap ve şifreli yedek:**
  - İstemci tarafında şifreleme; sunucu belgeleri okuyamaz.
  - AB'de barındırma.
  - KVKK standart sözleşmesi ve Kurul'a bildirim.
  - Gizlilik metni ve saklama politikası.
- Hatırlatma e-postaları.
- **Ödeme ve fiyatlandırma** (bkz. §8).
- **Ücretli "insan son kontrol" hizmeti:** Bir danışman belge setini ve formu gönderim öncesinde inceler. Biz göndermeyiz.
- **Yeni ülke desteği:** 10'luk CGPA ölçeği (Hindistan, Pakistan), ülkeye göre İngilizce muafiyet.

**Kapsam dışı:** Sunucu tarafı ajan, şifre saklama, kullanıcı adına gönderim.

**Başarı ölçütü:**
- Bir başvuru dönemi boyunca 200+ aktif kullanıcı.
- Ödeme yapan dönüşümü ≥ %5 [TAHMİN, hedef].
- Eklentiyle doldurulan formlarda düzeltme oranı < %10.
- Sıfır veri ihlali.

### Daha sonra (v2+)

- **Gözetimli LLM ajanı, tarayıcı içinde:** Eşlemesi olmayan portallar için.
  - Yalnız izinli alan adlarında çalışır.
  - Her sayfada G2 onayıyla ilerler; G4 adımları her zaman kullanıcıda.
  - Başarı ve hata oranı sürekli ölçülür.
- **Gelen kutusundan durum çıkarma:** İzinli Gmail/Outlook bağlantısı.
- Motivasyon mektubu ve CV yardımı. Yazıyı kullanıcı sahiplenmeli; bazı programlar "kendi işim" beyanı istiyor.
- **Resmi kanallar:**
  - uni-assist veya üniversitelerle görüşme. Ajans değil, "başvuru öncesi hazırlık aracı" olarak konumlanma.
  - DAAD'ın ücretsiz [Study Guide Germany](https://www.daad.de/en/studying-in-germany/advisory-service/daad-study-guide-germany/) aracı rakip ve aynı zamanda olası bir veri ortağı.
- **Sunucu tarafı ajan:** Ancak bir portal yazılı izin verirse ya da API sunarsa.

---

## 8. İş tarafı (kısaca)

**Rakipler ve fiyat çapaları:**
- **Türkiye'deki ajanslar:**
  - Deutschstudent: yalnız başvuru 500 €, 10 başvurulu paket 900 € ([kaynak](https://deutschstudent.com/almanada-egiim-universite-egitimi)).
  - Fernweh Consulting: başvuruyu öğrencinin yaptığı paket 550 €, tam paket 1.400 € ([kaynak](http://fernwehconsulting.eu/)).
  - Orbis Edu: standart paket 2.000 € ([kaynak](https://orbisedu.com.tr/yurtdisinda-yuksek-lisans/almanya/almanya-universite-yerlestirme-paket-ucretleri/)).
  - İnfoyed: tam paket 2.500 € ([kaynak](https://www.infoyed.com.tr/almanyada-universite-egitimi/)).
  - Kariyer Destek: 14.950–29.950 TL ([kaynak](https://kariyerdestek.de/)).
  - Armut ilanları: 550–23.820 TL ([kaynak](https://armut.com/fiyatlari/almanya-egitim-danismanligi_8347)).
  - Bazı fiyat sayfaları eski (2022/23); teyit edilmeli.
- **Hindistan:**
  - MSI Germany: ₹29.999 (3 başvuru) – ₹1,2 lakh ([kaynak](https://msingermany.com/pricing/basic)).
  - LeapScholar: ₹9.999 – ₹1,56 lakh ([kaynak](https://leapscholar.com/questions/what-services-do-you-provide-for-a-masters-application-to-germany-and-what-are-the-costs)).
- **Platformlar:**
  - ApplyBoard ve IDP öğrenciye ücretsiz; gelirleri okul komisyonu ([ApplyBoard](https://assist.applyboard.com/hc/en-us/articles/44721851801997-What-is-ApplyBoard-A-Student-s-Guide-to-Studying-Abroad), [IDP](https://www.idp.com/india/about-idp/why-idp/)). Alman kamu üniversitelerinin komisyon ödediğine dair bir kaynak bulunamadı. Harçsız sistemde bu model bizim için büyük olasılıkla yok.
  - Studyportals öğrenciye ücretsiz; üniversiteler reklam ve lead için ödüyor ([Studyportals](https://studyportals.com/partnership/student-recruitment)).
  - Compounder: aylık 9,99 € premium ([kaynak](https://www.compounder.eu/en/premium-membership)).
  - Yeni "benim yerime başvur" ajanları da çıkıyor; örnek: Scooler AI "Skye" beta, Temmuz 2026 ([haber](https://thecondia.com/partners/scooler-ai-skye-agent-university/)).
- **İş başvurusu otomasyonu emsali:**
  - Simplify+ haftalık 19,99 $ / aylık 39,99 $ ([kaynak](https://academy.techpresso.co/reviews/is-simplify-plus-worth-it)).
  - LazyApply 99–249 $ ([kaynak](https://aitoolsatlas.ai/tools/lazyapply/pricing)).
  - LinkedIn otomasyon araçlarını yasaklıyor ve hesap kısıtlıyor ([LinkedIn](https://www.linkedin.com/help/linkedin/answer/a1341387)). Platform şartlarına aykırı otomasyonun nasıl biteceğine dair iyi bir uyarı.

**Kim ne için öder [TAHMİN, test edilmeli]:**
- **Ücretsiz:** Uygunluk kontrolü (bugünkü site). Trafik ve güven motoru, ücretsiz kalmalı.
- **Öğrenci, dönem başına tek ödeme:** "Başvuru Paketi". Sepet, plan, takvim, belge kontrolü, eklenti ve takip. Fiyat aralığı 19–49 € veya TL karşılığı. Ajansların 500 €+ fiyatına karşı açık bir değer önerisi.
- **Ek ücretli:** İnsan son kontrolü (başvuru başına 15–40 €). Yeminli tercüme ve noter yönlendirmesi (ortak tercüme büroları; komisyon modeli).
- **Ortaklık geliri:** Bloke hesap sağlayıcıları (Expatrio 119 € kurulum, Fintiba 159 € kurulum; [karşılaştırma](https://www.yourweg.com/resources/expatrio-vs-fintiba-vs-coracle)) ve sağlık sigortası. Bu firmaların ortaklık programlarının koşulları doğrulanmadı.
- **İleride B2B:** Üniversitelere veya özel okullara nitelikli aday görünürlüğü (Studyportals modeli). Bu durumda tarafsızlık algısı korunmalı ("sponsorlu" etiketi).

**Ana iş riskleri:**
- **Mevsimsellik:** Gelir yılda 2–3 aya yoğunlaşır (Mart–Temmuz).
- **Veri doğruluğu:** 179 programın her yıl elle güncellenmesi gerekiyor; ekip küçük.
- **Taklit edilebilirlik:** Büyük oyuncular aynı özelliği ekleyebilir. DAAD aracı ücretsiz.
- **Ödeme gücü:** Hedef pazarlarda düşük; Türk lirası oynak.
- **Platform riski:** uni-assist veya bir portal eklentiyi engellerse ya da şartlarını değiştirirse ilgili özellik çöker. Ürün eklentisiz de değerli kalmalı.

---

## 9. Karar verilmesi gereken açık sorular

1. **Mülkiyet ve lisans:** Repoda LICENSE yok. Bu yüzden telif kodun yazarında; çatallamak kodu kullanma ve satma hakkı vermez. Satış hedefi varsa Berkhan ve arkadaşı yazılı olarak şunlarda anlaşmalı:
   - Ortaklık payları.
   - Lisans (kapalı mı, açık kaynak mı).
   - Veri setinin (program verisi) sahipliği.
   - Kimin hangi tüzel kişilikle satacağı (Türkiye'de şahıs şirketi mi, AB'de şirket mi).
2. **Konumlanma:** "Başvuru hazırlık aracı" mı, yoksa "biz başvururuz" diyen bir ajans mı? Bu plan ilkini öneriyor. İkincisi uni-assist'in ajans karşıtı tutumu ve sorumluluk nedeniyle çok daha riskli.
3. **Belgeler sunucuya hiç gelmeli mi?** MVP'de hayır öneriliyor. v1'de gelecekse istemci tarafı şifreleme kabul ediliyor mu?
4. **Hangi portallar önce?** Öneri: uni-assist, ardından VPD sonrası en çok kullanılan 3 portal. Hangileri olacağı verideki program sayısına göre seçilmeli.
5. **Fiyat ve ödeme:** TL mi, € mi? Ödeme sağlayıcısı (iyzico, Stripe; Stripe Türkiye'de doğrudan yok, kontrol edilmeli). Ücretsiz deneme?
6. **Dil:** Site İngilizce. Türkçe arayüz eklenecek mi? Türkiye ilk pazar olduğu için reklam ve dönüşüm açısından önemli.
7. **Ülke genişlemesi:** Hindistan ve Pakistan için 10'luk CGPA, APS/dMAT adımları ve ülkeye göre İngilizce muafiyeti ne zaman eklenecek? Bkz. `docs/arastirma/kaynak-ulkeler.md`.
8. **İnsan hizmeti:** "Son kontrol" hizmetini kim verecek? Bir danışmanla gelir paylaşımı mı?
9. **Hukuk:** Ödeme almadan önce KVKK, mesafeli satış ve sorumluluk sınırları için bir avukatla görüşülecek mi? Bütçe?
10. **Etik çizgi:** Motivasyon mektubu yardımında nereye kadar gidilecek? Bazı programlar "kendi işim" beyanı istiyor.

---

## 10. Doğrulanamayanlar

- uni-assist kayıt sayfasında CAPTCHA olup olmadığı. Şifre sıfırlamada var.
- uni-assist gizlilik metninin tam içeriği.
- HISinOne kurulumlarının ne kadar benzer olduğu.
- Türkiye'deki Alman temsilciliklerinin öğrenci vizesi için Auslandsportal'ı kullanıp kullanmadığı ve resmi randevu bekleme süreleri.
- VPD için ayrı bir ücret olup olmadığı (resmi sayfada yazmıyor).
- e-Devlet barkodlu belgelerin onaylı kopya yerine kabul edilip edilmediği.
- Ajans fiyatlarının güncelliği. Bazı sayfalar 2022/23 tarihli.
- Web Bench WRITE başarı oranları birincil kaynaktan değil, katılımcı bir şirketin blogundan.
- Bloke hesap ve sigorta firmalarının ortaklık programı koşulları.
