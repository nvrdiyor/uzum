# SavdoIQ mahalliy yordamchisi

## Xizmat

Ollama Linux amd64 serverda alohida `ollama` tizim foydalanuvchisi ostida ishlaydi. Rasmiy relizning SHA256 qiymatini tekshirib, `bin` va `lib` kataloglarini `/opt/savdoiq-ollama/current` ostiga joylashtiring. Ushbu katalogga faqat administrator yozadi. `deploy/ollama.service` fayli systemd uchun namuna. Model va xizmatning shaxsiy fayllari `/var/lib/ollama` da saqlanadi. Modelni mahalliy `/api/pull` orqali yuklang.

Sinovda Ollama 0.40.26 va `qwen3:1.7b` (Q4_K_M) tekshirildi. Xizmat faqat `127.0.0.1:11434` da ishlaydi. Tashqi proksi va brauzerdan to‘g‘ridan-to‘g‘ri ulanish kerak emas. Bulut funksiyalari o‘chiq. Xotira chegarasi 3 GiB, CPU chegarasi ikki yadro, bir paytda bitta so‘rov. Dastlabki 30 savolda modelning o‘zi 21 mavzuni to‘g‘ri tanladi. Birinchi so‘rov 32,5 soniya, keyingi 29 ta so‘rovning medianasi 4,17 soniya bo‘ldi. Bu faqat sinovdagi savollar natijasi.

## SavdoIQ bilan ishlatish

Sinov rejimi uchun API muhitiga `SAVDOIQ_LOCAL_AI=pilot` qo‘yiladi. Faqat faol kompaniya egasi bo‘lgan platforma administratori va to‘liq boshqaruv paneli tarifi uchun ochiladi. Kalit olib tashlanib API qayta ishga tushirilsa, yordamchi faqat brauzerdagi qoidalardan foydalanadi. Favqulodda vaziyatda `systemctl stop ollama` bilan modelni to‘xtatish mumkin.

Model so‘rov matni va oldingi hisobot turini oladi. Savdo ma’lumotlari mavjud avtorizatsiyalangan API orqali olinadi. Model javobi oldindan belgilangan hisobot turlaridan biri bilan cheklanadi. Yordamchi hech qanday narx yoki buyurtmani o‘zgartirmaydi. Javobda davrni va ko‘rsatilgan mahsulotni tekshiring. Savollarga tokenlar yoki shaxsiy ma’lumot kiritmang.

`systemctl status ollama`, `systemctl show ollama -p MemoryPeak` va `curl -fsS http://127.0.0.1:11434/api/ps` bilan ishlash holatini tekshirish mumkin.
