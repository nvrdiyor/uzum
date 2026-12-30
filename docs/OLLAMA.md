# SavdoIQ mahalliy yordamchisi

## Xizmat

Ollama Linux amd64 serverda alohida `ollama` tizim foydalanuvchisi ostida ishlaydi. Rasmiy relizning SHA256 qiymatini tekshirib, `bin` va `lib` kataloglarini `/opt/savdoiq-ollama/current` ostiga joylashtiring. Ushbu katalogga faqat administrator yozadi. `deploy/ollama.service` fayli systemd uchun namuna. Model va xizmatning shaxsiy fayllari `/var/lib/ollama` da saqlanadi. Modelni mahalliy `/api/pull` orqali yuklang.

Avvalgi sinovda Ollama 0.40.26 va `qwen3:1.7b` (Q4_K_M) tekshirildi. Xizmat faqat `127.0.0.1:11434` da ishlaydi. Tashqi proksi va brauzerdan to‘g‘ridan-to‘g‘ri ulanish kerak emas. Bulut funksiyalari o‘chiq. Xotira chegarasi 3 GiB, CPU chegarasi ikki yadro, bir paytda bitta so‘rov. Dastlabki 30 savolda modelning o‘zi 21 mavzuni to‘g‘ri tanladi. Birinchi so‘rov 32,5 soniya, keyingi 29 ta so‘rovning medianasi 4,17 soniya bo‘ldi. Bu faqat sinovdagi savollar natijasi.

## 30-dekabr sinovi

Bir xil 12 savol, bir xil qisqa yo‘riqnoma, 1 024 token kontekst va ikkita CPU yadrosi bilan mahalliy tasniflash tekshirildi. 4B uchun yuklangan Ollama modeli `qwen3:4b-instruct` (Q4_K_M, 2,5 GB). Modellarga savollar berildi, do‘kon ma’lumotlari yuborilmadi.

| Model | To‘g‘ri yo‘naltirish | Birinchi so‘rov | Keyingi so‘rovlar medianasi |
|---|---:|---:|---:|
| 1.7B | 5/12 | 23,04 s | 3,21 s |
| 4B Instruct | 8/12 | 44,69 s | 8,15 s |

Bu kichik to‘plamda tayyor qoidalar qatnashmagan. Ko‘p sotiladigan tovar va qayta xaridni birga so‘rashda ikkala model ham faqat sotuv mavzusini tanladi. SavdoIQ bu savolni ikkita hisobot orqali hal qiladi. Hisob-kitobni model bajarmaydi.

Joriy sinov uchun serverda 4B Instruct yuklangan bo‘lishi kerak. Eski modelga qaytish uchun API muhitida `SAVDOIQ_LOCAL_MODEL=qwen3:1.7b` qo‘yib, API xizmatini qayta ishga tushiring. Model tayyor bo‘lmasa, hisobot qoidalari ishlashda davom etadi.

## SavdoIQ bilan ishlatish

Sinov rejimi uchun API muhitiga `SAVDOIQ_LOCAL_AI=pilot` qo‘yiladi. Faqat faol kompaniya egasi bo‘lgan platforma administratori va to‘liq boshqaruv paneli tarifi uchun ochiladi. Kalit olib tashlanib API qayta ishga tushirilsa, yordamchi faqat brauzerdagi qoidalardan foydalanadi. Favqulodda vaziyatda `systemctl stop ollama` bilan modelni to‘xtatish mumkin.

Chat uchun `POST /analytics/assistant/chat` ishlatiladi. Brauzer faol hisobning ruxsatli hisobotidan hisoblaydi va natijani darhol ko‘rsatadi. Serverdagi modelga savol, interfeys tili, hisobotdan qisqa ma’lumot va oxirgi ikki savol-javobgacha yuboriladi. Suhbatning doimiy nusxasi saqlanmaydi. Savollarga tokenlar yoki shaxsiy ma’lumot kiritmang.

