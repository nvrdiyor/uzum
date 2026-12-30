import { registerNamespace } from '@/i18n';

/*
 * "Yangiliklar" oynasining joriy va arxiv matnlari faqat oyna bilan
 * yuklanadi. Profil menyusidagi nom — umumiy lug'atda (menu.news), Ctrl+K
 * dagi amal — palette lug'atida (action.news).
 *
 * Har qator haqiqatda chiqqan narsa: bozor o'qilmaydi ("O'sish" — faqat
 * sotuvchining o'z ma'lumoti), tarix tarif chegarasigacha, ko'pi bilan 365 kun.
 * {keys} — Ctrl+K yoki ⌘K (Mac).
 */
registerNamespace('news', {
  uz: {
    title: 'Yangiliklar',
    subtitle: '{date} {year} · SavdoIQ’ga nimalar qo‘shildi',
    'prev.toggle': 'Oldingi yangilanish · {date}',

    'g.advisor': 'Savdo yordamchisi',
    'advisor.ai': 'SavdoIQ AI sinov rejimida. Erkin savolni serverdagi Qwen tahlil qiladi. Raqamlar hisobotlardan olinadi.',
    'advisor.context': 'Yon menyudagi SavdoIQ AI chatida “Bugun qancha sotdim?” deb so‘rang. Keyin “Kecha-chi?” deb yozing.',
    'advisor.batch': 'Yordamchidan qaysi partiyaga tikilgan pul hali qaytmaganini so‘rashingiz mumkin.',
    'g.accounts': 'Foyda va pul rejasi',
    'accounts.storage': 'Mahsulot foydasi, Excel va haftalik hisobotda SKU bo‘yicha saqlash haqi ham ayriladi.',
    'accounts.cash': 'Barcha do‘konlarni tanlang. Pul kalendarida keyingi 30 kun uchun qo‘shimcha xarajatlarni saqlang.',
    'g.imports': 'Narx va reklama tahlili',
    'imports.history': 'Narxlar xaritasida fayldan olingan kuzatuvlarni shaxsiy tarixga qo‘shish mumkin.',
    'imports.traffic': 'Voronka shablonini yuklab oling. Do‘kon va davrga mos ko‘rsatkichlarni CSV yoki TSV orqali kiriting.',
    'imports.ads': 'Voronkada reklama xarajati va reklamadan kelgan tushumni kiritsangiz, ROAS hisoblanadi.',
    'g.risks': 'Haftalik ogohlantirishlar',
    'risks.weekly': 'Haftalik hisobotni yoqing. Foyda yoki marja tushsa, reklama zarar keltirsa, saytda va Telegram’da xabar olasiz.',

    'g.profit': 'Foyda va reklama',
    'profit.assistant': 'Savdo yordamchisidan “Nega foyda kamaydi?” deb so‘rang. Javobni hisobotlaringizdan olasiz.',
    'profit.ads': 'Har bir mahsulotda reklama tushumning necha foizini olganini va zararsizlik chegarasini ko‘ring.',
    'profit.sku': 'SKU foydasida reklama va saqlash xarajatlari hisobga olinadi. Excel hisobida ham shu summalar bor.',
    'profit.promo': 'Aksiyadagi taxminiy foyda oxirgi 30 kunlik reklama ulushini ham hisobga oladi.',

    'g.planning': 'Xarid va pul oqimi',
    'planning.budget': 'Rejalashtiruvchiga budjetni kiriting. Qaysi tovardan qancha olish mumkinligini ko‘rasiz.',
    'planning.cash': 'Barcha do‘konlarni tanlab, pul kalendarida kelgusi 30 kunda qaysi kuni pul yetmay qolishini tekshiring.',

    'g.market': 'Narxlar va sotuv',
    'market.prices': 'CSV yoki TSV faylidan raqobatchilar narxlarini yuklang va qidiruvdagi o‘rinlarni solishtiring.',
    'market.funnel': 'Uzum’dagi ko‘rsatish, kartochka ochilishi va savatga qo‘shish sonlarini kiriting. Xaridorlarni qaysi bosqichda yo‘qotayotganingizni ko‘rasiz.',

    'g.daily': 'Kundalik ishlar',
    'daily.reminders': 'Eslatmaga vaqt belgilang. Xabar SavdoIQ’da va ulangan Telegram botida keladi.',
    'daily.menu': 'Yon menyudan bo‘lim qidiring, yulduzcha bilan sevimlilarga qo‘shing yoki keraksizlarini yashiring.',

    'g.year': 'Yil yakunlari',
    'year.review':
      'Yilingiz bitta sahifada: eng yaxshi kun va oy, yil yulduzi mahsulot, xaridorlar shaharlari va sotuv soatlari — ulashsa ham bo‘ladi',

    'g.live': 'Bugun, jonli',
    'live.today': 'Panelda “Bugun” kartasi: buyurtmalar kechaning aynan shu vaqti bilan solishtiriladi, soatlar bo‘yicha',
    'live.record': 'Rekord kuningizgacha qancha qolgani va oxirgi xaridlar tasmasi — har daqiqada yangilanadi',

    'g.mobile': 'Telefonda',
    'mobile.tabs': 'Pastki menyu: Panel, Sotuv, Mahsulot va Moliya bir bosishda; sarlavhalar ixchamroq',
    'mobile.push': 'Sotuv bo‘lsa telefonga push-xabar — Bildirishnomalar bo‘limida yoqiladi',

    'g.orders': 'Buyurtmalar hisobi',
    'orders.uzum': 'Buyurtmalar soni Uzum kabinetidagidek: bir xariddagi har mahsulot alohida buyurtma',
    'orders.self': '“O‘z xaridim” belgisi: o‘zingiz sotib olgan buyurtma sonda qoladi, foyda va marjaga qo‘shilmaydi',
    'orders.sku': 'Telegramdagi sotuv xabarida SKU ham ko‘rinadi',

    'g.finance': 'Moliya markazi',
    'finance.compare': 'Taqqoslash: oldingi davr, o‘tgan oy yoki o‘tgan yil bilan',
    'finance.waterfall': 'Foyda sharsharasi: tushum → Uzum to‘lovi → sof foyda',
    'finance.funnel': 'Buyurtma yo‘qotish voronkasi — 4 bosqich, sabablari so‘mda',
    'finance.economics': 'Mahsulot iqtisodi jadvali: variantlari ochiladi, Excel’ga yuklanadi',
    'finance.report': 'Oylik hisobot ekrandagi raqamlar bilan bir xil va Telegram’ga yuboriladi',
    'finance.basis': 'Moliya va Oylik hisobot: buyurtma sanasi yoki xaridor qabul qilgan sana bo‘yicha hisob',

    'g.products': 'Mahsulotlar va rejalashtiruvchi',
    'products.cards': 'Yangilangan mahsulot kartalari va mahsulot sahifasi',
    'products.search': 'Qidiruv: nom, SKU, shtrix-kod, Uzum ID yoki uzum.uz havolasi bo‘yicha',
    'products.reorder': 'Hamma joyda bitta “buyurtma kerak” soni — kompaniyaning yetkazish va zaxira kunlari bilan',
    'products.split':
      '“O‘z omboridan FBO ga” va “sotib olish” alohida; yetkazma qoralamasi va yetkazuvchi uchun Excel bir bosishda',

    'g.warehouse': 'Ombor va logistika',
    'g.warehouse.note': 'Uzum’ning 01.06.2026 dagi rasmiy tarifi bo‘yicha',
    'warehouse.storage':
      'Pullik saqlash aylanma bo‘yicha: 60 kungacha bepul, yangi SKU dastlabki 30/60 kun bepul, 30 kunlik prognoz Uzum olgan summa yonida',
    'warehouse.vgh': '“Hajm va VGH” hisoboti: to‘langan logistika kartochkadagi hajm bilan solishtiriladi',
    'warehouse.calc': 'Litrovka kalkulyatori va tarif manbalari ko‘rsatilgan unit kalkulyator',
    'warehouse.returns': 'Kalkulyatorda qaytgan tovar qayta sotiladi: uning tannarxi va logistikasi zarar emas',
    'warehouse.alerts': 'Saqlash bo‘yicha ogohlantirishlar Telegram’da',

    'g.growth': 'O‘sish',
    'g.growth.note': 'Faqat o‘z ma’lumotingizdan — bozor o‘qilmaydi',
    'growth.categories': 'Kategoriyalarim: foyda, marja, qaytarish va muzlagan qoldiq kategoriya bo‘yicha',
    'growth.radar':
      'Mening radarim: tezlashayotgan, sekinlashayotgan, yangi yulduzlar, tugayotgan va qaytarishi o‘sayotgan tovarlar',
    'growth.prices': 'Narxlar xaritasi: o‘zingiz kiritgan raqobatchi narxlari, sizning narxingiz va zararsizlik nuqtasi',

    'g.team': 'Jamoa',
    'team.invite': 'Jamoaga taklif havolasi',
    'team.views': 'Ko‘rinish shablonlari: Omborchi, Buxgalter, Marketolog — kerak joyda pul yashiriladi',
    'team.switcher': 'Bir nechta kompaniyada ishlasangiz — profil menyusida almashtirgich',

    'g.telegram': 'Telegram',
    'telegram.digests': 'Haftalik (dushanba 09:00) va oylik (1-sana 09:00) dayjest — do‘koni ulangan kompaniyalarga',
    'telegram.reports':
      'Botda Bugun, Kecha, Shu oy va Shu yil hisoboti — saytdagi raqamlar bilan bir xil; bot ingliz tilida ham',
    'telegram.orders': 'Sotuv xabarida buyurtma berilgan vaqt; yangi foydalanuvchiga bot Telegram tilida javob beradi',

    'g.dashboard': 'Boshqaruv paneli',
    'dashboard.abc': 'ABC mini-karta: tushum yoki foyda bo‘yicha',
    'dashboard.top': 'Top mahsulotlarda qoldiq kunlari va oylik potensial; dinamikada do‘konlar rejimi',
    'dashboard.palette': 'Sahifa qidiruvi — {keys}',

    'g.history': 'Tarix',
    'history.backfill': 'Tarif oshirilgach eski tarix o‘zi yuklanadi (tarif chegarasigacha, ko‘pi bilan 365 kun)',

    'g.accuracy': 'Aniqlik',
    'accuracy.ads': 'Reklama to‘lovi to‘g‘ri mahsulotlarga taqsimlanadi',
    'accuracy.returns': 'Qaytarish ulushi hamma joyda dona bo‘yicha',
    'accuracy.excel': 'Excel eksportlari sahifa filtrlariga mos',

    'lock.off': 'Tarifda yo‘q',
    'lock.preview': 'Namuna',
    newTab: '(yangi oynada ochiladi)',
    hidden: '“{view}” shablonida yopiq bo‘limlar ro‘yxatda ko‘rsatilmadi',
    'locked.note': 'Qulf — bo‘lim tarifingizda yo‘q.',
    'locked.cta': 'Tariflarni ko‘rish',
    reopen: 'Bu oynani keyin ham profil menyusidagi “Yangiliklar” yoki {keys} orqali ochasiz',
    'btn.ok': 'Tushunarli',
  },

  ru: {
    title: 'Что нового',
    subtitle: '{date} {year} · что появилось в SavdoIQ',
    'prev.toggle': 'Предыдущее обновление · {date}',

    'g.advisor': 'Помощник по продажам',
    'advisor.ai': 'SavdoIQ AI в тестовом режиме. Qwen на нашем сервере разбирает вопрос, цифры берутся из отчётов.',
    'advisor.context': 'В чате SavdoIQ AI в боковом меню спросите «Сколько заказов сегодня?», затем уточните «А вчера?».',
    'advisor.batch': 'Узнайте у помощника, какие партии ещё не окупились.',
    'g.accounts': 'Прибыль и план платежей',
    'accounts.storage': 'Прибыль товаров, Excel и недельный отчёт учитывают плату за хранение по SKU.',
    'accounts.cash': 'Выберите все магазины и сохраните дополнительные расходы на 30 дней в календаре выплат.',
    'g.imports': 'Цены и реклама',
    'imports.history': 'На карте цен можно добавить данные из файла в личную историю.',
    'imports.traffic': 'Скачайте шаблон воронки и импортируйте показатели магазина за выбранный период из CSV или TSV.',
    'imports.ads': 'Укажите расходы и выручку от рекламы в воронке для расчёта ROAS.',
    'g.risks': 'Еженедельные уведомления',
    'risks.weekly': 'Включите недельный отчёт для уведомлений о снижении прибыли, маржи и убытках от рекламы на сайте и в Telegram.',

    'g.profit': 'Прибыль и реклама',
    'profit.assistant': 'Спросите помощника по продажам «Почему упала прибыль?». Он ответит по вашим отчётам.',
    'profit.ads': 'Для каждого товара видны доля рекламы в выручке и порог безубыточности.',
    'profit.sku': 'Прибыль по SKU учитывает рекламу и хранение. Эти расходы есть и в Excel.',
    'profit.promo': 'Прогноз прибыли по акции учитывает долю рекламы за последние 30 дней.',

    'g.planning': 'Закупки и деньги',
    'planning.budget': 'Укажите бюджет в планировщике и узнайте, какие товары и в каком количестве можно закупить.',
    'planning.cash': 'Выберите все магазины и проверьте в календаре выплат, когда в ближайшие 30 дней может не хватить денег.',

    'g.market': 'Цены и продажи',
    'market.prices': 'Загрузите цены конкурентов из CSV или TSV и сравните позиции в поиске.',
    'market.funnel': 'Введите показы, открытия карточек и добавления в корзину из Uzum. Воронка покажет, на каком этапе уходят покупатели.',

    'g.daily': 'Ежедневные задачи',
    'daily.reminders': 'Задайте время напоминания. Уведомление придёт в SavdoIQ и в подключённый Telegram-бот.',
    'daily.menu': 'Ищите разделы в боковом меню, отмечайте избранные звёздочкой и скрывайте ненужные.',

    'g.year': 'Итоги года',
    'year.review':
      'Ваш год на одной странице: лучший день и месяц, звезда года, города покупателей и часы продаж — можно поделиться',

    'g.live': 'Сегодня, онлайн',
    'live.today': 'Карточка «Сегодня» на панели: заказы сравниваются со вчерашним днём к этому же времени, по часам',
    'live.record': 'Сколько осталось до рекордного дня и лента последних покупок — обновляется каждую минуту',

    'g.mobile': 'На телефоне',
    'mobile.tabs': 'Нижнее меню: Сводка, Продажи, Товары и Финансы в одно касание; компактные заголовки',
    'mobile.push': 'Push-уведомление о продаже на телефон — включается в разделе «Уведомления»',

    'g.orders': 'Учёт заказов',
    'orders.uzum': 'Количество заказов как в кабинете Uzum: каждый товар в покупке — отдельный заказ',
    'orders.self': 'Отметка «Моя покупка»: собственный заказ остаётся в количестве, но не влияет на прибыль и маржу',
    'orders.sku': 'В сообщении о продаже в Telegram теперь виден SKU',

    'g.finance': 'Финансовый центр',
    'finance.compare': 'Сравнение с прошлым периодом, прошлым месяцем или прошлым годом',
    'finance.waterfall': 'Водопад прибыли: выручка → выплата Uzum → чистая прибыль',
    'finance.funnel': 'Воронка потерь заказов — 4 этапа, причины в сумах',
    'finance.economics': 'Таблица экономики товаров: варианты раскрываются, выгрузка в Excel',
    'finance.report': 'Месячный отчёт совпадает с экраном и отправляется в Telegram',
    'finance.basis': 'Финансы и месячный отчёт: учёт по дате заказа или по дате получения покупателем',

    'g.products': 'Товары и планировщик',
    'products.cards': 'Новые карточки товаров и страница товара',
    'products.search': 'Поиск по названию, SKU, штрихкоду, Uzum ID или ссылке uzum.uz',
    'products.reorder': 'Одно число «нужно заказать» везде — со сроками поставки и запаса компании',
    'products.split':
      '«Отгрузить со своего склада на FBO» и «закупить» — отдельно; черновик поставки и Excel для поставщика в один клик',

    'g.warehouse': 'Склад и логистика',
    'g.warehouse.note': 'По официальному тарифу Uzum с 01.06.2026',
    'warehouse.storage':
      'Платное хранение по оборачиваемости: до 60 дней бесплатно, новые SKU бесплатны первые 30/60 дней, прогноз на 30 дней рядом с фактическим списанием Uzum',
    'warehouse.vgh': 'Отчёт «Объём и ВГХ»: оплаченная логистика против объёма из карточки',
    'warehouse.calc': 'Калькулятор литровки и юнит-калькулятор с источниками тарифов',
    'warehouse.returns': 'В калькуляторе возврат снова продаётся: его себестоимость и логистика — не убыток',
    'warehouse.alerts': 'Предупреждения о хранении в Telegram',

    'g.growth': 'Рост',
    'g.growth.note': 'Только по вашим данным — рынок не парсится',
    'growth.categories': 'Мои категории: прибыль, маржа, возвраты и замороженный остаток по категориям',
    'growth.radar': 'Мой радар: ускоряются, замедляются, новые звёзды, заканчиваются, растут возвраты',
    'growth.prices': 'Карта цен: цены конкурентов, внесённые вручную, против вашей цены и точки безубыточности',

    'g.team': 'Команда',
    'team.invite': 'Приглашение в команду по ссылке',
    'team.views': 'Шаблоны доступа: Кладовщик, Бухгалтер, Маркетолог — деньги скрыты, где нужно',
    'team.switcher': 'Работаете в нескольких компаниях — переключатель в меню профиля',

    'g.telegram': 'Telegram',
    'telegram.digests':
      'Недельный (понедельник 09:00) и месячный (1-е число 09:00) дайджест — компаниям с подключённым магазином',
    'telegram.reports':
      'Отчёты в боте за сегодня, вчера, этот месяц и этот год — с цифрами как на сайте; бот теперь и на английском',
    'telegram.orders': 'В сообщении о продаже — время заказа; новому пользователю бот отвечает на языке Telegram',

    'g.dashboard': 'Дашборд',
    'dashboard.abc': 'Мини-карточка ABC: по выручке или прибыли',
    'dashboard.top': 'В топе товаров — дни остатка и потенциал за месяц; режим магазинов в динамике',
    'dashboard.palette': 'Поиск страниц — {keys}',

    'g.history': 'История',
    'history.backfill': 'После повышения тарифа старая история догружается сама (до лимита тарифа, не более 365 дней)',

    'g.accuracy': 'Точность',
    'accuracy.ads': 'Расходы на рекламу относятся к правильным товарам',
    'accuracy.returns': 'Доля возвратов везде считается в штуках',
    'accuracy.excel': 'Выгрузки в Excel учитывают фильтры страницы',

    'lock.off': 'Нет в тарифе',
    'lock.preview': 'Демо',
    newTab: '(откроется в новой вкладке)',
    hidden: 'Разделы, закрытые в шаблоне «{view}», в списке не показаны',
    'locked.note': 'Замок — раздела нет в вашем тарифе.',
    'locked.cta': 'Посмотреть тарифы',
    reopen: 'Окно можно открыть снова: меню профиля → «Что нового» или {keys}',
    'btn.ok': 'Понятно',
  },

  en: {
    title: 'What’s new',
    subtitle: '{date}, {year} · what’s new in SavdoIQ',
    'prev.toggle': 'Previous update · {date}',

    'g.advisor': 'Sales assistant',
    'advisor.ai': 'SavdoIQ AI pilot. Qwen on our server interprets your question. Figures come from your reports.',
    'advisor.context': 'Open SavdoIQ AI in the sidebar. Ask “How many orders today?” then follow up with “And yesterday?”.',
    'advisor.batch': 'Ask which batches have yet to recover your investment.',
    'g.accounts': 'Profit and planning',
    'accounts.storage': 'Product profit, Excel exports and weekly reports now include storage fees by SKU.',
    'accounts.cash': 'Select all stores to save extra expenses in the 30-day payout calendar.',
    'g.imports': 'Prices and ads',
    'imports.history': 'Add observations from a file to your personal history on the price map.',
    'imports.traffic': 'Download the funnel template and import store and period data from CSV or TSV.',
    'imports.ads': 'Enter ad spend and attributed revenue in the funnel to calculate ROAS.',
    'g.risks': 'Weekly alerts',
    'risks.weekly': 'Enable the weekly digest to get profit, margin and ad loss alerts in SavdoIQ and Telegram.',

    'g.profit': 'Profit and advertising',
    'profit.assistant': 'Ask the sales assistant “Why did profit fall?” to get an answer based on your reports.',
    'profit.ads': 'See how much of each product’s revenue went to ads and check its break-even ad rate.',
    'profit.sku': 'Profit by SKU now includes ad and storage costs, including in Excel exports.',
    'profit.promo': 'Promotion estimates use your ad spend as a share of revenue over the last 30 days.',

    'g.planning': 'Purchases and cash flow',
    'planning.budget': 'Enter a budget in the planner to see which products to order and how many you can afford.',
    'planning.cash': 'Select all stores in the payout calendar to check for potential cash shortfalls in the next 30 days.',

    'g.market': 'Prices and sales',
    'market.prices': 'Import competitor prices from a CSV or TSV file and compare search rankings.',
    'market.funnel': 'Enter impressions, product page views and cart additions from Uzum to see where shoppers drop out.',

    'g.daily': 'Daily tasks',
    'daily.reminders': 'Schedule reminders in SavdoIQ and get alerts in the app and your connected Telegram bot.',
    'daily.menu': 'Search the sidebar, star your favorite pages and hide the ones you don’t use.',

    'g.year': 'Year in review',
    'year.review':
      'Your year on one page: best day and month, star product, buyer cities and sales hours — ready to share',

    'g.live': 'Today, live',
    'live.today': '“Today” card on the dashboard: orders compared with yesterday at the same time, by hour',
    'live.record': 'How far you are from your record day, plus a feed of the latest purchases — refreshed every minute',

    'g.mobile': 'On your phone',
    'mobile.tabs': 'Bottom menu: Home, Sales, Products and Finance in one tap; more compact page headers',
    'mobile.push': 'Push notification on your phone for each sale — turn it on in Notifications',

    'g.orders': 'Order counting',
    'orders.uzum': 'Order count matches the Uzum seller cabinet: each product in a purchase is a separate order',
    'orders.self': '“Own purchase” mark: your own orders stay in the count but don’t affect profit or margin',
    'orders.sku': 'Telegram sale messages now show the SKU',

    'g.finance': 'Finance hub',
    'finance.compare': 'Compare with the previous period, last month or last year',
    'finance.waterfall': 'Profit waterfall: revenue → Uzum payout → net profit',
    'finance.funnel': 'Order-loss funnel — 4 stages, reasons in so‘m',
    'finance.economics': 'Product economics table: expandable variants, Excel export',
    'finance.report': 'The monthly report matches the screen and can be sent to Telegram',
    'finance.basis': 'Finance and the monthly report: count by order date or by the date the buyer received it',

    'g.products': 'Products and planner',
    'products.cards': 'Redesigned product cards and product page',
    'products.search': 'Search by name, SKU, barcode, Uzum ID or uzum.uz link',
    'products.reorder': 'One “reorder” number everywhere — with your company’s lead and cover days',
    'products.split':
      '“Ship from own warehouse to FBO” and “buy” shown separately; a shipment draft and a supplier Excel in one click',

    'g.warehouse': 'Warehouse and logistics',
    'g.warehouse.note': 'By Uzum’s official tariff from 01.06.2026',
    'warehouse.storage':
      'Turnover-based paid storage: free up to 60 days, new SKUs free for their first 30/60 days, a 30-day forecast next to what Uzum charged',
    'warehouse.vgh': '“Volume and dimensions” report: logistics paid vs the card’s volume',
    'warehouse.calc': 'Litrovka calculator and a unit calculator with tariff sources',
    'warehouse.returns': 'In the calculator a returned item is resold: its cost and logistics are not a loss',
    'warehouse.alerts': 'Storage alerts in Telegram',

    'g.growth': 'Growth',
    'g.growth.note': 'Built from your own data only — no market scraping',
    'growth.categories': 'My categories: profit, margin, returns and frozen stock by category',
    'growth.radar': 'My radar: speeding up, slowing down, new stars, running out, returns rising',
    'growth.prices': 'Price map: competitor prices you enter vs your price and break-even',

    'g.team': 'Team',
    'team.invite': 'Team invite link',
    'team.views': 'View templates: Warehouse, Accountant, Marketer — money hidden where needed',
    'team.switcher': 'Work in several companies? Switch between them in the profile menu',

    'g.telegram': 'Telegram',
    'telegram.digests': 'Weekly (Monday 09:00) and monthly (1st, 09:00) digests — for companies with a connected store',
    'telegram.reports':
      'Bot reports for today, yesterday, this month and this year — the same numbers as the site; the bot now speaks English',
    'telegram.orders': 'Sale alerts show the order time; the bot answers new users in their Telegram language',

    'g.dashboard': 'Dashboard',
    'dashboard.abc': 'ABC mini-card by revenue or profit',
    'dashboard.top': 'Top products show stock days and monthly potential; per-store mode in the dynamics chart',
    'dashboard.palette': 'Page search — {keys}',

    'g.history': 'History',
    'history.backfill': 'Older history loads automatically after a plan upgrade (up to your plan’s limit, at most 365 days)',

    'g.accuracy': 'Accuracy',
    'accuracy.ads': 'Ad fees are attributed to the right products',
    'accuracy.returns': 'Return rate is unit-based everywhere',
    'accuracy.excel': 'Excel exports follow the page filters',

    'lock.off': 'Not in plan',
    'lock.preview': 'Preview',
    newTab: '(opens in a new tab)',
    hidden: 'Sections closed in the “{view}” template are not listed',
    'locked.note': 'Lock — the section is not in your plan.',
    'locked.cta': 'See plans',
    reopen: 'Reopen it any time from the profile menu → “What’s new” or {keys}',
    'btn.ok': 'Got it',
  },
});
