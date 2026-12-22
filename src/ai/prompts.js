// Prompts. The Russian ones follow the wording of the original «Узнай меня»; other languages use
// the English version with an instruction to write in the game language.
import { TAGS, VALUES } from '../data/bank.js';
import { langInfo, tagLabel, valueLabel } from '../i18n.js';
import { answerTexts } from '../engine.js';
import { CATALOG } from '../avatar.js';
import { BRAND } from '../brand.js';

const RU_TOPICS = 'ценности и что даёт смысл; детские воспоминания и что тогда радовало; как он отдыхает и восстанавливается; страхи и сомнения (мягко); мечты и откладываемые желания; чем гордится; каким видит себя через 5 лет; что делает его счастливым в мелочах; ощущения: запахи, вкусы, звуки, фактуры; работа и чувство успеха; дружба и как он проявляет заботу; что его вдохновляет; какие навыки хотел бы освоить; любимые места и атмосфера; что бы изменил в своём дне; хобби и как именно он им занимается; вещи, к которым он привязан; техника и игры; движение и тело; еда как удовольствие; стиль и как он хочет выглядеть; время вдвоём; гипотетические ситуации';
const EN_TOPICS = 'values and what gives meaning; childhood memories and what brought joy then; how they rest and recover; fears and doubts (gently); dreams and postponed wishes; what they are proud of; how they see themselves in 5 years; what makes them happy in small things; senses: smells, tastes, sounds, textures; work and the feeling of success; friendship and how they show care; what inspires them; skills they would like to learn; favorite places and atmosphere; what they would change in their day; hobbies and how exactly they do them; things they are attached to; tech and games; movement and body; food as pleasure; style and how they want to look; time together; hypothetical situations';

const isRu = (lang) => lang === 'ru';
const langName = (lang) => langInfo(lang).ai;
const tagList = (lang) => TAGS.map((t) => `${t}=${tagLabel(t, 'en')}`).join(', ') + '; ' + VALUES.map((v) => `!${v}=${valueLabel(v, 'en')}`).join(', ');
const REL_RU = { partner: 'партнёр', friend: 'друг или подруга', family: 'семья', colleague: 'коллега', other: 'другое' };
const REL_EN = { partner: 'partner', friend: 'friend', family: 'family', colleague: 'colleague', other: 'other' };

export function ctx(game, pid, lang) {
  const p = game.players.find((x) => x.id === pid) || game.players[0];
  const r = [];
  if (isRu(lang)) {
    if (p.name) r.push('имя: ' + p.name);
    if (p.rel) r.push('кто он(а) ведущему: ' + (REL_RU[p.rel] || p.rel));
    if (p.g) r.push('пол: ' + (p.g === 'm' ? 'мужской' : 'женский'));
    if (p.age) r.push('возраст: ' + p.age);
    if (p.city) r.push('где живёт: ' + p.city);
    return r.length ? r.join('; ') : 'о человеке ничего не известно';
  }
  if (p.name) r.push('name: ' + p.name);
  if (p.rel) r.push('relation to the host: ' + (REL_EN[p.rel] || p.rel));
  if (p.g) r.push('gender: ' + (p.g === 'm' ? 'male' : 'female'));
  if (p.age) r.push('age: ' + p.age);
  if (p.city) r.push('lives in: ' + p.city);
  return r.length ? r.join('; ') : 'nothing is known about the person';
}
export function history(game, lang, pid) {
  const lines = [];
  game.qs.forEach((q, i) => {
    const a = game.ans[i];
    if (!a || a.skip) return;
    if (game.mode === 'guess' && pid && a.subj !== pid) return;
    const t = answerTexts(game, i);
    if (!t.length) return;
    lines.push(`${lines.length + 1}. ${q.text}\n   ${isRu(lang) ? 'Ответ' : 'Answer'}: ${t.join('; ')}${a.star ? (isRu(lang) ? ' ★ важно' : ' ★ important') : ''}`);
  });
  return lines.join('\n') || '—';
}
function genderRule(game, lang) {
  const g = game.players[0]?.g;
  if (isRu(lang)) return g ? 'Согласуй слова с полом игрока.' : 'Пол неизвестен: формулируй так, чтобы подходило любому, или пиши формы вроде «рад(а)».';
  if (lang === 'he') return g ? `Address the player in ${g === 'm' ? 'masculine' : 'feminine'} forms.` : 'Gender unknown: in Hebrew prefer neutral phrasing or slash forms like את/ה, בחר/י.';
  if (lang === 'fr') return g ? `Accord grammatical: the player is ${g === 'm' ? 'male' : 'female'}.` : 'Gender unknown: prefer gender-neutral phrasing.';
  return '';
}
const JSON_ONLY = (lang) => (isRu(lang) ? 'Ответь только JSON' : 'Reply with JSON only');
const QSHAPE = '{"questions":[{"q":"…","options":[{"t":"…","tags":["tr"]},{"t":"…","tags":[]},{"t":"…","tags":[]},{"t":"…","tags":[]},{"t":"…","tags":[]}],"talk":"…"}]}';

