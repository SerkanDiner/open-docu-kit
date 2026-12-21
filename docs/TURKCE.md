# Türkçe kısa rehber

Bu depo, kodla seslendirmeli 3D belgesel ve Short yapmanı sağlar. İçinde üç bitmiş filmimizin kodu var: Hz. Yusuf belgeseli, Apple'ın elli yılı ve Apollo 8 (Noel 1968).

## Kurulum

1. [Node.js](https://nodejs.org) (24 veya 26), [pnpm](https://pnpm.io/installation) (`npm install -g pnpm@12`) ve FFmpeg kur. Mac: `brew install node ffmpeg`. Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg`.
2. Bu klasörde sırayla çalıştır:

```bash
pnpm install
pnpm run doctor   # eksik varsa söyler
pnpm demo     # 8 saniyelik örnek filmi yapar
```

Deneme için hesap, anahtar ya da ekran kartı gerekmez. Ekran kartın varsa `pnpm project render` onu kullanır, gerçekten çalışmıyorsa işlemciyle devam eder; `pnpm run doctor --probe` bilgisayarında neyin çalıştığını gösterir.

## Kendi filmin

1. `films/starter` klasörünü `films/filmim` adıyla kopyala.
2. Metni yaz: her satıra bir cümle.
3. Önce sesi yap, sonra her cümleye bir sahne. Görüntü cümleyi kanıtlamalı.
4. Filmi çizmeden önce tek kareye bak: `pnpm render filmim still film 2 6.5`
5. Çiz: `pnpm render filmim vid film main 0 8`
6. Ses, müzik ve altyazıyı `edit.json` dosyasına yaz, birleştir: `pnpm assemble films/filmim/edit.json`
7. Kontrol et: `pnpm sheet films/filmim/out/film.mp4 2`

## Yedi aşama: önce görsel referans, ses en son

Apollo 8 filmi (`films/apollo8`) böyle yapıldı. Her aşamanın sonunda yapımcı bakar, onaylar, sonra bir sonrakine geçilir:

1. **Konu:** gerçek bir hikâye, her bilginin açılıp okunmuş bir kaynağı.
2. **Senaryo ve storyboard:** anlatıcının gerçek hızıyla senaryo, her cümleye saniyesiyle bir sahne. Bir görsel model (biz ChatGPT kullandık) önce bir stil bloğu, sonra her sahne için bir kare çizer. Bu kareler sadece kompozisyon, ışık ve renk için referanstır; filme ve depoya girmez. Her kareyi gerçeklere göre kontrol et: neyi tutuyoruz, 3D'de neyi düzeltiyoruz (Apollo 8'de: üç değil beş motor, gece değil sabah kalkışı).
3. **Dünya:** her parça kendi kompozisyonunda (`a-…`) kurulur, referansla yan yana karşılaştırılır.
4. **Sahneler:** her sahne ayrı dosya. Bir not gelirse sadece o sahne yeniden çizilir.
5. **Müzik ve ses:** kodla (NumPy) ya da açık kaynak programlarla; hazır müzik yok.
6. **Birleştirme:** film, anlatım olmadan müzik ve seslerle birleştirilir (`edit.json`).
7. **Ses en son:** ücretli seslendirme tek seferde, her satır kendi sahnesine yerleştirilir; altyazı ayrı çizilip filmin üstüne konur.

Ayrıntılar İngilizce: [STAGES.md](STAGES.md), filmin planı: [films/apollo8/STORYBOARD.md](../films/apollo8/STORYBOARD.md).

## Pexels'ten görüntü

- **Anahtarla:** [pexels.com/api](https://www.pexels.com/api/) adresinden ücretsiz anahtar al, `.env` dosyasına yaz. `pnpm pexels "camel caravan desert"` sonuçları bir sayfa olarak hazırlar. Beğendiğini numarasıyla indir: `pnpm pexels get 1234567 filmim`
- **Elle:** [pexels.com/videos](https://www.pexels.com/videos/) sitesinde İngilizce ara, klibi sonuna kadar izle, Full HD indir, `films/filmim/media/` klasörüne koy.

Her klipte araba, turist, saat, güneş gözlüğü ve logo var mı diye bak. Aynı görüntüyü iki kez kullanma.

## Hesaplar

Seslendirme için bir ses servisi gerekir (biz vidIQ kullandık, ücretli), ya da kendi sesini kaydet. Pexels ücretsizdir. Birleştirme artık kendi bilgisayarında ücretsiz yapılır.

Ayrıntılar İngilizce: [tarif](RECIPE.md), [gereksinimler](REQUIREMENTS.md), [edit dosyası](EDIT-FILE.md), [platformlar, GPU ve CPU](platform-support.md).
