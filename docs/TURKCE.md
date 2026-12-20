# Türkçe kısa rehber

Bu depo, kodla seslendirmeli 3D belgesel ve Short yapmanı sağlar. İçinde iki bitmiş filmimizin kodu var: Hz. Yusuf belgeseli ve Apple'ın elli yılı.

## Kurulum

1. [Node.js](https://nodejs.org) (20 veya üstü) ve FFmpeg kur. Mac: `brew install node ffmpeg`. Windows: `winget install OpenJS.NodeJS.LTS Gyan.FFmpeg`.
2. Bu klasörde sırayla çalıştır:

```bash
npm install
npm run doctor   # eksik varsa söyler
npm run demo     # 8 saniyelik örnek filmi yapar
```

Deneme için hesap, anahtar ya da ekran kartı gerekmez.

## Kendi filmin

1. `films/starter` klasörünü `films/filmim` adıyla kopyala.
2. Metni yaz: her satıra bir cümle.
3. Önce sesi yap, sonra her cümleye bir sahne. Görüntü cümleyi kanıtlamalı.
4. Filmi çizmeden önce tek kareye bak: `npm run render -- filmim still film 2 6.5`
5. Çiz: `npm run render -- filmim vid film main 0 8`
6. Ses, müzik ve altyazıyı `edit.json` dosyasına yaz, birleştir: `npm run assemble -- films/filmim/edit.json`
7. Kontrol et: `npm run sheet -- films/filmim/out/film.mp4 2`

## Pexels'ten görüntü

- **Anahtarla:** [pexels.com/api](https://www.pexels.com/api/) adresinden ücretsiz anahtar al, `.env` dosyasına yaz. `npm run pexels -- "camel caravan desert"` sonuçları bir sayfa olarak hazırlar. Beğendiğini numarasıyla indir: `npm run pexels -- get 1234567 filmim`
- **Elle:** [pexels.com/videos](https://www.pexels.com/videos/) sitesinde İngilizce ara, klibi sonuna kadar izle, Full HD indir, `films/filmim/media/` klasörüne koy.

Her klipte araba, turist, saat, güneş gözlüğü ve logo var mı diye bak. Aynı görüntüyü iki kez kullanma.

## Hesaplar

Seslendirme için bir ses servisi gerekir (biz vidIQ kullandık, ücretli), ya da kendi sesini kaydet. Pexels ücretsizdir. Birleştirme artık kendi bilgisayarında ücretsiz yapılır.

Ayrıntılar İngilizce: [tarif](RECIPE.md), [gereksinimler](REQUIREMENTS.md), [edit dosyası](EDIT-FILE.md).