// 1. Next questions, built on the answers so far.
export function followups(game, n, lang) {
  const total = game.qs.length;
  const focus = game.focus ? (isRu(lang) ? `- Фокус этой игры: ${game.focus}. Держись этого угла, но с разнообразием тем.\n` : `- Focus of this game: ${game.focus}. Keep this angle, with varied topics.\n`) : '';
  const self = game.mode === 'self';
  if (isRu(lang)) {
    return {
      system: `Ты ведёшь игру «${BRAND.name}». ${self ? 'Человек играет сам с собой, чтобы лучше понять себя.' : 'Ведущий читает вопросы вслух, игрок отвечает, они обсуждают.'}`,
      user: `Об игроке: ${ctx(game, game.players[0].id, lang)}. Цель — глубокие вопросы, которые раскрывают человека, в том числе для него самого: над ними хочется подумать и поговорить.${self ? '' : ' Вторая, тайная цель — по ответам потом понять, что ему подарить, поэтому часть вопросов должна выводить на конкретные интересы, вкусы и желания, но никогда не спрашивай про подарки или праздники прямо.'}

Уже заданные вопросы и ответы игрока (можно было выбрать несколько вариантов или вписать свой; ★ — отмечено как важное):
${history(game, lang)}

Придумай следующие ${n} ${n === 1 ? 'вопрос' : 'вопроса'} (номера ${total + 1}–${total + n}).
Правила:
- Глубина: про ценности, чувства, воспоминания, мечты, что приносит радость и смысл. Но тон тёплый и лёгкий, без психотерапевтической тяжести. Учитывай, кто игрок ведущему: с коллегой или малознакомым — без слишком личного; с партнёром или близким другом — можно глубже. Учитывай возраст.
- Разнообразие: каждый вопрос на новую тему. Темы на выбор: ${RU_TOPICS}. Не повторяй уже раскрытое.
- Там, где в ответах виден сильный интерес, задай уточняющий вопрос: что именно, в каком виде, как он это любит.${self ? '' : '\n- Минимум 2 вопроса из 5 — на конкретику, чтобы ответ называл вещь, место, вкус или имя: что дома просит замены, какой автор, сериал, артист или блогер сейчас нравится, что хочется попробовать, какое удовольствие себе не позволяет, куда рядом давно хочется сходить. Варианты ответа тоже конкретные (виды вещей и занятий), а не настроения.'}
- Вопрос до 18 слов, на «ты». ${genderRule(game, lang)} Ровно 5 вариантов ответа, каждый до 8 слов, разные, честные, без шуточных пустышек. Варианты должны подходить для выбора нескольких сразу.
${focus}- К каждому варианту добавь 0–2 тега интересов из списка (код=смысл): ${tagList(lang)}.
- В поле "talk" — ${self ? 'короткая подсказка для размышления наедине с собой («вспомни…», «подумай…», но не «расскажи»)' : 'короткая подсказка для обсуждения'}, до 12 слов.
- Всё на русском.
${JSON_ONLY(lang)}: ${QSHAPE}`,
    };
  }
  return {
    system: `You run the conversation game "${BRAND.name}". ${self ? 'The person plays alone to understand themselves better.' : 'The host reads questions aloud, the player answers, and they talk it over.'}`,
    user: `About the player: ${ctx(game, game.players[0].id, lang)}. Goal: deep questions that reveal the person, including to themselves — questions worth thinking about and discussing.${self ? '' : ' A second, secret goal: later, the answers should show what to give them as a gift, so some questions should lead to concrete interests, tastes and wishes — but never ask about gifts or holidays directly.'}

Questions asked so far and the player's answers (several options could be chosen or their own written; ★ = marked important):
${history(game, lang)}

Write the next ${n} question${n === 1 ? '' : 's'} (numbers ${total + 1}–${total + n}).
Rules:
- Depth: values, feelings, memories, dreams, what brings joy and meaning. Warm and light in tone, no therapy heaviness. Mind the relation: with a colleague or acquaintance nothing too personal; with a partner or close friend you can go deeper. Mind the age.
- Variety: each question on a new topic. Topics to choose from: ${EN_TOPICS}. Do not repeat what has been covered.
- Where the answers show a strong interest, ask a follow-up: what exactly, in what form, how they like it.${self ? '' : '\n- At least 2 of 5 questions dig for specifics, so the answer names a thing, place, taste or name: what at home needs replacing, which author, series, artist or creator they like right now, what they want to try, which pleasure they deny themselves, where nearby they have long wanted to go. The options are specific too (kinds of things and activities), not moods.'}
- Question up to 18 words, addressing the player as "you" (informal). ${genderRule(game, lang)} Exactly 5 answer options, each up to 8 words, distinct and honest, no joke fillers. Options must work for choosing several at once.
${focus}- Add 0–2 interest tags to each option from this list (code=meaning): ${tagList(lang)}.
- "talk": ${self ? 'a short prompt to reflect on alone (think, remember — never "tell")' : 'a short discussion prompt'}, up to 12 words.
- Write everything in ${langName(lang)}.
${JSON_ONLY(lang)}: ${QSHAPE}`,
  };
}

