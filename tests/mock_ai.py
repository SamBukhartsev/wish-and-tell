# Fake Gemini answers for flow tests: the task is recognised by its system prompt.
import json

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#2b2140"/><circle cx="200" cy="170" r="70" fill="#fff"/><rect x="150" y="240" width="100" height="120" rx="40" fill="#e0708a"/><script>alert(1)</script><text x="20" y="380" fill="#fff" onclick="alert(2)">AI</text></svg>'

def answer(system, user):
    s = system  # the system prompt names the task
    if 'Health check' in s:
        return {'ok': True, 'hello': 'Привет, рад знакомству'}
    if 'подарки' in s or 'choose gifts' in s:
        return {'currency': 'ILS', 'portrait': 'Тёплый человек, который ценит уют и вкусные вечера с близкими.',
                'themes': [
                    {'title': 'Уютные вечера', 'why': 'Дом и уют на первом месте', 'ideas': [
                        {'name': 'Плед из мериноса', 'price': 320, 'type': 'thing', 'note': 'Серый или песочный'},
                        {'name': 'Мастер-класс по керамике для двоих', 'price': 450, 'type': 'experience', 'note': 'Можно вместе'},
                        {'name': 'Фотокнига ваших поездок', 'price': 0, 'type': 'diy', 'note': 'Своими руками'}]},
                    {'title': 'Вкусное', 'why': 'Любит пробовать новое', 'ideas': [
                        {'name': 'Ужин в новом ресторане', 'price': 400, 'type': 'experience', 'note': ''},
                        {'name': 'Набор специй', 'price': 120, 'type': 'thing', 'note': ''}]}],
                'sets': [{'title': 'Вечер дома', 'items': [{'name': 'Свеча', 'price': 80}, {'name': 'Чай', 'price': 60}]}],
                'together': ['Испечь пирог вместе', {'name': 'Пикник на крыше', 'note': 'На закате'}],
                'avoid': ['Сладкое', 'Ещё одну кружку'], 'tips': ['Узнать размер обуви']}
    if 'художник-иллюстратор' in s or 'illustrator and an attentive' in s:
        return {'scene': 'beach', 'item': 'camera', 'hair': 'short', 'hairColor': 'auburn', 'hat': 'none', 'glasses': 'round', 'top': 'hoodie', 'pattern': 'plain', 'expression': 'grin', 'companion': 'cat', 'color': '#7BAE8E',
                'title': 'Ловец моментов', 'about': 'Видит красоту в мелочах и умеет сохранить её надолго.'}
    if 'честный собеседник' in s or 'gentle, honest' in s:
        return {'summary': 'Ты ценишь тепло, людей рядом и моменты, которые можно сохранить.', 'fills': ['Фотографии', 'Поездки'], 'values': ['Близость', 'Свобода'], 'wants': ['Больше времени на себя'],
                'strengths': ['Внимательность'], 'reflect': ['Что для тебя значит дом?'], 'step': 'Распечатай одну любимую фотографию', 'wish': ['Плёночный фотоаппарат', 'Поездка к морю'],
                'scene': 'city', 'item': 'camera', 'hair': 'curly', 'hairColor': 'dark', 'top': 'sweater', 'expression': 'smile', 'title': 'Хранитель моментов', 'about': 'Замечает то, что другие пропускают.'}
    if 'придумываешь вопросы' in s or 'write questions for' in s:
        return {'name': 'Про дорогу', 'focus': 'Путешествия и открытия', 'questions': [
            {'q': f'Вопрос про дорогу номер {i}?', 'options': [{'t': 'Поезд', 'tags': ['tr']}, {'t': 'Самолёт', 'tags': ['tr', 'ad']}, {'t': 'Пешком', 'tags': ['na']}, {'t': 'Машина', 'tags': ['ad']}], 'talk': 'Расскажи почему'} for i in range(1, 11)]}
    if 'SVG' in system:
        return SVG
    if 'ведёшь игру' in s or 'run the conversation game' in s:
        return {'questions': [
            {'q': 'Какой звук для тебя звучит как дом?', 'options': [{'t': 'Чайник', 'tags': ['ho']}, {'t': 'Смех друзей', 'tags': ['pe']}, {'t': 'Дождь', 'tags': ['na']}, {'t': 'Музыка', 'tags': ['mu']}], 'talk': 'Когда ты слышал(а) его в последний раз?'},
            {'q': 'Что бы ты взял(а) с собой на необитаемый остров?', 'options': ['Книгу', 'Гитару', 'Фотоаппарат', 'Друга']}]}
    return {'ok': True}

def install(pg, log=None):
    def handle(route):
        req = route.request
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS'})
        if req.method == 'GET' and '/models' in req.url:
            ids = ['gemini-pro-latest', 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3-pro', 'gemini-3-flash', 'text-embedding-004']
            return route.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'},
                                 body=json.dumps({'models': [{'name': 'models/' + i, 'supportedGenerationMethods': ['generateContent']} for i in ids]}))
        if log is not None: log.append(req.url.split('/models/')[-1].split(':')[0] + ' | ')
        try:
            body = json.loads(req.post_data or '{}')
            system = body.get('systemInstruction', {}).get('parts', [{}])[0].get('text', '')
            user = body.get('contents', [{}])[0].get('parts', [{}])[0].get('text', '')
        except Exception:
            system = user = ''
        a = answer(system, user)
        text = a if isinstance(a, str) else json.dumps(a, ensure_ascii=False)
        if log is not None: log.append(system[:40])
        route.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'},
                      body=json.dumps({'candidates': [{'content': {'parts': [{'text': text}]}, 'finishReason': 'STOP'}]}))
    pg.route('https://generativelanguage.googleapis.com/**', handle)

STORAGE = {'wt:ai': json.dumps({'provider': 'gemini', 'keys': {'gemini': 'AIzaTEST'}, 'models': {'gemini': 'gemini-pro-latest'}, 'fast': {'gemini': 'gemini-flash-latest'}})}
