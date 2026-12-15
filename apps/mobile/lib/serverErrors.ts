import type { Locale } from './i18n';

/**
 * Translations for the error text the API returns.
 *
 * Every `error:` string in `apps/web/app/api/**` is a Russian literal, and the
 * client showed it verbatim — so an English or Tajik user got a dialog with an
 * English title and a Russian body. Localizing 100+ call sites server-side would
 * mean threading a locale through every route; keying off the Russian string is
 * one lookup in one place, and anything not listed falls through unchanged,
 * which is exactly the old behaviour.
 *
 * The Russian text is therefore the key: if you reword a server error, update
 * the key here too (`lib/__tests__/serverErrors.test.ts` checks the keys still
 * exist in the API routes). The Tajik column is duplicated in
 * `apps/web/lib/i18n/api-errors.ts` for the web UI — edit the two together.
 */
const ERRORS: Record<string, readonly [en: string, tj: string]> = {
    // --- auth ---
    'Неверный пароль': ['Incorrect password', 'Парол нодуруст аст'],
    'Этот номер не подтверждён. Войдите по паролю.': ['This number is not verified. Sign in with your password.', 'Ин рақам тасдиқ нашудааст. Бо парол ворид шавед.'],
    'Для этого аккаунта пароль не задан. Войдите по коду из SMS.': ['This account has no password. Sign in with an SMS code.', 'Барои ин ҳисоб парол муқаррар нашудааст. Бо рамзи SMS ворид шавед.'],
    'У этого аккаунта ещё нет пароля. Задайте его через «Забыли пароль?»': ['This account has no password yet. Set one with “Forgot password?”', 'Ин ҳисоб ҳоло парол надорад. Онро тавассути «Паролро фаромӯш кардед?» муқаррар кунед'],
    'Чтобы изменить email, сначала задайте пароль через «Забыли пароль?»': ['To change the email, first set a password with “Forgot password?”', 'Барои иваз кардани email аввал паролро тавассути «Паролро фаромӯш кардед?» муқаррар кунед'],
    'Некорректный запрос': ['Invalid request', 'Дархости нодуруст'],
    'Этот номер не зарегистрирован': ['This number is not registered', 'Ин рақам сабт нашудааст'],
    'Аккаунт с таким email не найден': ['No account with this email', 'Ҳисоб бо чунин email ёфт нашуд'],
    'Аккаунт временно заблокирован. Попробуйте позже.': ['Account temporarily locked. Try again later.', 'Ҳисоб муваққатан баста аст. Баъдтар кӯшиш кунед.'],
    'Заполнены не все обязательные поля': ['Some required fields are missing', 'Ҳамаи майдонҳои ҳатмӣ пур нашудаанд'],
    'Заполнены не все поля': ['Some fields are missing', 'Ҳамаи майдонҳо пур нашудаанд'],
    'Имя должно содержать минимум 2 символа': ['Name must be at least 2 characters', 'Ном бояд ҳадди аққал 2 аломат дошта бошад'],
    'Имя должно содержать от 2 до 100 символов': ['Name must be 2 to 100 characters', 'Ном бояд аз 2 то 100 аломат дошта бошад'],
    'Имя не должно превышать 100 символов': ['Name must not exceed 100 characters', 'Ном набояд аз 100 аломат зиёд бошад'],
    'Неверный формат email': ['Invalid email format', 'Формати email нодуруст аст'],
    'Введите корректный email': ['Enter a valid email', 'Email-и дурустро ворид кунед'],
    'Неверный формат номера телефона. Используйте формат +992XXXXXXXXX': ['Invalid phone number format. Use +992XXXXXXXXX', 'Формати рақами телефон нодуруст. Формати +992XXXXXXXXX-ро истифода баред'],
    'Неверный формат номера. Используйте +992XXXXXXXXX': ['Invalid number format. Use +992XXXXXXXXX', 'Формати рақам нодуруст. +992XXXXXXXXX-ро истифода баред'],
    'Пользователь с таким email уже существует': ['An account with this email already exists', 'Корбар бо ин email аллакай мавҷуд аст'],
    'Пользователь с таким номером телефона уже существует': ['An account with this phone number already exists', 'Корбар бо ин рақами телефон аллакай мавҷуд аст'],
    'Пользователь с таким номером телефона не найден': ['No account found with this phone number', 'Корбар бо ин рақами телефон ёфт нашуд'],
    'Пользователь не найден': ['User not found', 'Корбар ёфт нашуд'],
    'Этот аккаунт использует вход через Google или Apple и не имеет пароля': ['This account signs in with Google or Apple and has no password', 'Ин ҳисоб тавассути Google ё Apple ворид мешавад ва парол надорад'],
    'Этот аккаунт использует вход через Google. Нажмите кнопку ниже.': ['This account signs in with Google. Use the button below.', 'Ин ҳисоб тавассути Google ворид мешавад. Тугмаи поёнро истифода баред.'],
    'Этот аккаунт использует вход через Apple. Нажмите кнопку ниже.': ['This account signs in with Apple. Use the button below.', 'Ин ҳисоб тавассути Apple ворид мешавад. Тугмаи поёнро истифода баред.'],
    'Этот аккаунт использует вход через OAuth. Нажмите кнопку ниже.': ['This account signs in with a social account. Use the button below.', 'Ин ҳисоб тавассути шабакаи иҷтимоӣ ворид мешавад. Тугмаи поёнро истифода баред.'],
    'Этот аккаунт использует вход через соцсети — email так изменить нельзя': ['This account signs in with a social account — the email cannot be changed this way', 'Ин ҳисоб тавассути шабакаҳои иҷтимоӣ ворид мешавад — email-ро ин тавр иваз кардан мумкин нест'],
    'Текущий пароль неверен': ['The current password is incorrect', 'Пароли ҷорӣ нодуруст аст'],
    'Введите текущий пароль, чтобы подтвердить смену email': ['Enter your current password to confirm the email change', 'Барои тасдиқи иваз кардани email пароли ҷориро ворид кунед'],
    'Этот email уже используется': ['This email is already in use', 'Ин email аллакай истифода мешавад'],
    'Этот номер телефона уже используется другим аккаунтом': ['This phone number is already used by another account', 'Ин рақами телефон аллакай аз ҷониби ҳисоби дигар истифода мешавад'],
    'Номер телефона можно изменить только с подтверждением по SMS': ['The phone number can only be changed with SMS confirmation', 'Рақами телефонро танҳо бо тасдиқ тавассути SMS иваз кардан мумкин аст'],
    'Вход через Apple не настроен': ['Apple sign-in is not configured', 'Воридшавӣ тавассути Apple танзим нашудааст'],
    'Недействительный токен Google': ['Invalid Google token', 'Токени Google нодуруст'],
    'Недействительный токен Apple': ['Invalid Apple token', 'Токени Apple нодуруст'],
    'Неполный профиль Apple': ['Incomplete Apple profile', 'Профили Apple нопурра аст'],
    'Неполный профиль Google': ['Incomplete Google profile', 'Профили Google нопурра аст'],
    'Требуется identity token': ['An identity token is required', 'Identity token лозим аст'],
    'Требуется токен': ['A token is required', 'Токен лозим аст'],
    'Требуется токен доступа': ['An access token is required', 'Токени дастрасӣ лозим аст'],
    'Требуется endpoint': ['An endpoint is required', 'Endpoint лозим аст'],

    // --- password reset / phone verification ---
    'Укажите email': ['Enter your email', 'Email-ро ворид кунед'],
    'Укажите email или номер телефона': ['Enter your email or phone number', 'Email ё рақами телефонро ворид кунед'],
    'Укажите email или телефон и пароль': ['Enter your email or phone and your password', 'Email ё телефон ва паролро ворид кунед'],
    'Укажите email или телефон, код и пароль': ['Enter your email or phone, the code and a password', 'Email ё телефон, рамз ва паролро ворид кунед'],
    'Укажите номер телефона': ['Enter your phone number', 'Рақами телефонро ворид кунед'],
    'Укажите номер телефона и код': ['Enter your phone number and the code', 'Рақами телефон ва рамзро ворид кунед'],
    'Укажите номер телефона или email': ['Enter a phone number or an email', 'Рақами телефон ё email-ро ворид кунед'],
    'Укажите токен и пароль': ['Enter the token and a password', 'Токен ва паролро ворид кунед'],
    'Неверный или просроченный код': ['Invalid or expired code', 'Рамзи нодуруст ё мӯҳлаташ гузашта'],
    'Неверный или просроченный код. Запросите новый.': ['Invalid or expired code. Request a new one.', 'Рамзи нодуруст ё мӯҳлаташ гузашта. Рамзи нав дархост кунед.'],
    'Ссылка для сброса пароля недействительна или истекла. Запросите новую.': ['The password reset link is invalid or has expired. Request a new one.', 'Истиноди барқарорсозии парол нодуруст ё мӯҳлаташ гузашта. Истиноди нав дархост кунед.'],
    'Не удалось отправить SMS': ['Could not send the SMS', 'SMS фиристода нашуд'],
    'Слишком много запросов SMS. Попробуйте через 15 минут.': ['Too many SMS requests. Try again in 15 minutes.', 'Дархостҳои SMS аз ҳад зиёданд. Пас аз 15 дақиқа кӯшиш кунед.'],
    'Слишком много попыток подтверждения. Попробуйте через 15 минут.': ['Too many verification attempts. Try again in 15 minutes.', 'Кӯшишҳои тасдиқ аз ҳад зиёданд. Пас аз 15 дақиқа кӯшиш кунед.'],
    'Слишком много попыток. Попробуйте через 15 минут.': ['Too many attempts. Try again in 15 minutes.', 'Кӯшишҳо аз ҳад зиёданд. Пас аз 15 дақиқа кӯшиш кунед.'],
    'Подтвердите номер телефона, чтобы откликаться на задания': ['Verify your phone number to respond to tasks', 'Барои посух додан ба супоришҳо рақами телефонро тасдиқ кунед'],
    'Подтвердите номер телефона, чтобы публиковать задания': ['Verify your phone number to post tasks', 'Барои нашри супоришҳо рақами телефонро тасдиқ кунед'],

    // --- tasks ---
    'Задание не найдено': ['Task not found', 'Супориш ёфт нашуд'],
    // --- account type switch ---
    'Неверный тип аккаунта': ['Invalid account type', 'Навъи аккаунт нодуруст аст'],
    'У вас уже этот тип аккаунта': ['Your account is already this type', 'Аккаунти шумо аллакай ҳамин навъ аст'],
    'Сначала завершите задания, которые сейчас в работе': ['First finish the tasks that are in progress', 'Аввал супоришҳоеро, ки ҳоло иҷро мешаванд, анҷом диҳед'],
    'У вас действует платный тариф. Сменить тип аккаунта можно после его окончания': ['You have an active paid plan. You can change the account type once it ends', 'Шумо тарифи пулакии фаъол доред. Навъи аккаунтро пас аз анҷоми он иваз кардан мумкин аст'],
    'Задание недоступно для принятия': ['This task cannot be accepted', 'Супориш барои қабул дастрас нест'],
    'Не указан ID задания': ['Task id is missing', 'ID-и супориш нишон дода нашудааст'],
    'Некорректный ID задания': ['Invalid task id', 'ID-и супориш нодуруст аст'],
    'Публиковать задания могут только заказчики': ['Only customers can post tasks', 'Танҳо фармоишгарон супориш нашр карда метавонанд'],
    'Доступ запрещён: это не ваше задание': ['Access denied: this is not your task', 'Дастрасӣ манъ аст: ин супориши шумо нест'],
    'Доступ запрещён: вы не участник этого задания': ['Access denied: you are not part of this task', 'Дастрасӣ манъ аст: шумо иштирокчии ин супориш нестед'],
    'Завершить можно только задание в работе': ['Only a task in progress can be completed', 'Танҳо супориши дар кор бударо анҷом додан мумкин аст'],
    'Отменить задание может только его автор': ['Only the task author can cancel it', 'Супоришро танҳо муаллифи он бекор карда метавонад'],
    'Отменить можно только открытые задания. Задания в работе или завершённые отменить нельзя.': ['Only open tasks can be cancelled. Tasks in progress or completed cannot be cancelled.', 'Танҳо супоришҳои кушодаро бекор кардан мумкин аст. Супоришҳои дар кор ё анҷомёфта бекор намешаванд.'],
    'На это задание не назначен исполнитель': ['No provider is assigned to this task', 'Ба ин супориш иҷрокунанда таъин нашудааст'],
    'Этот исполнитель уже назначен': ['This provider is already assigned', 'Ин иҷрокунанда аллакай таъин шудааст'],
    'Это задание больше не принимает отклики': ['This task is no longer accepting responses', 'Ин супориш дигар посух қабул намекунад'],
    'Поисковый запрос должен содержать минимум 2 символа': ['The search query must be at least 2 characters', 'Дархости ҷустуҷӯ бояд ҳадди аққал 2 аломат дошта бошад'],
    'Не удалось выполнить поиск': ['Search failed', 'Ҷустуҷӯ иҷро нашуд'],

    // --- responses ---
    'Отклик не найден': ['Response not found', 'Посух ёфт нашуд'],
    'Не указан ID отклика': ['Response id is missing', 'ID-и посух нишон дода нашудааст'],
    'Откликаться на задания могут только исполнители': ['Only providers can respond to tasks', 'Танҳо иҷрокунандагон ба супоришҳо посух дода метавонанд'],
    'Вы уже откликнулись на это задание': ['You have already responded to this task', 'Шумо аллакай ба ин супориш посух додаед'],
    'Нельзя откликнуться на собственное задание': ['You cannot respond to your own task', 'Ба супориши худ посух додан мумкин нест'],
    'Отклонить можно только отклики в ожидании': ['Only pending responses can be rejected', 'Танҳо посухҳои дар интизорбударо рад кардан мумкин аст'],
    'Отклонять отклики может только автор задания': ['Only the task author can reject responses', 'Танҳо муаллифи супориш посухҳоро рад карда метавонад'],
    'У исполнителя нет отклика в ожидании на это задание': ['This provider has no pending response for this task', 'Иҷрокунанда ба ин супориш посухи дар интизор надорад'],
    'Лимит откликов на этот месяц исчерпан': ['You have used all your responses for this month', 'Шумораи посухҳо барои ин моҳ ба охир расид'],

    // --- reviews ---
    'Оставить отзыв может только автор задания': ['Only the task author can leave a review', 'Танҳо муаллифи супориш шарҳ гузошта метавонад'],
    'Оставить отзыв можно только после завершения задания': ['A review can only be left after the task is completed', 'Шарҳро танҳо пас аз анҷоми супориш гузоштан мумкин аст'],
    'Отзыв на это задание уже оставлен': ['A review for this task already exists', 'Ба ин супориш аллакай шарҳ гузошта шудааст'],
    'Нельзя оставить отзыв самому себе': ['You cannot review yourself', 'Ба худ шарҳ гузоштан мумкин нест'],
    'Оценка должна быть целым числом от 1 до 5': ['The rating must be a whole number from 1 to 5', 'Баҳо бояд адади бутуни аз 1 то 5 бошад'],
    'Комментарий должен быть текстом': ['The comment must be text', 'Шарҳ бояд матн бошад'],
    'Комментарий не должен превышать 1000 символов': ['The comment must not exceed 1000 characters', 'Шарҳ набояд аз 1000 аломат зиёд бошад'],

    // --- messages ---
    'Не указан получатель': ['Recipient is missing', 'Гиранда нишон дода нашудааст'],
    'Получатель не найден': ['Recipient not found', 'Гиранда ёфт нашуд'],
    'Не указан параметр userId': ['The userId parameter is missing', 'Параметри userId нишон дода нашудааст'],
    'Нельзя написать самому себе': ['You cannot message yourself', 'Ба худ навиштан мумкин нест'],
    'Нельзя удалить переписку с самим собой': ['You cannot delete a conversation with yourself', 'Мукотиба бо худро нест кардан мумкин нест'],
    'Переписка не найдена': ['Conversation not found', 'Мукотиба ёфт нашуд'],
    'Сообщение должно содержать текст или изображение': ['A message must contain text or an image', 'Паём бояд матн ё сурат дошта бошад'],
    'Сообщение не должно превышать 2000 символов': ['A message must not exceed 2000 characters', 'Паём набояд аз 2000 аломат зиёд бошад'],
    'Текст сообщения должен быть строкой': ['The message text must be a string', 'Матни паём бояд сатр бошад'],
    'Некорректная ссылка на изображение': ['Invalid image link', 'Истиноди сурат нодуруст аст'],
    'Ссылка на изображение слишком длинная': ['The image link is too long', 'Истиноди сурат аз ҳад дароз аст'],

    // --- profile, uploads, push ---
    'Описание не должно превышать 500 символов': ['The description must not exceed 500 characters', 'Тавсиф набояд аз 500 аломат зиёд бошад'],
    'Навыки не должны превышать 300 символов': ['Skills must not exceed 300 characters', 'Малакаҳо набояд аз 300 аломат зиёд бошанд'],
    'Некорректная ссылка на фото профиля': ['Invalid profile photo link', 'Истиноди расми профил нодуруст аст'],

    // --- sourcing requests ---
    'Укажите, сколько нужно специалистов: от 1 до 500': ['Enter how many specialists you need: 1 to 500', 'Шумораи мутахассисонро нишон диҳед: аз 1 то 500'],
    'Бюджет не должен превышать 100 символов': ['The budget must not exceed 100 characters', 'Буҷет набояд аз 100 аломат зиёд бошад'],
    'Укажите срок не раньше сегодняшнего дня': ['Choose a deadline from today onwards', 'Мӯҳлатро на пеш аз имрӯз интихоб кунед'],
    'Опишите задачу: от 20 до 2000 символов': ['Describe the job: 20 to 2000 characters', 'Корро тавсиф кунед: аз 20 то 2000 аломат'],
    'Текст похож на спам': ['The text looks like spam', 'Матн ба спам монанд аст'],
    'Укажите имя или название компании': ['Enter a name or company name', 'Ном ё номи ширкатро нишон диҳед'],

    // --- provider profile / portfolio ---
    'Выберите не больше 5 категорий': ['Choose up to 5 categories', 'То 5 категория интихоб кунед'],
    'Опыт должен быть от 0 до 60 лет': ['Experience must be between 0 and 60 years', 'Таҷриба бояд аз 0 то 60 сол бошад'],
    'Услуги доступны только исполнителям': ['Only providers can offer services', 'Хизматрасониҳо танҳо барои иҷрокунандагонанд'],
    'Подтвердите номер телефона, чтобы добавить услугу': ['Verify your phone number to add a service', 'Барои илова кардани хизмат рақами телефонро тасдиқ кунед'],
    'Название услуги: от 5 до 80 символов': ['Service title: 5 to 80 characters', 'Номи хизмат: аз 5 то 80 аломат'],
    'Описание услуги не должно превышать 600 символов': ['The service description must not exceed 600 characters', 'Тавсифи хизмат набояд аз 600 аломат зиёд бошад'],
    'Цена: целое число от 1 до 100 000 сомони': ['Price: a whole number from 1 to 100,000 somoni', 'Нарх: адади бутун аз 1 то 100 000 сомонӣ'],
    'Уберите телефоны, ссылки и названия мессенджеров: клиенты напишут вам в чат': ['Remove phone numbers, links and messenger names: customers will message you in the chat', 'Телефон, пайванд ва номи мессенҷерҳоро нест кунед: муштариён ба шумо дар чат менависанд'],
    'Не больше 4 фотографий': ['Up to 4 photos', 'На зиёда аз 4 акс'],
    'Сначала добавьте эту категорию в профиль': ['Add this category to your profile first', 'Аввал ин категорияро ба профил илова кунед'],
    'Неизвестная подкатегория': ['Unknown subcategory', 'Зеркатегорияи номаълум'],
    'Можно добавить не больше 5 услуг': ['You can add up to 5 services', 'То 5 хизмат илова кардан мумкин аст'],
    'У вас уже есть услуга в этой категории': ['You already have a service in this category', 'Шумо дар ин категория аллакай хизмат доред'],
    'Услуга не найдена': ['Service not found', 'Хизмат ёфт нашуд'],
    'Услуга заблокирована модератором': ['This service was blocked by a moderator', 'Хизматро модератор маҳкам кардааст'],
    'Неверный статус услуги': ['Invalid service status', 'Ҳолати нодурусти хизмат'],
    'Портфолио доступно только исполнителям': ['Only providers have a portfolio', 'Портфолио танҳо барои иҷрокунандагон аст'],
    'Аналитика доступна только исполнителям': ['Analytics are for providers only', 'Таҳлил танҳо барои иҷрокунандагон дастрас аст'],
    'Название проекта: от 1 до 100 символов': ['Project title: 1 to 100 characters', 'Номи лоиҳа: аз 1 то 100 аломат'],
    'Описание проекта не должно превышать 1000 символов': ['The project description must not exceed 1000 characters', 'Тавсифи лоиҳа набояд аз 1000 аломат зиёд бошад'],
    'Не больше 8 фотографий в проекте': ['Up to 8 photos per project', 'Дар як лоиҳа то 8 акс'],
    'Не больше 20 проектов в портфолио': ['Up to 20 projects in a portfolio', 'Дар портфолио то 20 лоиҳа'],
    'Некорректная ссылка на фото': ['Invalid photo link', 'Истиноди акс нодуруст аст'],
    'Проект не найден': ['Project not found', 'Лоиҳа ёфт нашуд'],
    'Некорректный порядок': ['Invalid order', 'Тартиби нодуруст'],

    'Файл не выбран': ['No file selected', 'Файл интихоб нашудааст'],
    'Файл слишком большой. Максимальный размер — 4 МБ.': ['The file is too large. The maximum size is 4 MB.', 'Файл аз ҳад калон аст. Ҳаҷми ниҳоӣ — 4 МБ.'],
    'Недопустимый тип файла. Разрешены только JPEG, PNG, GIF и WebP.': ['Unsupported file type. Only JPEG, PNG, GIF and WebP are allowed.', 'Навъи файл иҷозат дода нашудааст. Танҳо JPEG, PNG, GIF ва WebP мумкин аст.'],
    'Не удалось загрузить файл': ['File upload failed', 'Файл бор карда нашуд'],
    'Хранилище файлов не настроено': ['File storage is not configured', 'Анбори файлҳо танзим нашудааст'],
    'Push-уведомления не настроены': ['Push notifications are not configured', 'Огоҳиҳои push танзим нашудаанд'],
    'Недействительный push-токен': ['Invalid push token', 'Push-токени нодуруст'],
    'Проходить верификацию могут только исполнители': ['Only providers can go through verification', 'Танҳо иҷрокунандагон верификатсияро гузашта метавонанд'],
    'Требуются ссылки на документы': ['Document links are required', 'Истинодҳо ба ҳуҷҷатҳо лозиманд'],
    'Укажите хотя бы одну корректную HTTPS-ссылку на документ': ['Provide at least one valid HTTPS document link', 'Ҳадди аққал як истиноди дурусти HTTPS ба ҳуҷҷат диҳед'],

    // --- subscriptions and payments ---
    'Подписки недоступны': ['Subscriptions are unavailable', 'Обунаҳо дастрас нестанд'],
    'Подписка не найдена': ['Subscription not found', 'Обуна ёфт нашуд'],
    'Некорректные данные подписки': ['Invalid subscription data', 'Маълумоти обуна нодуруст аст'],
    'Некорректное значение настройки': ['Invalid setting value', 'Қимати танзимот нодуруст аст'],
    'Неверный тариф': ['Invalid plan', 'Тарифи нодуруст'],
    'Платёж не найден': ['Payment not found', 'Пардохт ёфт нашуд'],
    'Не указан orderId': ['orderId is missing', 'orderId нишон дода нашудааст'],
    'Не удалось проверить покупку. Попробуйте позже.': ['Could not check the purchase. Try again later.', 'Харидро санҷидан нашуд. Баъдтар кӯшиш кунед.'],
    'Не удалось создать платёж. Попробуйте позже.': ['Could not create the payment. Try again later.', 'Пардохт эҷод нашуд. Баъдтар кӯшиш кунед.'],

    // --- validateTaskInput / validateResponseInput / validatePassword ---
    // These arrive joined with ', ', which translateServerError splits.
    'Заголовок должен содержать минимум 5 символов': ['The title must be at least 5 characters', 'Ном бояд ҳадди аққал 5 аломат дошта бошад'],
    'Заголовок не должен превышать 200 символов': ['The title must not exceed 200 characters', 'Ном набояд аз 200 аломат зиёд бошад'],
    'Описание не должно превышать 5000 символов': ['The description must not exceed 5000 characters', 'Тавсиф набояд аз 5000 аломат зиёд бошад'],
    'Выберите категорию': ['Choose a category', 'Категорияро интихоб кунед'],
    'Неизвестная категория': ['Unknown category', 'Категорияи номаълум'],
    'Укажите город': ['Enter a city', 'Шаҳрро нишон диҳед'],
    'Неизвестный город': ['Unknown city', 'Шаҳри номаълум'],
    'Укажите сумму бюджета': ['Enter the budget amount', 'Маблағи буҷетро нишон диҳед'],
    'Неизвестная срочность': ['Unknown urgency', 'Фавриятнокии номаълум'],
    'Бюджет должен быть положительным числом': ['The budget must be a positive number', 'Буҷет бояд адади мусбат бошад'],
    'Бюджет не может превышать 10,000,000': ['The budget cannot exceed 10,000,000', 'Буҷет наметавонад аз 10,000,000 зиёд бошад'],
    'Сообщение должно содержать минимум 10 символов': ['The message must be at least 10 characters', 'Паём бояд ҳадди аққал 10 аломат дошта бошад'],
    'Укажите цену': ['Enter a price', 'Нархро нишон диҳед'],
    'Цена должна быть положительным числом': ['The price must be a positive number', 'Нарх бояд адади мусбат бошад'],
    'Цена не может превышать 10,000,000': ['The price cannot exceed 10,000,000', 'Нарх наметавонад аз 10,000,000 зиёд бошад'],
    'Пароль должен содержать минимум 8 символов': ['The password must be at least 8 characters', 'Парол бояд ҳадди аққал 8 аломат дошта бошад'],
    'Пароль не должен превышать 70 символов': ['The password must not exceed 70 characters', 'Парол набояд аз 70 аломат зиёд бошад'],

    // --- profile promotions (web lib/promotions.ts) ---
    'Продвигать профиль могут только исполнители': ['Only providers can promote a profile', 'Профилро танҳо иҷрокунандагон пешбарӣ карда метавонанд'],
    'Продвижение профиля доступно на платных тарифах': ['Profile promotion is available on paid plans', 'Пешбарии профил дар тарифҳои пулакӣ дастрас аст'],
    'Закрепление в категории доступно только на тарифе BUSINESS': ['Pinning in a category is available on the BUSINESS plan only', 'Маҳкамкунӣ дар категория танҳо дар тарифи BUSINESS дастрас аст'],
    'Сначала добавьте эту категорию в свой профиль': ['Add this category to your profile first', 'Аввал ин категорияро ба профили худ илова кунед'],
    'Продвижение уже активно': ['A promotion is already running', 'Пешбарӣ аллакай фаъол аст'],
    'Закрепление уже активно': ['A pin is already active', 'Маҳкамкунӣ аллакай фаъол аст'],
    'Продвижения на этот период закончились': ['No promotions left for this period', 'Пешбариҳо барои ин давра тамом шуданд'],
    'В этой категории уже закреплены 3 исполнителя': ['3 providers are already pinned in this category', 'Дар ин категория аллакай 3 иҷрокунанда маҳкам шудаанд'],

    // --- client-side fallbacks in api-client ---
    'Ошибка сервера. Попробуйте позже.': ['Server error. Try again later.', 'Хатои сервер. Баъдтар кӯшиш кунед.'],
    'Ошибка запроса': ['Request error', 'Хатои дархост'],
};

function lookup(message: string, locale: Locale): string | undefined {
    const entry = ERRORS[message];
    if (!entry) return undefined;
    return locale === 'en' ? entry[0] : entry[1];
}

/**
 * Translate a server error message for display. Unknown text is returned as-is,
 * so a newly added or reworded server error still shows something useful.
 */
export function translateServerError(message: string, locale: Locale): string {
    if (locale === 'ru' || !message) return message;

    const direct = lookup(message, locale);
    if (direct) return direct;

    // Validation returns several errors joined together — with ', ' for task and
    // response input, '. ' for password rules. Translate the parts only when all
    // of them are known, so a message that merely contains a separator is never
    // mangled.
    for (const separator of [', ', '. ']) {
        if (!message.includes(separator)) continue;
        const parts = message.split(separator).map((part) => lookup(part, locale));
        if (parts.every(Boolean)) return parts.join(separator);
    }

    return message;
}