// 2. Gift ideas for the host (interview), the guesser (challenge) or a loved one (wish card).
export function gifts(game, lang, currency, pid) {
  const p = game.players.find((x) => x.id === pid) || game.players[0];
  const h = game.host || {};
  if (isRu(lang)) {
    return {
      system: 'Ты помогаешь бережно и точно подобрать подарки по ответам человека.',
      user: `Ведущий игры хочет подарить игроку несколько подарков-сюрпризов. Об игроке: ${ctx(game, p.id, lang)}. Повод: ${h.occasion || 'не указан'}. Бюджет на всё: ${h.budget || 'не указан, предложи варианты разного уровня'}. Что ведущий умеет сделать своими руками: ${h.skills || 'не указано'}. Если игрок мечтает о чём-то дорогом, предложи «кусочек мечты».${(game.res?.nope || []).length ? ` Ведущий уже отклонил эти идеи — не предлагай их и похожие: ${game.res.nope.slice(-20).join('; ')}.` : ''}

Ответы игрока (несколько вариантов через «;», ★ — отмечено как важное):
${history(game, lang, p.id)}

Близкий человек и так знает общий характер игрока, поэтому главное — КОНКРЕТИКА.
1. "concrete": 8–12 конкретных подарков, каждый вытекает из определённого ответа (особенно из своих слов игрока и ответов со ★). Называй предмет так, чтобы его можно было найти в магазине: вид, материал, формат, а если из ответов понятно — автор, жанр, бренд, модель, место. Плохо: «книга», «что-то для уюта», «сертификат». Хорошо: «керамическая турка ручной работы на 2 чашки», «абонемент на 4 занятия на скалодроме». В "from" — дословно ответ, на который опираешься. В "note" — что проверить или где искать. Если указан бюджет, ни одна идея не дороже его. Не предлагай то, что игрок просил не дарить, и ничего похожего.
2. "themes": 3–4 общих направления (тема, на что опирается, 3–4 идеи в каждой) — на случай, если конкретное не подойдёт.
Цены примерные, числом, в валюте ${currency} (код ISO 4217 — в поле currency), реалистичные для места, где живёт игрок. Смешивай вещи, впечатления и то, что ведущий может сделать сам. Собери 3 готовых набора по 3–4 подарка из конкретных идей, каждый в пределах бюджета. Добавь 3–4 идеи, как провести время вместе, то, чего лучше не дарить, если это видно из ответов, и в "tips" — что именно тихонько уточнить, чтобы не ошибиться (размер, модель, что уже есть).
Всё на русском. ${JSON_ONLY(lang)}:
{"currency":"${currency}","portrait":"2–3 предложения: какой он по ответам","concrete":[{"name":"конкретный подарок","price":150,"type":"thing|experience|diy","from":"ответ, на который опираешься","note":"что проверить или где искать"}],"themes":[{"title":"тема","why":"на какие ответы опирается","ideas":[{"name":"идея","price":200,"type":"thing|experience|diy","note":"почему и где искать"}]}],"sets":[{"title":"название набора","items":[{"name":"подарок","price":150}]}],"together":[{"name":"идея","note":"почему"}],"avoid":["чего лучше не дарить"],"tips":["что ещё стоит тихонько уточнить"]}`,
    };
  }
  return {
    system: 'You help choose gifts carefully and precisely from a person’s answers.',
    user: `The host of the game wants to give the player a few surprise gifts. About the player: ${ctx(game, p.id, lang)}. Occasion: ${h.occasion || 'not given'}. Total budget: ${h.budget || 'not given — suggest options at different levels'}. What the host can make by hand: ${h.skills || 'not given'}. If the player dreams of something expensive, suggest "a piece of the dream".${(game.res?.nope || []).length ? ` The host already turned these ideas down — do not suggest them or close variants: ${game.res.nope.slice(-20).join('; ')}.` : ''}

The player's answers (several options separated by ";", ★ = marked important):
${history(game, lang, p.id)}

Someone close already knows the player's general character, so what matters is SPECIFICS.
1. "concrete": 8–12 specific gifts, each following from a particular answer (especially the player's own words and ★ answers). Name the item so it can be found in a shop: kind, material, format, and when the answers allow it, the author, genre, brand, model or place. Bad: "a book", "something cosy", "a gift card". Good: "a handmade ceramic coffee pot for two cups", "a 4-session climbing gym pass". In "from" quote the exact answer it rests on. In "note" say what to check or where to look. When a budget is given, no single idea costs more than it. Do not suggest what the player asked not to get, or anything close to it.
2. "themes": 3–4 general directions (topic, what it rests on, 3–4 ideas each), in case the specific ones don't fit.
Prices approximate, as numbers, in ${currency} (ISO 4217 code in "currency"), realistic for where the player lives. Mix things, experiences and things the host can make. Build 3 ready sets of 3–4 gifts from the specific ideas, each within the budget. Add 3–4 ideas for spending time together, what to avoid giving if the answers show it, and in "tips" exactly what to quietly find out to get it right (size, model, what they already have).
Write everything in ${langName(lang)}. ${JSON_ONLY(lang)}:
{"currency":"${currency}","portrait":"2–3 sentences: what they are like from the answers","concrete":[{"name":"specific gift","price":150,"type":"thing|experience|diy","from":"the answer it rests on","note":"what to check or where to look"}],"themes":[{"title":"topic","why":"which answers it rests on","ideas":[{"name":"idea","price":200,"type":"thing|experience|diy","note":"why and where to look"}]}],"sets":[{"title":"set name","items":[{"name":"gift","price":150}]}],"together":[{"name":"idea","note":"why"}],"avoid":["what not to give"],"tips":["what else to quietly find out"]}`,
  };
}

