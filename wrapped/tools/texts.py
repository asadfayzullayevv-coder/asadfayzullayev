"""Live text of each story — what a developer fills in from the API.
  teaser  step 1: hook lines (large) and the beat line (small), set live in Inter Display
  sub     step 3: the punchline as laid out in the mockup (live Inter; baselines are measured
          from the mockup automatically). {n} marks a number that counts up.
  count   step 2: a number in the headline that counts up in the brand display font:
          (line index, characters of the number as drawn in the mockup, from)
Headlines are traced from the mockup (brand display font)."""
SUB = dict(size=15, spacing=-.08, family="Inter, 'SF Pro Text', system-ui, sans-serif", weight=400)
TEASER = dict(size=27, beat=15, family="'Inter Display', Inter, system-ui, sans-serif", weight=700, lh=33)

COPY = {
    'yaraslav': dict(
        teaser=(['А кто чаще всех', 'пополнял вам баланс?'], 'Барабанная дробь…'),
        sub=['{n} раз закинул(а) кэш! Перешлите человеку без', 'которого ваш баланс давно бы ушел в минус'],
        n=98,
    ),
    'kfc': dict(
        teaser=(['Есть место, где вас', 'знают в лицо…'], 'И это не офис.'),
        sub=['Кажется кассиры знают ваш заказ лучше чем', 'вы свои пароли'],
    ),
    'pays': dict(
        teaser=(['Сколько раз за год', 'вы приложили карту?'], 'Мы вели счёт.'),
        sub=['От утреннего кофе до крупных переводов', 'и покупок - из этих маленьких шагов и', 'сложился ваш большой 2026'],
        count=(0, '1904', 0),
    ),
}

# where the brand-font digits can be cut from: (story, line index, characters of its first word)
DIGIT_SOURCES = [('pays', 0, '1904'), ('coffee', 0, '194'), ('streak', 1, '18'), ('days', 0, '212')]

# Personal data: the app draws these lines over the video (they are left out of video.mp4).
#   line      index of the line in the scene
#   key       field name in the API answer;  template: what is drawn ({key} → value)
#   example   the value from the mockup
FIELDS = {
    'pays': [dict(line=0, key='payments_count', template='{payments_count}', example=1904)],
    'kfc': [dict(line=0, key='top_merchant', template='{top_merchant} —', example='KFC')],
    'yaraslav': [
        dict(line=0, key='top_sender', template='{top_sender}', example='YARASLAV.M'),
        dict(line=3, key='topups_count', template='{topups_count} раз закинул(а) кэш! Перешлите человеку без', example=98),
    ],
}
