"""Live text of each story (what a developer fills in from the API). Lines are as laid out in the mockup.
Headlines are traced from the mockup (brand display font); subtitles are set live in Inter."""
SUB = dict(size=15, spacing=-.08, family="Inter, 'SF Pro Text', system-ui, sans-serif", weight=400)

COPY = {
    'yaraslav': dict(
        title=['YARASLAV.M', 'ИНВЕСТОР В ВАШЕ', 'НАСТРОЕНИЕ'],
        sub=[(295.3, '98 раз закинул(а) кэш! Перешлите человеку без'),
             (315.3, 'которого ваш баланс давно бы ушел в минус')],
        fields=dict(name='YARASLAV.M', count=98),
    ),
}
