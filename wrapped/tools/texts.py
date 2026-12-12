"""Every text of every story (Russian; the teaser also in English and Uzbek: TEASERS). The app sets them over video.<lang>.mp4; tools/textspec.py turns this into
stories/<id>/text.json (layout + animation). Other languages: same keys, other strings.

  teaser   step 1: hook lines (large) and the beat line (small)
  head     step 2: headline lines as in the mockup (text, italic); {key} = personal data from the API
  sub      step 3: punchline lines as in the mockup; {key} = personal data
  data     example values from the mockups for every {key}
  count    keys whose number counts up (from 0) when the line appears
  pre      a small line above the headline (streak)
Stories with a mockup on disk (source/) take positions, sizes and colours from it; the others
(purchase, taxi, sheikh) use the layout of `like` and the colours given here."""
SUB = dict(size=15, spacing=-.08, family="Inter, 'SF Pro Text', system-ui, sans-serif", weight=400)
TEASER = dict(size=27, beat=15, family="'Inter Display', Inter, system-ui, sans-serif", weight=700, lh=33)

ORDER = ['itogi', 'dinara', 'pays', 'friday', 'purchase', 'taxi', 'top', 'streak', 'prime', 'sheikh', 'valeriya', 'yaraslav', 'gold', 'award']

COPY = {
    'itogi': dict(
        teaser=(['Год пролетел.', 'Давайте вспомним?'], 'Мы всё записали.'),
        head=[('ИТОГИ', 1), ('ГОДА', 0)],
        sub=['Столько оплат, переводов и покупок выдержит', 'не каждая карта']),
    'dinara': dict(
        teaser=(['Кого банк выбрал', 'человеком года?'], 'Угадаете с первой попытки.'),
        head=[('{client_name} —', 1), ('ВЫ ЧЕЛОВЕК ГОДА', 0), ('ПО ВЕРСИИ БАНКА', 0)],
        sub=['Столько оплат, переводов и покупок выдержит', 'не каждая карта'],
        data=dict(client_name='DINARA')),
    'pays': dict(
        teaser=(['Сколько раз за год', 'вы платили картой?'], 'Мы вели счёт.'),
        head=[('{payments_count}', 1), ('ОПЛАТЫ', 1)],
        sub=['От утреннего кофе до крупных переводов', 'и покупок — из этих маленьких шагов и', 'сложился ваш большой 2026-й'],
        data=dict(payments_count=1904),
        count=['payments_count']),
    'friday': dict(
        teaser=(['Какой день недели', 'вы любите больше всех?'], 'Календарь всё помнит.'),
        head=[('{top_weekday}', 1), ('ВАШ ГЛАВНЫЙ ДЕНЬ', 0), ('В КАЛЕНДАРЕ', 0)],
        sub=['Совпадение? Не думаем. Похоже, в этот день у', 'вас всегда было больше планов'],
        data=dict(top_weekday='ПЯТНИЦА')),
    'purchase': dict(
        like='yaraslav', colors=['#dd34d8'],
        teaser=(['А помните самую', 'дорогую покупку?'], 'Мы — да.'),
        head=[('{max_purchase} СУМ', 1), ('КРАСИВО ЖИТЬ НЕ', 0), ('ЗАПРЕТИШЬ!', 0)],
        sub=['Столько стоила ваша самая дорогая покупка', 'в {max_purchase_month}. Идеальный повод для гордости!'],
        data=dict(max_purchase='12 000 982', max_purchase_month='марте'),
        count=['max_purchase']),
    'taxi': dict(
        like='yaraslav', colors=['#f2ad00'],
        teaser=(['Сколько раз вы', 'вызывали такси?'], 'Пристегнитесь.'),
        head=[('{taxi_rides} ПОЕЗДКИ', 1), ('ПЕШКОМ? НЕ, НЕ', 0), ('СЛЫШАЛИ', 0)],
        sub=['Кажется, в этом году вы прошли 0 шагов', 'пешком, зато объехали весь город с ветерком!'],
        data=dict(taxi_rides=194),
        count=['taxi_rides']),
    'gold': dict(
        teaser=(['Где вы бывали', 'чаще всего?'], 'Чек уже печатается…'),
        head=[('ЗОЛОТОЙ СОСТАВ', 1), ('ВАШЕГО ГОДА', 0)],
        sub=[]),
    'award': dict(                                       # the last story: the trophy (3D, in the video); all lines white, upright
        colors=['#ffffff'],
        teaser=(['А теперь — главная', 'награда года'], 'И победитель…'),
        head=[('МЫ И ВЫ — ЛУЧШАЯ', 0), ('КОМАНДА ЭТОГО', 0), ('ГОДА', 0)],
        sub=['Спасибо, что весь год доверяли нам ваши', 'покупки, переводы и спонтанные хотелки.', 'В 2027-м не сбавляем темп!']),
    'top': dict(
        teaser=(['Насколько вы', 'активный клиент?'], 'Сейчас сравним.'),
        head=[('ТОП-{top_percent}%', 1), ('САМЫХ АКТИВНЫХ', 1), ('КЛИЕНТОВ', 1)],
        sub=['Каждая оплата — шаг вверх в рейтинге.', 'В 2027 году поднимемся ещё выше!'],
        data=dict(top_percent=10)),
    'streak': dict(
        teaser=(['Сколько дней подряд', 'карта не отдыхала?'], 'Ей бы в отпуск.'),
        pre='Ваша карта работала',
        head=[('{streak_days} ДНЕЙ', 1), ('БЕЗ ВЫХОДНЫХ', 1)],
        sub=['С {streak_start} по {streak_end} вы решали все дела прямо', 'в приложении Anorbank. Вот он — идеальный', 'пример стабильных отношений'],
        data=dict(streak_days=18, streak_start='1', streak_end='18 ноября'),
        count=['streak_days']),
    'prime': dict(
        teaser=(['Когда ваша карта', 'работает активнее всего?'], 'Включаем эфир…'),
        head=[('{prime_from}–{prime_to}', 1), ('ПРАЙМ-ТАЙМ ВАШИХ', 0), ('ОПЛАТ', 0)],
        sub=['Если бы у вашей карты было своё шоу на ТВ,', 'оно бы выходило ровно в это время'],
        data=dict(prime_from='20:25', prime_to='21:25')),
    'sheikh': dict(
        like='yaraslav', colors=['#f2ad00'],
        teaser=(['В каком месяце вы', 'жили на широкую ногу?'], 'Мы всё видели.'),
        head=[('В {top_month}', 1), ('ВКЛЮЧИЛИ РЕЖИМ', 0), ('ШЕЙХА', 0)],
        sub=['В этом месяце деньги с карты улетали красивее', 'всего. Магазины, кафе и друзья до сих пор', 'говорят вам рахмат!'],
        data=dict(top_month='МАРТЕ')),
    'valeriya': dict(
        teaser=(['Кому вы переводили', 'чаще всего?'], 'Этот человек точно знает.'),
        head=[('{top_recipient}', 1), ('ТОП-1 В ВАШИХ', 0), ('ПЕРЕВОДАХ', 0)],
        sub=['{transfers_count} переводов! Отправьте тому самому человеку —', 'пора напомнить, кто тут главный спонсор'],
        data=dict(top_recipient='VALERIYA.M', transfers_count=185),
        count=['transfers_count']),
    'yaraslav': dict(
        teaser=(['А кто чаще всего', 'пополнял вам баланс?'], 'Барабанная дробь…'),
        head=[('{top_sender}', 1), ('ИНВЕСТОР В ВАШЕ', 0), ('НАСТРОЕНИЕ', 0)],
        sub=['{topups_count} раз закинул(а) кэш! Перешлите человеку, без', 'которого ваш баланс давно бы ушёл в минус'],
        data=dict(top_sender='YARASLAV.M', topups_count=98),
        count=['topups_count']),
}