Model SavdoIQ bazasini o‘qimaydi, buyurtma yaratmaydi va narxlarni o‘zgartirmaydi. U erkin matnda izoh yozadi. API tugallangan gaplarni NDJSON orqali uzatadi va raqam qatnashgan gaplarni olib tashlaydi. Bu filtr maslahatning to‘g‘riligini kafolatlamaydi. Hisobni hisobot bilan tekshiring.

Bir vaqtda bitta mahalliy so‘rov ishlaydi. Mijoz so‘rovni bekor qilganda, serverda yangi versiya yig‘ilganda yoki vaqt tugaganda hisoblangan natijalar ekranda qoladi. Izoh olinmasa, chat bu haqda xabar beradi. Eski mijozlar uchun `POST /analytics/assistant` hisobot turini tanlashni davom ettiradi.

`systemctl status ollama`, `systemctl show ollama -p MemoryPeak` va `curl -fsS http://127.0.0.1:11434/api/ps` bilan ishlash holatini tekshirish mumkin.

## Mahalliy o‘zbekcha tarjima

Serverda [HPLT English–Uzbek v2.0 HPLT+OPUS](https://huggingface.co/HPLT/translate-en-uz-v2.0-hplt_opus) modeli ishlatiladi. Mualliflar HPLT jamoasi, Burchell va boshqalar. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) asosida Marian vaznlari CTranslate2 int8 formatiga o‘tkazilgan. Asl model kartasi va mualliflar ro‘yxati serverdagi `/opt/savdoiq-translate/README.md` faylida. Tarjima tanlanganida SavdoIQ mahalliy modeldan qisqa inglizcha tahlil oladi. Tarjimon faqat izoh matnini oladi. Suhbat va hisobotlar tashqi tarjima xizmatiga yuborilmaydi.

Qayta o‘rnatishda alohida huquqsiz foydalanuvchi bilan `/opt/savdoiq-translate` katalogida quyidagilarni bajaring. Sinov muhiti Python 3.12 va Linux x86-64. Serverda loyiha ildizidan ishga tushirilgan API ushbu katalogdagi tayyor modelni avtomatik topadi. Katalog bo‘lmasa, yordamchi to‘g‘ridan to‘g‘ri savol tilida javob berishga urinadi.

```bash
set -eu
python3 -m venv venv
venv/bin/python -m pip install --only-binary=:all: ctranslate2==4.8.2 sentencepiece==0.2.3 numpy==2.6.0
u=https://huggingface.co/HPLT/translate-en-uz-v2.0-hplt_opus/resolve/b560064baa2186a8a9d4015c2b525832afbd2d30
for f in README.md model.en-uz.spm model.npz.best-chrf.npz; do curl -fsSL -O "$u/$f"; done
echo '3a18dffa4f447fd7560640a5eb15e0f81bb7beea11974770c85674b21df2a681  model.en-uz.spm
6779bdbd6773c8e0fc8261720707f48b7f221c9ab054e52f78430e1b3590e212  model.npz.best-chrf.npz' | sha256sum -c -
venv/bin/python - <<'PY'
import json, sentencepiece, ctranslate2
tok = sentencepiece.SentencePieceProcessor(model_file="model.en-uz.spm")
assert tok.eos_id() == 0 and tok.unk_id() == 1 and len(tok) == 64000
with open('vocabulary.yml','w',encoding='utf-8') as out:
    for i in range(len(tok)):
        out.write(json.dumps(tok.id_to_piece(i),ensure_ascii=False)+': '+str(i)+'\n')
ct2 = ctranslate2.converters.MarianConverter('model.npz.best-chrf.npz', ['vocabulary.yml'])
ct2.convert('model', quantization='int8')
PY
```

Tayyor katalogni administrator egaligiga o‘tkazing. Ilova faqat o‘qiy olishi kerak. API root hisobidan ishlasa, tarjima jarayoni 65534 foydalanuvchisi va guruhi ostida, ilovaning maxfiy muhit o‘zgaruvchilarisiz ishlaydi.