const TRAITS = () => Object.entries(CATALOG).map(([k, v]) => `${k}: ${v.join('|')}`).join('\n') + '\ncolor: one outfit HEX color like #5FA8E8';
const TRAIT_SHAPE = '"scene":"","item":"","hair":"","hairColor":"","hat":"","glasses":"","top":"","pattern":"","color":"#","expression":"","companion":"","accents":""';

// 3. The character: traits from a fixed catalog, a title and a short warm text.
export function character(game, pid, lang) {
  const p = game.players.find((x) => x.id === pid) || game.players[0];
  if (isRu(lang)) {
    return {
      system: 'Ты художник-иллюстратор и внимательный собеседник.',
      user: `По ответам игрока в игре «${BRAND.name}» собери образ персонажа: белый гладкий человечек, которого мы оденем и поместим в сцену. Об игроке: ${ctx(game, p.id, lang)}.

Его ответы:
${history(game, lang, p.id)}

Выбери ровно по одному значению из каждого списка (только из списка):
${TRAITS()}
Каждая деталь — из конкретного ответа. TITLE — образ из 2–4 слов, не имя (например «Тихий исследователь»). ABOUT — 2–3 тёплых предложения на «ты», почему он такой, со ссылкой на ответы; по имени не называй. Без праздничной и подарочной символики. ${genderRule(game, lang)}
Всё на русском. ${JSON_ONLY(lang)}: {"title":"","about":"",${TRAIT_SHAPE}}`,
    };
  }
  return {
    system: 'You are an illustrator and an attentive companion.',
    user: `From the player's answers in "${BRAND.name}", build a character: a smooth white figure we will dress and place in a scene. About the player: ${ctx(game, p.id, lang)}.

Their answers:
${history(game, lang, p.id)}

Pick exactly one value from each list (only from the list):
${TRAITS()}
Every detail comes from a specific answer. TITLE: an image of 2–4 words, not a name (e.g. "Quiet explorer"). ABOUT: 2–3 warm sentences addressing the player as "you", why they are like this, referring to the answers; do not use their name. No holiday or gift symbols. ${genderRule(game, lang)}
Write the texts in ${langName(lang)}. ${JSON_ONLY(lang)}: {"title":"","about":"",${TRAIT_SHAPE}}`,
  };
}

