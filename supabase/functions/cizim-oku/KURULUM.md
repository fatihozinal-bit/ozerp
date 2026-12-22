# Resimden ölçü okuma: bir kerelik kurulum

**Bu servis isteğe bağlıdır ve her okuma ücretlidir.** CAD programından çıkmış PDF, DXF ve STEP dosyaları servis olmadan, bilgisayarda ücretsiz okunur. Servis yalnız fotoğraf ve taranmış çizim içindir.

CNC Programı (CAM) sayfasındaki **Yapay zekâ ile oku (ücretli)** düğmesi bu servisi çağırır. Servis kurulana kadar düğme "Okuma servisine ulaşılamadı" der; programın geri kalanı etkilenmez.

Anahtarı kimseye göndermeyin, sohbete ya da GitHub'a yazmayın. Yalnız 3. adımdaki gizli alana girilir.

## 1. Claude API anahtarı alın
1. <https://platform.claude.com> adresinde hesap açın. Bu hesap claude.ai aboneliğinden ayrıdır, kullandıkça ücretlenir.
2. **Billing** bölümünden bakiye yükleyin, **Limits** bölümünden aylık harcama sınırı koyun.
3. **API Keys** bölümünden yeni anahtar oluşturup kopyalayın.

## 2. Servisi Supabase'e ekleyin
1. Supabase'de OzERP projesini açın, soldan **Edge Functions**'a girin.
2. Yeni işlev oluşturun ve tarayıcıdaki düzenleyiciyi seçin (*Deploy a new function › Via Editor*).
3. Adı tam olarak `cizim-oku` yazın.
4. Düzenleyicideki örnek kodu silin, bu klasördeki `index.ts` dosyasının tamamını yapıştırıp yayınlayın (*Deploy*).
5. İşlevin **Details** sekmesinde **Verify JWT** seçeneğini kapatın. Oturumu servis kendisi denetler: programa giriş yapmamış biri kullanamaz.

## 3. Anahtarı gizli alana girin
**Edge Functions › Secrets** bölümünde adı `ANTHROPIC_API_KEY`, değeri 1. adımdaki anahtar olan bir kayıt ekleyin.

## 4. Dışarıdan üyeliği kapatın
**Authentication › Sign In / Providers** bölümünde yeni kullanıcı kaydı (*Allow new users to sign up*) kapalı olsun. Açık kalırsa dışarıdan biri üye olup sizin hesabınızdan okuma yaptırabilir.

## 5. Deneyin
Ölçülerini bildiğiniz bir parçanın PDF'ini yükleyip **Yapay zekâ ile oku (ücretli)** deyin ve sonucu çizimle karşılaştırın. İlk birkaç parçada bunu yapmadan tezgâha program göndermeyin.

## Bilmeniz gerekenler
- Çizimin görüntüsü okunmak üzere Anthropic'e gider ve orada 30 gün saklanabilir. Müşteriniz çizimin dışarı çıkmasına izin vermiyorsa bu düğmeyi kullanmayın; STEP ve DXF dosyaları bilgisayardan çıkmaz.
- Her okuma, başarısız olsa bile ücretlidir. Harcamayı platform.claude.com'da görürsünüz.
- Okuma en çok 140 saniye sürer. Çok yoğun çizimde ilgili görünüşü kırpıp yükleyin.

## Hata iletileri
| İleti | Yapılacak |
|---|---|
| Okuma servisine ulaşılamadı | 2. adım: işlev adı `cizim-oku` mu, yayınlandı mı? |
| Okuma servisinin anahtarı girilmemiş | 3. adım |
| Anahtarı geçersiz ya da yetkisiz | Anahtarı yeniden oluşturup 3. adımı tekrarlayın |
| Bakiyesi ya da harcama sınırı dolmuş | platform.claude.com › Billing / Limits |
| Oturum bulunamadı | Programdan çıkıp yeniden girin |
| Okuma servisi hata verdi (401) | 2. adımın 5. maddesi: Verify JWT açık kalmış olabilir |

Servis kodunda model ve dikkat düzeyi (`EFOR`) en üstteki iki satırdadır. Program başka bir adrese taşınırsa o adresi `IZINLI` satırına ekleyin.