# Золотой состав (the last story): the receipt is drawn by the app (it holds the client's top 3 merchants); see text.json "receipt"
# the teaser in the other languages (Russian: COPY[...]['teaser']). Uzbek: Latin script, oʻ gʻ with U+02BB, ʼ U+02BC
TEASERS = {
    'en': {
        'itogi': (['The year flew by.', 'Shall we look back?'], 'We kept track.'),
        'dinara': (['Who did the bank pick', 'as its person of the year?'], 'You’ll get it on your first try.'),
        'pays': (['How many times this year', 'did you pay by card?'], 'We kept count.'),
        'friday': (['Which day of the week', 'do you love most?'], 'The calendar remembers.'),
        'purchase': (['Remember your', 'most expensive purchase?'], 'We do.'),
        'taxi': (['How many times', 'did you call a taxi?'], 'Buckle up.'),
        'gold': (['Where did you go', 'most often?'], 'Printing the receipt…'),
        'award': (['And now —', 'the award of the year'], 'And the winner is…'),
        'top': (['How active are you', 'as a customer?'], 'Let’s compare.'),
        'streak': (['How many days in a row', 'did your card work nonstop?'], 'It deserves a vacation.'),
        'prime': (['When is your card', 'at its busiest?'], 'Going live…'),
        'sheikh': (['Which month did you', 'live it up the most?'], 'We saw everything.'),
        'valeriya': (['Who did you send', 'money to most often?'], 'They know who they are.'),
        'yaraslav': (['And who topped up', 'your balance most often?'], 'Drumroll…'),
    },
    'uz': {
        'itogi': (['Yil bir zumda oʻtdi.', 'Eslab koʻramizmi?'], 'Hammasini yozib oldik.'),
        'dinara': (['Bank kimni yil odami', 'deb tanladi?'], 'Birinchi urinishdayoq topasiz.'),
        'pays': (['Bu yil necha marta', 'kartangiz bilan toʻladingiz?'], 'Biz sanab bordik.'),
        'friday': (['Haftaning qaysi kunini', 'eng yaxshi koʻrasiz?'], 'Taqvim hammasini eslaydi.'),
        'purchase': (['Eng qimmat xaridingiz', 'esingizdami?'], 'Biz esa eslaymiz.'),
        'taxi': (['Necha marta', 'taksi chaqirdingiz?'], 'Kamarni taqib oling.'),
        'gold': (['Qaysi joylarga eng koʻp', 'bordingiz?'], 'Chek chop etilmoqda…'),
        'award': (['Endi esa —', 'yilning bosh mukofoti'], 'Va gʻolib…'),
        'top': (['Siz qanchalik', 'faol mijozsiz?'], 'Hozir solishtiramiz.'),
        'streak': (['Kartangiz ketma-ket', 'necha kun dam olmadi?'], 'Unga taʼtil kerak.'),
        'prime': (['Kartangiz qachon', 'eng faol ishlaydi?'], 'Efirga chiqamiz…'),
        'sheikh': (['Qaysi oyda eng koʻp', 'pul sarfladingiz?'], 'Biz hammasini koʻrdik.'),
        'valeriya': (['Kimga eng koʻp marta', 'pul oʻtkazdingiz?'], 'Oʻsha inson buni aniq biladi.'),
        'yaraslav': (['Balansingizni kim', 'eng koʻp marta toʻldirdi?'], 'Baraban sadolari…'),
    },
}
TEASERS['ru'] = {sid: c['teaser'] for sid, c in COPY.items()}
LANGS = ['ru', 'en', 'uz']