// 4. Self-reflection portrait (solo mode), with the character in the same call.
export function portrait(game, lang) {
  const p = game.players[0];
  if (isRu(lang)) {
    return {
      system: 'Ты бережный, честный собеседник. Никаких диагнозов, психотерапии и громких выводов — только то, что видно из ответов.',
      user: `Человек сыграл в «${BRAND.name}» сам с собой, чтобы лучше понять себя. Об игроке: ${ctx(game, p.id, lang)}.

Ответы:
${history(game, lang)}

Составь тёплый портрет по ответам, на «ты». ${genderRule(game, lang)} И собери персонажа: выбери по одному значению из каждого списка (только из списка):
${TRAITS()}
Всё на русском. ${JSON_ONLY(lang)}:
{"summary":"3–4 предложения","fills":["что наполняет энергией","…","…"],"values":["что для тебя важно","…","…"],"wants":["чего хочется больше","…"],"strengths":["сильная сторона","…","…"],"reflect":["вопрос для размышления","…","…"],"step":"один маленький шаг на этой неделе","wish":["конкретная вещь или впечатление, которое можно подарить (не общее слово и не название интереса; учти, что дарить просили не надо)","…","…","…"],"title":"образ из 2–4 слов","about":"2 тёплых предложения",${TRAIT_SHAPE}}`,
    };
  }
  return {
    system: 'You are a gentle, honest companion. No diagnoses, no therapy, no grand conclusions — only what the answers show.',
    user: `A person played "${BRAND.name}" alone to understand themselves better. About them: ${ctx(game, p.id, lang)}.

Answers:
${history(game, lang)}

Write a warm portrait from the answers, addressing them as "you". ${genderRule(game, lang)} Also build their character: pick one value from each list (only from the list):
${TRAITS()}
Write the texts in ${langName(lang)}. ${JSON_ONLY(lang)}:
{"summary":"3–4 sentences","fills":["what fills you with energy","…","…"],"values":["what matters to you","…","…"],"wants":["what you want more of","…"],"strengths":["a strength","…","…"],"reflect":["a question to reflect on","…","…"],"step":"one small step this week","wish":["a specific thing or experience that could be given (not a general word or an interest; respect what they asked not to get)","…","…","…"],"title":"an image of 2–4 words","about":"2 warm sentences",${TRAIT_SHAPE}}`,
  };
}

