const https = require('https');

// ============================================
//  КОНФИГУРАЦИЯ
// ============================================
const TOKEN = process.env.TELEGRAM_TOKEN || '8518674261:AAGZPwUgBTe7JF3H3e1XvF4cn5Pz8vaI-AA';
const ADMIN_ID = process.env.TELEGRAM_CHAT_ID || '5296481541';

// ============================================
//  ХРАНИЛИЩЕ ПОЛЬЗОВАТЕЛЕЙ
// ============================================
const users = {};

// ============================================
//  БЕЗОПАСНАЯ ОТПРАВКА
// ============================================
function sendMessage(chatId, text) {
    if (!text || text.trim() === '') return;

    const payload = JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'Markdown'
    });

    const options = {
        hostname: 'api.telegram.org',
        path: `/bot${TOKEN}/sendMessage`,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': payload.length
        }
    };

    const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            if (res.statusCode === 200) {
                console.log('✅ Сообщение отправлено');
            } else {
                console.log('❌ Ошибка:', data);
            }
        });
    });

    req.on('error', (err) => console.log('❌', err.message));
    req.write(payload);
    req.end();
}

// ============================================
//  ОТПРАВКА ЗАЯВКИ АДМИНУ
// ============================================
function sendLeadToAdmin(name, phone, task, username, userId) {
    const text = `📩 *НОВАЯ ЗАЯВКА*

👤 *Имя:* ${name}
📞 *Телефон:* ${phone}
💬 *Задача:* ${task}
🆔 @${username || 'не указан'}`;

    sendMessage(ADMIN_ID, text);
}

// ============================================
//  ОБРАБОТЧИК
// ============================================
function handleUpdate(update) {
    if (!update.message) return;

    const msg = update.message;
    const chatId = msg.chat.id;
    const text = msg.text || '';
    const username = msg.from.username || 'без username';
    const firstName = msg.from.first_name || 'Пользователь';

    console.log(`📩 @${username}: ${text}`);

    // ===== КОМАНДЫ =====
    if (text === '/start') {
        users[chatId] = null;
        sendMessage(chatId, `👋 *Привет, ${firstName}!*

Я бот *WrisAI* — помогаю автоматизировать бизнес.

📋 *Команды:*
/order — Оставить заявку
/about — О нас
/contact — Контакты
/help — Помощь`);
        return;
    }

    if (text === '/help') {
        sendMessage(chatId, `📋 *Помощь*

/order — Оставить заявку
/about — О нас
/contact — Контакты
/help — Помощь
/cancel — Отменить заявку`);
        return;
    }

    if (text === '/about') {
        sendMessage(chatId, `🌐 *WrisAI*

Автоматизация бизнеса с помощью AI.

🤖 AI-ассистенты
⚡ Автоматизация процессов
💬 Чат-боты

*Индивидуальный подход!*`);
        return;
    }

    if (text === '/contact') {
        sendMessage(chatId, `📱 *Контакты*

📧 Email: info@wrisai.com
📱 Telegram: @WrisAIBot
🌐 Сайт: wrisai.com`);
        return;
    }

    if (text === '/order') {
        users[chatId] = { step: 'name' };
        sendMessage(chatId, '📝 *Оставьте заявку*\n\nНапишите ваше *имя*:');
        return;
    }

    if (text === '/cancel') {
        users[chatId] = null;
        sendMessage(chatId, '❌ Отменено. Напишите /start');
        return;
    }

    // ===== ДИАЛОГ =====
    const session = users[chatId];
    if (!session) {
        sendMessage(chatId, '❌ Напишите /start');
        return;
    }

    // Шаг 1: Имя
    if (session.step === 'name') {
        if (text.length < 2) {
            sendMessage(chatId, '❌ Имя слишком короткое. Напишите полное имя:');
            return;
        }
        session.name = text;
        session.step = 'phone';
        sendMessage(chatId, `✅ Приятно познакомиться, *${session.name}!*\n\nТеперь напишите *телефон*:`);
        return;
    }

    // Шаг 2: Телефон
    if (session.step === 'phone') {
        const clean = text.replace(/[\s\-\(\)\+]/g, '');
        if (!/^\d{6,15}$/.test(clean)) {
            sendMessage(chatId, '❌ Некорректный телефон. Формат: +7 999 123-45-67');
            return;
        }
        session.phone = text;
        session.step = 'task';
        sendMessage(chatId, '📞 *Телефон сохранен!*\n\nОпишите вашу *задачу*:');
        return;
    }

    // Шаг 3: Задача
    if (session.step === 'task') {
        if (text.length < 5) {
            sendMessage(chatId, '❌ Опишите задачу подробнее (минимум 5 символов):');
            return;
        }
        session.task = text;

        // Отправляем заявку админу
        sendLeadToAdmin(session.name, session.phone, session.task, username, chatId);

        // Благодарим пользователя
        sendMessage(chatId, `✅ *Спасибо за заявку, ${session.name}!*

Мы свяжемся с вами в течение 30 минут.

🌐 wrisai.com
📱 @WrisAIBot

*Хорошего дня!* 🚀`);

        users[chatId] = null;
        console.log(`✅ Заявка от ${session.name}`);
    }
}

// ============================================
//  ПОЛЛИНГ
// ============================================
let lastUpdateId = 0;

function poll() {
    const url = `https://api.telegram.org/bot${TOKEN}/getUpdates?offset=${lastUpdateId + 1}&timeout=30`;

    https.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
            try {
                const json = JSON.parse(data);
                if (json.ok && json.result.length > 0) {
                    for (const update of json.result) {
                        handleUpdate(update);
                        lastUpdateId = update.update_id;
                    }
                }
            } catch (e) {
                console.log('❌ Ошибка:', e.message);
            }
        });
    }).on('error', (err) => {
        console.log('❌ Ошибка:', err.message);
    });
}

// ============================================
//  ЗАПУСК
// ============================================
console.log('╔═══════════════════════════════════════════╗');
console.log('║        🤖 WrisAI Бот v2.0              ║');
console.log('╠═══════════════════════════════════════════╣');
console.log('║  📨 Ожидание сообщений...                ║');
console.log('║  📋 Команды: /start, /order, /about    ║');
console.log('╚═══════════════════════════════════════════╝');

setInterval(poll, 1000);