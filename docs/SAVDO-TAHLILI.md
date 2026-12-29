# SavdoIQ’da savdoni tahlil qilish

## Foyda va reklama

**Moliya** va **Boshqaruv paneli** tanlangan davrdagi do‘kon foydasini ko‘rsatadi. Uzum to‘lovidan oldin ayrilgan summalar qayta hisoblanmaydi.

**Mahsulot foydasi** bo‘limida mahsulotni oching. Uzum xarajatida tovar ID’si bo‘lsa, to‘lov shu do‘konning mos variantlariga tushum ulushi bo‘yicha bo‘linadi. Tushum bo‘lmagan davrda variantlar teng ulush oladi. Tovarga bog‘lanmagan reklama do‘konning umumiy xarajatida qoladi.

- Reklama ulushi mahsulotga yozilgan reklama summasining shu mahsulot tushumiga nisbatidir. Bu ko‘rsatkich Uzum’dagi stavkadan farq qilishi mumkin.
- Zararsizlik chegarasi reklamadan oldingi mahsulot foydasining tushumga nisbatidir. U umumiy xarajatlarni qoplash yoki qo‘shimcha savdoni kafolatlamaydi.
- **Unit-iqtisod** jadvali va Excel hisobida SKU’ga bog‘langan saqlash to‘lovi ham ayriladi. Umumiy summalar yaxlitlanmagan hisobdan olinadi.
- **Aksiyalar** taklif narxidagi foydani baholash uchun so‘nggi 30 kunlik reklama ulushini qo‘llaydi. Shu davrda tushum bo‘lmasa, ulush nol deb olinadi. Kelajakdagi saqlash kiritilmaydi.

## Menyuni sozlash

Yon menyudagi qidiruv yonidan sozlash belgisini bosing. Yulduzcha bandni sevimlilarga olib chiqadi. Ko‘z belgisi bandni yashiradi va qaytaradi. Strelkalar bir guruh ichidagi tartibni o‘zgartiradi. **Tiklash** dastlabki tartibni qaytaradi. Sozlamalar har foydalanuvchi va kompaniya uchun shu brauzerda saqlanadi.

## Savdo yordamchisi

Boshqaruv panelida **Savdo yordamchisi**ni oching. Masalan, “Bugungi hisobot”, “Nega foyda kamaydi?”, “Reklama xarajati”, mahsulotning to‘liq nomi yoki “10 mln budjet” deb yozing. Yordamchi savolni brauzerda namunalarga solishtirib, javobni mavjud hisobotlardan tuzadi. U buyurtma bermaydi va Uzum narxini o‘zgartirmaydi.

## Xarid va pul oqimi

1. **Rejalashtiruvchi** sahifasida **Budjetga mos xarid**ni ochib, summani so‘mda kiriting. Qoldig‘i kritik mahsulotlar birinchi tanlanadi. Ularning ichida sarmoyaga nisbatan taxminiy foydasi yuqori bo‘lgan mahsulotlar oldinda turadi.
2. Tavsiya joriy tannarx, so‘nggi 30 kunlik foyda va rejalashtiruvchi hisoblagan ehtiyojga asoslanadi. Bu miqdorlar barcha dona sotilishini faraz qiladi.
3. Barcha do‘konlarni tanlab, **Pul kalendari → Pul oqimi · 30 kun**ni oching. Hozir qo‘ldagi mablag‘ni kiriting. Hali Uzumdan kelmagan summani unga qo‘shmang.
4. Zarur bo‘lsa, **Rejadagi xarajat** bilan kargo yoki yangi partiya uchun sana va summani kiriting. Jadvaldan birinchi manfiy kun va eng past qoldiqni tekshiring. Hisobga faqat sizga ko‘rinadigan jadvaldagi qarzlar va rejalashtirilgan sof o‘tkazmalar kiradi. Bu sahifadagi qo‘shimcha summalar vaqtinchalik.

## Bozor ma’lumotlari

**Narxlar xaritasi → Bozor narxlari va trendlar** bo‘limida shablonni yuklab oling. Ma’lumotni UTF-8 formatidagi CSV yoki TSV faylida tayyorlang. Quyidagi ikki kuzatuv namuna sifatida berilgan.

```csv
date,id,product,category,price,sales,keyword,position
2026-01-01,123456,Mouse,PC,100000,10,mouse,4
2026-01-02,123456,Mouse,PC,90000,15,mouse,1
```

Bir sana va ID uchun bitta qator kiriting. Narx butun so‘mda beriladi. Sotuv sonini bir xil davomiylikdagi davrlar bo‘yicha kiriting. Noma’lum sotuvni bo‘sh qoldiring. Kalit so‘z bilan qidiruvdagi o‘rin birga kiritiladi. O‘rin faqat bir xil so‘z bo‘yicha solishtiriladi.

**Faylni kuzatish** tugmasi brauzer qo‘llasa ko‘rinadi. Sahifa ochiq turganda tanlangan fayl yangilanishi har 15 soniyada tekshiriladi. Narx tarixini saqlash uchun eski satrlarni qoldirib, yangi sanaga qator qo‘shing. Fayl serverga yuborilmaydi. SavdoIQ Uzum’dan raqobatchi narxlarini mustaqil yig‘maydi.

## Sotuv voronkasi

**Sotuv voronkasi → Ko‘rsatishdan buyurtmagacha** bo‘limida aynan shu do‘kon va davrga mos ko‘rsatish, kartochka ochilishi va savatga qo‘shish sonlarini Uzum kabinetidan kiriting. Buyurtmalar soni SavdoIQ’dan keladi. Har bir foiz avvalgi bosqichga nisbatan hisoblanadi. Kiritilgan qiymatlar foydalanuvchi, kompaniya, do‘kon va davr bo‘yicha shu brauzerda saqlanadi.
