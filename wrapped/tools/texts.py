"""Every text of every story (Russian). The app sets them over video.mp4; tools/textspec.py turns this into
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

ORDER = ['itogi', 'dinara', 'pays', 'friday', 'purchase', 'taxi', 'gold', 'top', 'streak', 'prime', 'sheikh', 'valeriya', 'yaraslav']

COPY = {
    'itogi': dict(
        teaser=(['Год пролетел.', 'Давайте вспомним?'], 'Мы всё записали.'),
        head=[('ИТОГИ', 1), ('ГОДА', 0)],
        sub=['Столько оплат переводов и покупок выдержит', 'не каждая карта']),
    'dinara': dict(
        teaser=(['Кого банк выбрал', 'человеком года?'], 'Угадаете с одного раза.'),
        head=[('{client_name} —', 1), ('ВЫ ЧЕЛОВЕК ГОДА', 0), ('ПО ВЕРСИИ БАНКА', 0)],
        sub=['Столько оплат переводов и покупок выдержит', 'не каждая карта'],
        data=dict(client_name='DINARA')),
    'pays': dict(
        teaser=(['Сколько раз за год', 'вы приложили карту?'], 'Мы вели счёт.'),
        head=[('{payments_count}', 1), ('ОПЛАТ', 1)],
        sub=['От утреннего кофе до крупных переводов', 'и покупок - из этих маленьких шагов и', 'сложился ваш большой 2026'],
        data=dict(payments_count=1904), count=['payments_count']),
    'friday': dict(
        teaser=(['Какой день недели', 'вы любите больше всех?'], 'Календарь всё помнит.'),
        head=[('{top_weekday}', 1), ('ВАШ ГЛАВНЫЙ ДЕНЬ', 0), ('В КАЛЕНДАРЕ', 0)],
        sub=['Совпадение? Не думаем. Похоже в этот день у', 'вас всегда было больше планов'],
        data=dict(top_weekday='ПЯТНИЦА')),
    'purchase': dict(
        like='yaraslav', colors=['#dd34d8'],
        teaser=(['А помните самую', 'дорогую покупку?'], 'Мы — да.'),
        head=[('{max_purchase} СУМ', 1), ('КРАСИВО ЖИТЬ НЕ', 0), ('ЗАПРЕТИШЬ!', 0)],
        sub=['Столько стоила ваша самая дорогая покупка в', '{max_purchase_month}. Идеальный повод для гордости!'],
        data=dict(max_purchase='12 000 982', max_purchase_month='марте'), count=['max_purchase']),
    'taxi': dict(
        like='yaraslav', colors=['#f2ad00'],
        teaser=(['Сколько раз вы', 'вызывали такси?'], 'Пристегнитесь.'),
        head=[('{taxi_rides} ПОЕЗДОК', 1), ('ПЕШКОМ? НЕ, НЕ', 0), ('СЛЫШАЛИ', 0)],
        sub=['Кажется, в этом году вы прошли 0 шагов', 'пешком, зато объехали весь город с ветерком!'],
        data=dict(taxi_rides=194), count=['taxi_rides']),
    'gold': dict(
        teaser=(['Где вы бывали', 'чаще всего?'], 'Чек уже печатается…'),
        head=[('ЗОЛОТОЙ СОСТАВ', 1), ('ВАШЕГО ГОДА', 0)],
        sub=['Топ 5 мерчантов с самым большим', 'количеством покупок']),
    'top': dict(
        teaser=(['Насколько вы', 'активный клиент?'], 'Сейчас сравним.'),
        head=[('ТОП {top_percent}%', 1), ('АКТИВНЫХ', 1), ('КЛИЕНТОВ', 1)],
        sub=['В кофейнях вам уже пора забирать процент от', 'их выручки'],
        data=dict(top_percent=10)),
    'streak': dict(
        teaser=(['Сколько дней подряд', 'карта не отдыхала?'], 'Ей бы в отпуск.'),
        pre='Ваша карта работала',
        head=[('{streak_days} ДНЕЙ', 1), ('БЕЗ ВЫХОДНЫХ', 1)],
        sub=['С {streak_start} по {streak_end} терминалы пикали при виде', 'вас от радости. Вот он — идеальный пример',
             'стабильных отношений'],
        data=dict(streak_days=18, streak_start='1', streak_end='18 ноября'), count=['streak_days']),
    'prime': dict(
        teaser=(['Когда ваша карта', 'работает активнее всего?'], 'Включаем эфир…'),
        head=[('{prime_from}-{prime_to}', 1), ('ПРАЙМ-ТАЙМ ВАШИХ', 0), ('ОПЛАТ', 0)],
        sub=['Если бы у вашей карты было своё шоу на ТВ оно', 'бы выходило ровно в это время'],
        data=dict(prime_from='20:25', prime_to='21:25')),
    'sheikh': dict(
        like='yaraslav', colors=['#f2ad00'],
        teaser=(['В каком месяце вы', 'гуляли на широкую?'], 'Мы всё видели.'),
        head=[('В {top_month}', 1), ('ВКЛЮЧИЛИ РЕЖИМ', 0), ('ШЕЙХА', 0)],
        sub=['В этом месяце деньги с карты улетали красивее', 'всего. Магазины, кафе и друзья до сих пор',
             'говорят вам рахмат!'],
        data=dict(top_month='МАРТЕ')),
    'valeriya': dict(
        teaser=(['Кому вы переводили', 'чаще всех?'], 'Этот человек точно знает.'),
        head=[('{top_recipient}', 1), ('ТОП-1 В ВАШИХ', 0), ('ПЕРЕВОДАХ', 0)],
        sub=['{transfers_count} переводов! Скинь тому самому человеку —', 'пора напомнить кто тут главный спонсор'],
        data=dict(top_recipient='VALERIYA.M', transfers_count=185), count=['transfers_count']),
    'yaraslav': dict(
        teaser=(['А кто чаще всех', 'пополнял вам баланс?'], 'Барабанная дробь…'),
        head=[('{top_sender}', 1), ('ИНВЕСТОР В ВАШЕ', 0), ('НАСТРОЕНИЕ', 0)],
        sub=['{topups_count} раз закинул(а) кэш! Перешлите человеку без', 'которого ваш баланс давно бы ушел в минус'],
        data=dict(top_sender='YARASLAV.M', topups_count=98), count=['topups_count']),
}

# Золотой состав: the receipt is drawn by the app (it holds the client's merchants); see text.json "receipt"
RECEIPT = dict(
    hint='Потяните влево, чтобы увидеть чек',
    labels=dict(count='Количество оплат:', amount='Общая сумма (сум)'),
    merchants=[dict(name='KORZINKA', count=642, amount='89 120 990', logo='stories/gold/logos/korzinka.png'),
               dict(name='UZUM MARKET', count=186, amount='42 456 000', logo='stories/gold/logos/uzum.png'),
               dict(name='BARAKA MARKET', count=330, amount='38 530 900', logo='stories/gold/logos/baraka.png'),
               dict(name='OLMA', count=160, amount='26 990 380', logo='stories/gold/logos/olma.png'),
               dict(name='EMBASSY BURGER RESTAURANT', count=93, amount='12 440 120', logo='stories/gold/logos/embassy.png')],
)

# where the brand-font digits can be cut from (legacy SVG pipeline: tools/scene.py)
DIGIT_SOURCES = [('pays', 0, '1904'), ('coffee', 0, '194'), ('streak', 1, '18'), ('days', 0, '212')]