// 5. A new deck from an angle (the original's "new set" feature).
export function deck(angle, topic, used, lang, surprise) {
  if (isRu(lang)) {
    return {
      system: `Ты придумываешь вопросы для игры-разговора «${BRAND.name}».`,
      user: `Ведущий читает вопросы вслух, игрок отвечает (выбирает несколько из 5 вариантов или пишет свой). Вопросы глубокие и тёплые: раскрывают человека, в том числе для него самого, без психотерапевтической тяжести. Часть вопросов выводит на конкретные интересы, вкусы и желания, но никогда не спрашивай про подарки и праздники.
Нужен НОВЫЙ набор, непохожий на прошлые по смыслу, а не только по словам. ${surprise ? 'Выбери для набора свежий неожиданный угол, которого ещё не было.' : `Подход этого набора: «${angle}». Все вопросы смотрят на человека через этот подход, но про разные стороны жизни.`}${topic ? ` Пожелание ведущего: ${topic}.` : ''}
Уже были вопросы (не повторяй их смысл):
${used.map((x) => '- ' + x).join('\n') || '—'}
Придумай 10 вопросов этого набора. Вопрос до 18 слов, на «ты», формулируй так, чтобы подходило любому полу (без глаголов прошедшего времени с родом). Ровно 5 вариантов ответа, каждый до 8 слов, разные, честные, подходят для выбора нескольких сразу. К каждому варианту 0–2 тега из списка: ${tagList(lang)}.
Всё на русском. ${JSON_ONLY(lang)}: {"name":"название набора, 2–4 слова","focus":"угол набора одной фразой",${QSHAPE.slice(1)}`,
    };
  }
  return {
    system: `You write questions for the conversation game "${BRAND.name}".`,
    user: `The host reads questions aloud, the player answers (picks several of 5 options or writes their own). Questions are deep and warm: they reveal the person, including to themselves, without therapy heaviness. Some questions lead to concrete interests, tastes and wishes, but never ask about gifts or holidays.
A NEW set is needed, different from earlier ones in meaning, not just in words. ${surprise ? 'Pick a fresh, unexpected angle that has not been used.' : `The angle of this set: "${angle}". Every question looks at the person through this angle, across different sides of life.`}${topic ? ` The host's wish: ${topic}.` : ''}
Questions already used (do not repeat their meaning):
${used.map((x) => '- ' + x).join('\n') || '—'}
Write 10 questions for this set. Question up to 18 words, informal "you", phrased to fit any gender. Exactly 5 options, each up to 8 words, distinct, honest, fine for picking several. Add 0–2 tags per option from: ${tagList(lang)}.
Write everything in ${langName(lang)}. ${JSON_ONLY(lang)}: {"name":"set name, 2–4 words","focus":"the angle in one phrase",${QSHAPE.slice(1)}`,
  };
}

// 6. Free-form SVG drawing (optional "AI artist"), as in the original.
export const STYLE_KEYS = ['clay', 'water', 'book', 'night'];
const STYLE_RU = {
  clay: 'мягкий 3D-рендер, как фигурка из матовой глины или винила: плавные объёмы, мягкий студийный свет, глубокие мягкие тени и блики, градиенты на каждой форме, лёгкий фон-студия или маленькая сцена с размытой глубиной (feGaussianBlur на дальнем плане)',
  water: 'рисованная анимационная сказка: огромное небо с объёмными кучевыми облаками, тёплый золотистый свет, сочная зелень и природа, мягкие акварельные переходы, текстура бумаги через feTurbulence, атмосферная дымка вдали; человечек маленький, но чёткий в центре пейзажа',
  book: 'современная детская книжная иллюстрация: насыщенные плоские цвета, гуашевая фактура (feTurbulence + feDisplacementMap лёгкая), декоративные детали, узоры на одежде и предметах, уютная сцена',
  night: 'уютная вечерняя сцена: тёплый свет лампы или гирлянды, глубокие синие и фиолетовые тени, свечение (feGaussianBlur для ореолов), звёзды или окна, мягкие отражения',
};
const STYLE_EN = {
  clay: 'soft 3D render like a matte clay or vinyl figure: smooth volumes, soft studio light, deep soft shadows and highlights, gradients on every shape, a light studio backdrop or small scene with blurred depth (feGaussianBlur on the far plane)',
  water: 'hand-drawn animated fairy tale: a huge sky with voluminous cumulus clouds, warm golden light, lush greenery, soft watercolor transitions, paper texture via feTurbulence, atmospheric haze in the distance; the figure is small but crisp in the center of the landscape',
  book: 'modern children’s book illustration: rich flat colors, gouache texture (light feTurbulence + feDisplacementMap), decorative details, patterns on clothes and objects, a cozy scene',
  night: 'cozy evening scene: warm light of a lamp or string lights, deep blue and violet shadows, glow (feGaussianBlur halos), stars or windows, soft reflections',
};
const BASE_SVG = '<svg viewBox="0 0 400 400"><rect x="158" y="258" width="38" height="116" rx="19" fill="#f4f1ee"/><rect x="204" y="258" width="38" height="116" rx="19" fill="#f4f1ee"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="#f4f1ee" transform="translate(154 180) rotate(16)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="#f4f1ee" transform="translate(246 180) rotate(-16)"/><path d="M150 196Q150 166 180 166H220Q250 166 250 196L246 282Q244 300 226 300H174Q156 300 154 282Z" fill="#f4f1ee"/><circle cx="200" cy="100" r="64" fill="#f4f1ee"/></svg>';
export function drawing(game, pid, style, lang) {
  const p = game.players.find((x) => x.id === pid) || game.players[0];
  const st = (isRu(lang) ? STYLE_RU : STYLE_EN)[style] || STYLE_EN.clay;
  if (isRu(lang)) {
    return {
      system: 'Ты иллюстратор, который рисует в SVG.',
      user: `Нарисуй в SVG персонажа по ответам игрока в игре «${BRAND.name}». Об игроке: ${ctx(game, p.id, lang)}.

Его ответы:
${history(game, lang, p.id)}

Основа персонажа — белый гладкий человечек без черт (большая круглая голова, округлое тело, руки и ноги-капсулы). Вот его форма, сохрани пропорции и белый матовый «кожный» цвет:
${BASE_SVG}
Добавь ему узнаваемые детали из ответов: лицо с выразительной эмоцией (глаза с бликами, брови, рот, румянец), причёску или головной убор, одежду (верх, низ, обувь) со складками, 2 предмета в руках, 1–2 аксессуара, сцену вокруг с 3–4 предметами из его мира. Каждая деталь — из конкретного ответа. Тепло, с юмором. Без праздничной и подарочной символики.

Стиль: ${st}.
Техника: viewBox="0 0 400 400", фон на весь квадрат в 3 планах глубины (дальний бледнее и размытее). Персонаж по центру, 65–80% высоты. Свет сверху слева: у каждой формы основной цвет, тень и блик; linearGradient и radialGradient, мягкие тени под предметами. Плавные кривые (path с C и Q). 50–80 фигур, код до 11000 символов. Можно <filter> с feGaussianBlur, feTurbulence, feDisplacementMap, feColorMatrix. Нельзя: текст, <image>, <use>, <style>, <foreignObject>, скрипты, внешние ссылки. Уникальные id с префиксом "c".

Ответь только кодом <svg ...>...</svg>, без markdown и пояснений.`,
    };
  }
  return {
    system: 'You are an illustrator who draws in SVG.',
    user: `Draw, in SVG, a character based on the player's answers in "${BRAND.name}". About the player: ${ctx(game, p.id, lang)}.

Their answers:
${history(game, lang, p.id)}

The base is a smooth white figure without features (big round head, rounded body, capsule arms and legs). Here is its shape; keep the proportions and the white matte "skin":
${BASE_SVG}
Add recognizable details from the answers: a face with an expressive emotion (eyes with highlights, brows, mouth, blush), a hairstyle or headwear, clothes (top, bottom, shoes) with folds, 2 objects in the hands, 1–2 accessories, a scene with 3–4 objects from their world. Every detail comes from a specific answer. Warm, with humor. No holiday or gift symbols.

Style: ${st}.
Technique: viewBox="0 0 400 400", a background filling the square in 3 depth planes (the far one paler and blurrier). Character centered, 65–80% of the height. Light from the top left: every shape has a base color, shadow and highlight; linearGradient and radialGradient, soft shadows under objects. Smooth curves (path with C and Q). 50–80 shapes, code under 11000 characters. You may use <filter> with feGaussianBlur, feTurbulence, feDisplacementMap, feColorMatrix. Not allowed: text, <image>, <use>, <style>, <foreignObject>, scripts, external links. Unique ids with prefix "c".

Reply with only the <svg ...>...</svg> code, no markdown or explanations.`,
  };
}

export function ping(lang) {
  return { system: 'Health check.', user: `Reply with JSON only: {"ok":true,"hello":"a 3-word greeting in ${langName(lang)}"}` };
}