RECEIPT = dict(
    # the labels on the receipt (the app puts the row number in {n}); the names come from the API
    label=dict(ru='ТОП {n} -', en='TOP {n} -', uz='TOP {n} -'),
    merchants=['KORZINKA', 'UZUM MARKET', 'MAHALLA BY GOSHT RESTAURANT'],      # example, as in the mockup
)

# where the brand-font digits can be cut from (legacy SVG pipeline: tools/scene.py)
DIGIT_SOURCES = [('pays', 0, '1904'), ('coffee', 0, '194'), ('streak', 1, '18'), ('days', 0, '212')]

# headline / punchline in the other languages: the same lines as COPY (same count, a counted {key} on the same line;
# a punchline may run one line longer: it goes below),
# so layout and timing come from the Russian mockup. Uzbek headlines (Oqim Sans has no U+02BB) write oʻ gʻ with ‘ U+2018;
# punchlines (Inter) keep ʻ U+02BB. `data`: examples in that language (the rest as in COPY).
I18N = {
    'en': {
        'itogi': dict(head=[('YEAR', 1), ('IN REVIEW', 0)],
                 sub=['Not every card could handle this many', 'payments, transfers and purchases']),
        'dinara': dict(head=[('{client_name} —', 1), ('OUR PERSON', 0), ('OF THE YEAR', 0)],
                 sub=['Not every card could handle this many', 'payments, transfers and purchases']),
        'pays': dict(head=[('{payments_count}', 1), ('PAYMENTS', 1)],
                 sub=['From your morning coffee to big transfers', 'and purchases — all those small steps', 'made 2026 a big year for you']),
        'friday': dict(head=[('{top_weekday}', 1), ('YOUR TOP DAY', 0), ('OF THE WEEK', 0)],
                 sub=['Coincidence? We think not. Looks like you always', 'had the most plans on this day'],
                 data=dict(top_weekday='FRIDAY')),
        'purchase': dict(head=[('{max_purchase} UZS', 1), ('LIVING WELL', 0), ('IS NO CRIME!', 0)],
                 sub=['That’s what your most expensive purchase cost', 'in {max_purchase_month}. A perfect reason to be proud!'],
                 data=dict(max_purchase='12,000,982', max_purchase_month='March')),
        'taxi': dict(head=[('{taxi_rides} RIDES', 1), ('WALKING? NEVER', 0), ('HEARD OF IT', 0)],
                 sub=['Looks like you walked 0 steps this year,', 'but rode around the whole city in style!']),
        'gold': dict(head=[('GOLDEN LINEUP', 1), ('OF YOUR YEAR', 0)], sub=[]),
        'award': dict(head=[('YOU AND US —', 0), ('THE BEST TEAM', 0), ('OF THE YEAR', 0)],
                 sub=['Thank you for trusting us all year with your', 'purchases, transfers and spontaneous wishes.', 'In 2027, we’re keeping up the pace!']),
        'top': dict(head=[('TOP {top_percent}%', 1), ('MOST ACTIVE', 1), ('CUSTOMERS', 1)],
                 sub=['Every payment moves you up the rankings.', 'In 2027 we’ll climb even higher!']),
        'streak': dict(pre='Your card worked',
                 head=[('{streak_days} DAYS', 1), ('WITHOUT A BREAK', 1)],
                 sub=['From {streak_start} to {streak_end}, you handled', 'everything right in the Anorbank app.', 'Now that’s a stable relationship!'],
                 data=dict(streak_start='November 1', streak_end='November 18')),
        'prime': dict(head=[('{prime_from}–{prime_to}', 1), ('YOUR PAYMENTS’', 0), ('PRIME TIME', 0)],
                 sub=['If your card had its own TV show,', 'it would air exactly at this time']),
        'sheikh': dict(head=[('IN {top_month}', 1), ('YOU WENT FULL', 0), ('SHEIKH MODE', 0)],
                 sub=['That month your money flew off the card', 'in style. Shops, cafés and friends still', 'thank you!'],
                 data=dict(top_month='MARCH')),
        'valeriya': dict(head=[('{top_recipient}', 1), ('NO. 1 IN YOUR', 0), ('TRANSFERS', 0)],
                 sub=['{transfers_count} transfers! Send this to them —', 'time to remind them who the real sponsor is']),
        'yaraslav': dict(head=[('{top_sender}', 1), ('INVESTOR IN', 0), ('YOUR MOOD', 0)],
                 sub=['{topups_count} top-ups! Send this to the person', 'without whom your balance would be in the red']),
    },
    'uz': {
        'itogi': dict(head=[('YIL', 1), ('YAKUNLARI', 0)],
                 sub=['Buncha toʻlov, oʻtkazma va xaridga', 'har qanday karta ham dosh bera olmaydi']),
        'dinara': dict(head=[('{client_name} —', 1), ('BANKIMIZNING', 0), ('YIL ODAMI', 0)],
                 sub=['Buncha toʻlov, oʻtkazma va xaridga', 'har qanday karta ham dosh bera olmaydi']),
        'pays': dict(head=[('{payments_count}', 1), ('TA TO‘LOV', 1)],
                 sub=['Ertalabki qahvadan tortib yirik oʻtkazmalar', 'va xaridlargacha — shu kichik qadamlar', '2026-yilingizni oʻzgacha qildi']),
        'friday': dict(head=[('{top_weekday}', 1), ('TAQVIMINGIZDAGI', 0), ('ASOSIY KUN', 0)],
                 sub=['Tasodifmi? Bizningcha, yoʻq. Aftidan, shu kuni', 'rejalaringiz doim koʻproq boʻlgan'],
                 data=dict(top_weekday='JUMA')),
        'purchase': dict(head=[('{max_purchase} SO‘M', 1), ('YASHASHNI', 0), ('BILASIZ!', 0)],
                 sub=['Eng qimmat xaridingiz uchun {max_purchase_month} oyida', 'shuncha pul sarflagansiz. Faxrlanishga arziydi!'],
                 data=dict(max_purchase_month='mart')),
        'taxi': dict(head=[('{taxi_rides} TA SAFAR', 1), ('PIYODA YURISH?', 0), ('YO‘Q, ESHITMAGANMIZ', 0)],
                 sub=['Bu yil piyoda 0 qadam yurganga oʻxshaysiz,', 'lekin butun shaharni taksida aylanibsiz!']),
        'gold': dict(head=[('YILINGIZNING', 1), ('OLTIN TARKIBI', 0)], sub=[]),
        'award': dict(head=[('SIZ VA BIZ —', 0), ('YILNING ENG', 0), ('ZO‘R JAMOASI', 0)],
                 sub=['Yil davomida xaridlar, oʻtkazmalar va kutilmagan', 'istaklaringizni bizga ishonib topshirganingiz', 'uchun rahmat! 2027-yilda ham surʼatni', 'pasaytirmaymiz!']),
        'top': dict(head=[('TOP {top_percent}%', 1), ('ENG FAOL', 1), ('MIJOZLAR', 1)],
                 sub=['Har bir toʻlov — reytingda yuqoriga bir qadam.', '2027-yilda yanada yuqoriga chiqamiz!']),
        'streak': dict(pre='Kartangiz ketma-ket',
                 head=[('{streak_days} KUN', 1), ('DAM OLMADI', 1)],
                 sub=['{streak_start}dan {streak_end}gacha barcha ishlaringizni', 'Anorbank ilovasida hal qildingiz. Mana,', 'barqaror munosabatlarning ideal namunasi!'],
                 data=dict(streak_start='1-noyabr', streak_end='18-noyabr')),
        'prime': dict(head=[('{prime_from}–{prime_to}', 1), ('TO‘LOVLARINGIZ', 0), ('PRAYM-TAYMI', 0)],
                 sub=['Agar kartangizning oʻz telekoʻrsatuvi boʻlganida,', 'u aynan shu vaqtda efirga uzatilardi']),
        'sheikh': dict(head=[('{top_month} OYIDA', 1), ('SHEYX REJIMIGA', 0), ('O‘TDINGIZ', 0)],
                 sub=['Bu oy kartangizdagi pulni ayamay sarfladingiz.', 'Doʻkonlar, kafelar va doʻstlar hali ham', 'sizga rahmat aytishmoqda!'],
                 data=dict(top_month='MART')),
        'valeriya': dict(head=[('{top_recipient}', 1), ('O‘TKAZMALARINGIZDA', 0), ('TOP-1', 0)],
                 sub=['{transfers_count} ta oʻtkazma! Oʻsha insonga yuboring —', 'bu yerda kim bosh homiy ekanini eslatib qoʻying']),
        'yaraslav': dict(head=[('{top_sender}', 1), ('KAYFIYATINGIZNING', 0), ('INVESTORI', 0)],
                 sub=['{topups_count} marta pul tashladi! Buni oʻsha', 'insonga yuboring — usiz balansingiz',
                     'allaqachon minusga tushardi']),
    },
}
