require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const Database = require('./database');
const GameManager = require('./games');
const keyboards = require('./keyboards');
const cron = require('node-cron');

// التحقق من المتغيرات البيئية
if (!process.env.BOT_TOKEN) {
  console.error('❌ خطأ: BOT_TOKEN غير موجود في ملف .env');
  process.exit(1);
}

// إنشاء البوت
const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });
const db = new Database();
const gameManager = new GameManager(db);

// معلومات المطور
const DEVELOPER_ID = parseInt(process.env.DEVELOPER_ID);
const DEVELOPER_USERNAME = process.env.DEVELOPER_USERNAME;
const DEVELOPER_CHANNEL = process.env.DEVELOPER_CHANNEL;
const FORCE_CHANNEL = process.env.FORCE_CHANNEL;

console.log('✅ تم تشغيل البوت بنجاح!');
console.log(`👨‍💻 المطور: @${DEVELOPER_USERNAME}`);
console.log(`📢 القناة: ${DEVELOPER_CHANNEL}`);

// ============================================
// التحقق من الاشتراك الإجباري
// ============================================
async function checkSubscription(userId) {
  try {
    const member = await bot.getChatMember(FORCE_CHANNEL, userId);
    return ['creator', 'administrator', 'member'].includes(member.status);
  } catch (error) {
    return false;
  }
}

// ============================================
// إشعار المطور
// ============================================
async function notifyDeveloper(type, userId, username, firstName) {
  if (!DEVELOPER_ID) return;

  let message = '';
  const userLink = username ? `@${username}` : firstName;

  switch (type) {
    case 'new_user':
      message = `🆕 مستخدم جديد!\n\n👤 الاسم: ${firstName}\n🔗 المعرف: ${userLink}\n🆔 ID: ${userId}`;
      break;
    case 'blocked':
      message = `🚫 قام المستخدم بحظر البوت\n\n👤 ${userLink}\n🆔 ${userId}`;
      break;
    case 'subscribed':
      message = `✅ اشتراك جديد في القناة\n\n👤 ${userLink}\n🆔 ${userId}`;
      break;
  }

  try {
    await bot.sendMessage(DEVELOPER_ID, message);
  } catch (error) {
    console.error('خطأ في إرسال إشعار للمطور:', error);
  }
}

// ============================================
// معالج الأوامر - /start
// ============================================
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const username = msg.from.username;
  const firstName = msg.from.first_name;

  try {
    // التحقق من المستخدم في قاعدة البيانات
    let user = await db.getUser(userId);
    
    if (!user) {
      // مستخدم جديد
      await db.addUser(userId, username, firstName);
      await notifyDeveloper('new_user', userId, username, firstName);
      user = await db.getUser(userId);
    }

    // التحقق من الحظر
    if (user.is_blocked) {
      return;
    }

    // التحقق من الاشتراك الإجباري
    const isSubscribed = await checkSubscription(userId);
    
    if (!isSubscribed) {
      const welcomeMsg = `👋 أهلاً بك ${firstName}!\n\n` +
        `🎮 مرحباً في بوت الألعاب الجماعية\n\n` +
        `⚠️ للاستخدام، يجب الاشتراك في القناة أولاً:`;
      
      return bot.sendMessage(chatId, welcomeMsg, keyboards.forceSubscribeKeyboard(FORCE_CHANNEL));
    }

    // تحديث حالة الاشتراك
    if (!user.is_subscribed) {
      await db.updateSubscription(userId, true);
      await notifyDeveloper('subscribed', userId, username, firstName);
    }

    // رسالة الترحيب
    const welcomeMsg = `👋 أهلاً بك ${firstName}!\n\n` +
      `🎮 مرحباً في بوت الألعاب الجماعية\n` +
      `المطور: @${DEVELOPER_USERNAME}\n\n` +
      `🎯 الألعاب المتوفرة:\n` +
      `• 🎰 روليت (حتى ${gameManager.maxPlayers} لاعب)\n` +
      `• ⭕️ XO (لاعبين)\n` +
      `• ✊ حجرة ورقة مقص (متعدد)\n` +
      `• ❓ مسابقة أسئلة (متعدد)\n\n` +
      `📱 يمكنك اللعب في:\n` +
      `✅ المحادثات الخاصة\n` +
      `✅ المجموعات\n` +
      `✅ القنوات\n\n` +
      `اختر من القائمة أدناه:`;

    bot.sendMessage(chatId, welcomeMsg, keyboards.mainMenuKeyboard);

  } catch (error) {
    console.error('خطأ في /start:', error);
    bot.sendMessage(chatId, '❌ حدث خطأ، حاول مرة أخرى');
  }
});

// ============================================
// معالج الأوامر - /developer (للمطور فقط)
// ============================================
bot.onText(/\/developer/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;

  if (userId !== DEVELOPER_ID) {
    return bot.sendMessage(chatId, '⛔️ هذا الأمر للمطور فقط');
  }

  const devMsg = `👨‍💻 لوحة تحكم المطور\n\n` +
    `اختر من الأدوات أدناه:`;

  bot.sendMessage(chatId, devMsg, keyboards.developerMenuKeyboard);
});

// ============================================
// معالج الأوامر - /stats
// ============================================
bot.onText(/\/stats/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;

  try {
    const user = await db.getUser(userId);
    
    if (!user) {
      return bot.sendMessage(chatId, 'استخدم /start أولاً');
    }

    const statsMsg = `📊 إحصائياتك:\n\n` +
      `🎮 عدد الألعاب: ${user.games_played}\n` +
      `🏆 الانتصارات: ${user.games_won}\n` +
      `💯 النقاط: ${user.total_score}\n` +
      `📈 نسبة الفوز: ${user.games_played > 0 ? ((user.games_won / user.games_played) * 100).toFixed(1) : 0}%`;

    bot.sendMessage(chatId, statsMsg, keyboards.backButton);

  } catch (error) {
    console.error('خطأ في /stats:', error);
    bot.sendMessage(chatId, '❌ حدث خطأ');
  }
});

// ============================================
// معالج Callback Queries
// ============================================
bot.on('callback_query', async (query) => {
  try {
    const userId = query.from.id;
    const data = query.data;
    const username = query.from.username;
    const firstName = query.from.first_name;
    
    // التحقق من وجود message
    if (!query.message) {
      console.log('⚠️ Callback بدون message:', data);
      return bot.answerCallbackQuery(query.id);
    }

    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    // التحقق من الاشتراك
    if (data === 'check_subscription') {
      const isSubscribed = await checkSubscription(userId);
      
      if (isSubscribed) {
        await db.updateSubscription(userId, true);
        await notifyDeveloper('subscribed', userId, username, firstName);
        
        bot.answerCallbackQuery(query.id, { text: '✅ تم التحقق بنجاح!' });
        
        const welcomeMsg = `✅ شكراً لاشتراكك!\n\n` +
          `🎮 يمكنك الآن استخدام البوت\n` +
          `استخدم /start للبدء`;
        
        return bot.editMessageText(welcomeMsg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.mainMenuKeyboard.reply_markup
        });
      } else {
        return bot.answerCallbackQuery(query.id, {
          text: '❌ لم تشترك بعد في القناة',
          show_alert: true
        });
      }
    }

    // القائمة الرئيسية
    if (data === 'main_menu') {
      const msg = `🏠 القائمة الرئيسية\n\nاختر ما تريد:`;
      bot.editMessageText(msg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.mainMenuKeyboard.reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // قائمة الألعاب
    if (data === 'games_menu') {
      const msg = `🎮 الألعاب المتوفرة:\n\n` +
        `اختر اللعبة التي تريدها:`;
      bot.editMessageText(msg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.gamesMenuKeyboard.reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // إحصائياتي
    if (data === 'my_stats') {
      const user = await db.getUser(userId);
      const statsMsg = `📊 إحصائياتك:\n\n` +
        `🎮 عدد الألعاب: ${user.games_played}\n` +
        `🏆 الانتصارات: ${user.games_won}\n` +
        `💯 النقاط: ${user.total_score}\n` +
        `📈 نسبة الفوز: ${user.games_played > 0 ? ((user.games_won / user.games_played) * 100).toFixed(1) : 0}%`;
      
      bot.editMessageText(statsMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // المتصدرين
    if (data === 'leaderboard') {
      const topPlayers = await db.getTopPlayers(10);
      
      let leaderboardMsg = `🏆 قائمة المتصدرين:\n\n`;
      
      if (topPlayers.length === 0) {
        leaderboardMsg += `لا يوجد لاعبين بعد`;
      } else {
        topPlayers.forEach((player, index) => {
          const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;
          const name = player.username ? `@${player.username}` : player.first_name;
          leaderboardMsg += `${medal} ${name}\n`;
          leaderboardMsg += `   🏆 ${player.games_won} فوز | 🎮 ${player.games_played} لعبة\n\n`;
        });
      }
      
      bot.editMessageText(leaderboardMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // المساعدة
    if (data === 'help') {
      const helpMsg = `ℹ️ المساعدة والإرشادات:\n\n` +
        `🎮 كيفية اللعب:\n` +
        `1. اختر اللعبة من القائمة\n` +
        `2. انتظر انضمام اللاعبين\n` +
        `3. ابدأ اللعب!\n\n` +
        `📱 يمكنك اللعب في:\n` +
        `• المحادثات الخاصة\n` +
        `• المجموعات (أضف البوت)\n` +
        `• القنوات\n\n` +
        `👨‍💻 المطور: @${DEVELOPER_USERNAME}\n` +
        `📢 القناة: ${DEVELOPER_CHANNEL}`;
      
      bot.editMessageText(helpMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // بدء لعبة الروليت
    if (data === 'game_roulette') {
      const game = gameManager.createRouletteGame(chatId, userId, firstName);
      
      // حفظ اللعبة في قاعدة البيانات
      await db.saveGame(game.id, game.type, chatId, userId, game.players, {});
      
      const gameMsg = `🎰 لعبة الروليت\n\n` +
        `🎯 اللاعب: ${firstName}\n` +
        `👥 اللاعبين: 1/${gameManager.maxPlayers}\n\n` +
        `📌 قم باختيار رقم من 0 إلى 36\n` +
        `✅ يمكن للآخرين الانضمام الآن`;
      
      bot.editMessageText(gameMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.joinGameKeyboard(game.id).reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // بدء لعبة XO
    if (data === 'game_xo') {
      const game = gameManager.createXOGame(chatId, userId, firstName);
      
      // حفظ اللعبة في قاعدة البيانات
      await db.saveGame(game.id, game.type, chatId, userId, game.players, { board: game.board, currentTurn: game.currentTurn });
      
      const gameMsg = `⭕️ لعبة XO\n\n` +
        `🎯 اللاعب الأول (❌): ${firstName}\n` +
        `👥 بانتظار لاعب ثاني...\n\n` +
        `📌 انقر "انضم للعبة" للمشاركة`;
      
      bot.editMessageText(gameMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.joinGameKeyboard(game.id).reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // بدء لعبة حجرة ورقة مقص
    if (data === 'game_rps') {
      const game = gameManager.createRPSGame(chatId, userId, firstName);
      
      // حفظ اللعبة في قاعدة البيانات
      await db.saveGame(game.id, game.type, chatId, userId, game.players, {});
      
      const gameMsg = `✊📄✂️ حجرة ورقة مقص\n\n` +
        `🎯 اللاعب: ${firstName}\n` +
        `👥 اللاعبين: 1/${gameManager.maxPlayers}\n\n` +
        `📌 انتظر انضمام المزيد من اللاعبين`;
      
      bot.editMessageText(gameMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.joinGameKeyboard(game.id).reply_markup
      });
      return bot.answerCallbackQuery(query.id);
    }

    // بدء لعبة الأسئلة
    if (data === 'game_quiz') {
      const game = await gameManager.createQuizGame(chatId, userId, firstName);
      
      if (!game.question) {
        bot.answerCallbackQuery(query.id, { text: '❌ لا توجد أسئلة متوفرة', show_alert: true });
        return;
      }

      // حفظ اللعبة في قاعدة البيانات
      await db.saveGame(game.id, game.type, chatId, userId, game.players, { 
        question: game.question,
        answers: {}
      });

      const options = [game.question.option1, game.question.option2, game.question.option3];
      
      const gameMsg = `❓ مسابقة الأسئلة\n\n` +
        `📝 السؤال:\n${game.question.question}\n\n` +
        `⏱ اختر الإجابة الصحيحة:`;
      
      bot.editMessageText(gameMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.createQuizKeyboard(game.id, options).reply_markup
      });
      
      // إنهاء اللعبة تلقائياً بعد 30 ثانية
      setTimeout(async () => {
        const dbGame = await db.getGame(game.id);
        if (dbGame) {
          const result = gameManager.finishQuiz(game.id);
          if (result) {
            let resultMsg = `✅ انتهت المسابقة!\n\n`;
            resultMsg += `📝 السؤال: ${game.question.question}\n`;
            resultMsg += `✅ الإجابة الصحيحة: ${options[game.question.correct_answer - 1]}\n\n`;
            
            if (result.winners.length > 0) {
              resultMsg += `🏆 الفائزون:\n`;
              result.winners.forEach((winner, index) => {
                resultMsg += `${index + 1}. ${winner.name}\n`;
                db.updateUserStats(winner.id, true);
                db.saveStatistics(winner.id, 'quiz', 'win', 10);
              });
            } else {
              resultMsg += `😔 لا يوجد فائزين`;
            }
            
            try {
              await bot.editMessageText(resultMsg, {
                chat_id: chatId,
                message_id: messageId,
                reply_markup: keyboards.backButton.reply_markup
              });
            } catch (e) {
              // الرسالة ربما تم حذفها
            }
            
            gameManager.deleteGame(game.id);
            await db.deleteGame(game.id);
          }
        }
      }, 30000);
      
      return bot.answerCallbackQuery(query.id);
    }

    // الانضمام للعبة
    if (data.startsWith('join_game_')) {
      const gameId = data.replace('join_game_', '');
      
      // محاولة استرجاع اللعبة من قاعدة البيانات
      let game = gameManager.getGame(gameId);
      if (!game) {
        const dbGame = await db.getGame(gameId);
        if (dbGame) {
          // إعادة تحميل اللعبة في الذاكرة
          if (dbGame.game_type === 'roulette') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              bets: new Map(),
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          } else if (dbGame.game_type === 'xo') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              board: dbGame.game_data.board || Array(9).fill(null),
              currentTurn: dbGame.game_data.currentTurn || 0,
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          } else if (dbGame.game_type === 'rps') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          }
          
          if (game) {
            gameManager.activeGames.set(gameId, game);
          }
        }
      }
      
      if (!game) {
        return bot.answerCallbackQuery(query.id, { text: '❌ اللعبة غير موجودة أو انتهت', show_alert: true });
      }

      const result = gameManager.addPlayer(gameId, userId, firstName);
      
      if (!result.success) {
        return bot.answerCallbackQuery(query.id, { text: result.message, show_alert: true });
      }

      // تحديث في قاعدة البيانات
      await db.saveGame(game.id, game.type, game.chatId, game.creator, game.players, game.game_data || {});

      // تحديث الرسالة
      let gameMsg = '';
      if (game.type === 'roulette') {
        gameMsg = `🎰 لعبة الروليت\n\n👥 اللاعبين (${game.players.length}/${gameManager.maxPlayers}):\n`;
        game.players.forEach((p, i) => gameMsg += `${i + 1}. ${p.name}\n`);
      } else if (game.type === 'xo' && game.players.length === 2) {
        gameMsg = `⭕️ لعبة XO\n\n` +
          `❌ اللاعب الأول: ${game.players[0].name}\n` +
          `⭕️ اللاعب الثاني: ${game.players[1].name}\n\n` +
          `✅ يمكن البدء الآن!`;
      } else if (game.type === 'rps') {
        gameMsg = `✊📄✂️ حجرة ورقة مقص\n\n👥 اللاعبين (${game.players.length}):\n`;
        game.players.forEach((p, i) => gameMsg += `${i + 1}. ${p.name}\n`);
      }

      bot.editMessageText(gameMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.joinGameKeyboard(gameId).reply_markup
      });

      bot.answerCallbackQuery(query.id, { text: '✅ انضممت للعبة!' });
    }

    // بدء اللعبة
    if (data.startsWith('start_game_')) {
      const gameId = data.replace('start_game_', '');
      
      // محاولة استرجاع اللعبة
      let game = gameManager.getGame(gameId);
      if (!game) {
        const dbGame = await db.getGame(gameId);
        if (dbGame) {
          // إعادة تحميل اللعبة
          if (dbGame.game_type === 'xo') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              board: dbGame.game_data.board || Array(9).fill(null),
              currentTurn: dbGame.game_data.currentTurn || 0,
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          } else if (dbGame.game_type === 'roulette') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              bets: new Map(),
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          } else if (dbGame.game_type === 'rps') {
            game = {
              id: dbGame.game_id,
              type: dbGame.game_type,
              chatId: dbGame.chat_id,
              creator: dbGame.created_by,
              players: dbGame.players,
              status: dbGame.status,
              createdAt: new Date(dbGame.created_at).getTime()
            };
          }
          
          if (game) {
            gameManager.activeGames.set(gameId, game);
          }
        }
      }
      
      if (!game) {
        return bot.answerCallbackQuery(query.id, { text: '❌ اللعبة غير موجودة', show_alert: true });
      }

      if (game.creator !== userId) {
        return bot.answerCallbackQuery(query.id, { text: '⛔️ منشئ اللعبة فقط يمكنه البدء', show_alert: true });
      }

      if (game.players.length < 2 && game.type !== 'roulette') {
        return bot.answerCallbackQuery(query.id, { text: '❌ يجب انضمام لاعبين على الأقل', show_alert: true });
      }

      // بدء اللعبة حسب النوع
      if (game.type === 'xo') {
        game.status = 'active';
        await db.saveGame(game.id, game.type, game.chatId, game.creator, game.players, { board: game.board, currentTurn: game.currentTurn });
        
        const msg = `⭕️ لعبة XO\n\n` +
          `دور: ${game.players[0].name} (❌)`;
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createXOBoard(game.board, gameId).reply_markup
        });
      } else if (game.type === 'rps') {
        game.status = 'active';
        await db.saveGame(game.id, game.type, game.chatId, game.creator, game.players, {});
        
        const msg = `✊📄✂️ حجرة ورقة مقص\n\n` +
          `اختر الآن:`;
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createRPSKeyboard(gameId).reply_markup
        });
      } else if (game.type === 'roulette') {
        const msg = `🎰 لعبة الروليت\n\n` +
          `اختر رقمك (0-36):`;
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createRouletteKeyboard().reply_markup
        });
      }

      bot.answerCallbackQuery(query.id, { text: '▶️ بدأت اللعبة!' });
    }

    // حركة في XO
    if (data.includes('xo_move_')) {
      const parts = data.split('_');
      const gameId = parts[2];
      const position = parseInt(parts[3]);
      
      // محاولة استرجاع اللعبة
      let game = gameManager.getGame(gameId);
      if (!game) {
        const dbGame = await db.getGame(gameId);
        if (dbGame && dbGame.game_type === 'xo') {
          game = {
            id: dbGame.game_id,
            type: dbGame.game_type,
            chatId: dbGame.chat_id,
            creator: dbGame.created_by,
            players: dbGame.players,
            board: dbGame.game_data.board || Array(9).fill(null),
            currentTurn: dbGame.game_data.currentTurn || 0,
            status: dbGame.status,
            createdAt: new Date(dbGame.created_at).getTime()
          };
          gameManager.activeGames.set(gameId, game);
        }
      }

      if (!game) {
        return bot.answerCallbackQuery(query.id, { text: '❌ اللعبة غير موجودة', show_alert: true });
      }

      const result = gameManager.playXO(gameId, userId, position);

      if (result.error) {
        return bot.answerCallbackQuery(query.id, { text: result.error, show_alert: true });
      }

      // تحديث في قاعدة البيانات
      await db.saveGame(game.id, game.type, game.chatId, game.creator, game.players, { 
        board: result.board, 
        currentTurn: game.currentTurn 
      });

      if (result.winner) {
        const msg = `🏆 فاز ${result.winner.name}!\n\n` +
          `اللوحة النهائية:`;
        
        await db.updateUserStats(result.winner.id, true);
        await db.saveStatistics(result.winner.id, 'xo', 'win', 10);
        
        // تحديث للخاسر
        const loserId = game.players.find(p => p.id !== result.winner.id).id;
        await db.updateUserStats(loserId, false);
        await db.saveStatistics(loserId, 'xo', 'loss', 0);
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createXOBoard(result.board, gameId).reply_markup
        });
        
        gameManager.deleteGame(gameId);
        await db.deleteGame(gameId);
      } else if (result.draw) {
        const msg = `🤝 تعادل!\n\nاللوحة النهائية:`;
        
        game.players.forEach(async (p) => {
          await db.updateUserStats(p.id, false);
          await db.saveStatistics(p.id, 'xo', 'draw', 5);
        });
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createXOBoard(result.board, gameId).reply_markup
        });
        
        gameManager.deleteGame(gameId);
        await db.deleteGame(gameId);
      } else {
        const msg = `⭕️ لعبة XO\n\n` +
          `دور: ${result.nextPlayer.name} (${result.nextPlayer.symbol === 'X' ? '❌' : '⭕️'})`;
        
        bot.editMessageText(msg, {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.createXOBoard(result.board, gameId).reply_markup
        });
      }

      bot.answerCallbackQuery(query.id);
    }

    // اختيار في حجرة ورقة مقص
    if (data.includes('rps_choice_')) {
      const parts = data.split('_');
      const gameId = parts[2];
      const choice = parts[3];
      
      // محاولة استرجاع اللعبة
      let game = gameManager.getGame(gameId);
      if (!game) {
        const dbGame = await db.getGame(gameId);
        if (dbGame && dbGame.game_type === 'rps') {
          game = {
            id: dbGame.game_id,
            type: dbGame.game_type,
            chatId: dbGame.chat_id,
            creator: dbGame.created_by,
            players: dbGame.players.map(p => ({ ...p, choice: null })),
            status: dbGame.status,
            createdAt: new Date(dbGame.created_at).getTime()
          };
          gameManager.activeGames.set(gameId, game);
        }
      }

      if (!game) {
        return bot.answerCallbackQuery(query.id, { text: '❌ اللعبة غير موجودة', show_alert: true });
      }

      const result = gameManager.playRPS(gameId, userId, choice);

      if (!result) {
        return bot.answerCallbackQuery(query.id, { text: '✅ تم تسجيل اختيارك' });
      }

      // عرض النتائج
      let resultMsg = `✊📄✂️ النتائج:\n\n`;
      
      result.players.forEach(p => {
        const emoji = p.choice === 'rock' ? '🪨' : p.choice === 'paper' ? '📄' : '✂️';
        resultMsg += `${p.name}: ${emoji}\n`;
      });

      if (result.draw) {
        resultMsg += `\n🤝 تعادل!`;
        result.players.forEach(async (p) => {
          await db.updateUserStats(p.id, false);
          await db.saveStatistics(p.id, 'rps', 'draw', 5);
        });
      } else {
        resultMsg += `\n🏆 الفائز: `;
        result.winners.forEach(async (w, i) => {
          resultMsg += `${i > 0 ? ', ' : ''}${w.name}`;
          await db.updateUserStats(w.id, true);
          await db.saveStatistics(w.id, 'rps', 'win', 10);
        });
        
        // تحديث الخاسرين
        result.players.forEach(async (p) => {
          if (!result.winners.find(w => w.id === p.id)) {
            await db.updateUserStats(p.id, false);
            await db.saveStatistics(p.id, 'rps', 'loss', 0);
          }
        });
      }

      bot.editMessageText(resultMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });

      gameManager.deleteGame(gameId);
      await db.deleteGame(gameId);
      bot.answerCallbackQuery(query.id);
    }

    // الإجابة على سؤال
    if (data.includes('quiz_answer_')) {
      const parts = data.split('_');
      const gameId = parts[2];
      const answer = parseInt(parts[3]);
      
      // محاولة استرجاع اللعبة
      let game = gameManager.getGame(gameId);
      if (!game) {
        const dbGame = await db.getGame(gameId);
        if (dbGame && dbGame.game_type === 'quiz') {
          game = {
            id: dbGame.game_id,
            type: dbGame.game_type,
            chatId: dbGame.chat_id,
            creator: dbGame.created_by,
            players: dbGame.players,
            question: dbGame.game_data.question,
            answers: new Map(Object.entries(dbGame.game_data.answers || {})),
            status: dbGame.status,
            createdAt: new Date(dbGame.created_at).getTime()
          };
          gameManager.activeGames.set(gameId, game);
        }
      }
      
      if (!game) {
        return bot.answerCallbackQuery(query.id, { text: '❌ اللعبة غير موجودة', show_alert: true });
      }

      gameManager.answerQuiz(gameId, userId, firstName, answer);
      
      // حفظ التحديث
      const answersObj = {};
      game.answers.forEach((value, key) => {
        answersObj[key] = value;
      });
      await db.saveGame(game.id, game.type, game.chatId, game.creator, game.players, {
        question: game.question,
        answers: answersObj
      });
      
      bot.answerCallbackQuery(query.id, { text: '✅ تم تسجيل إجابتك' });
    }

    // إلغاء اللعبة
    if (data.startsWith('cancel_game_') || data.startsWith('end_game_')) {
      const gameId = data.replace('cancel_game_', '').replace('end_game_', '');
      const game = gameManager.getGame(gameId);

      if (game && game.creator === userId) {
        gameManager.deleteGame(gameId);
        bot.editMessageText('❌ تم إلغاء اللعبة', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: keyboards.backButton.reply_markup
        });
      } else {
        bot.answerCallbackQuery(query.id, { text: '⛔️ منشئ اللعبة فقط يمكنه الإلغاء', show_alert: true });
      }
    }

    // أدوات المطور
    if (data === 'dev_stats' && userId === DEVELOPER_ID) {
      const stats = await db.getGeneralStats();
      
      const statsMsg = `📊 الإحصائيات العامة:\n\n` +
        `👥 إجمالي المستخدمين: ${stats.total_users}\n` +
        `✅ المشتركين: ${stats.subscribed_users}\n` +
        `🚫 المحظورين: ${stats.blocked_users}\n` +
        `🎮 إجمالي الألعاب: ${stats.total_games}\n` +
        `📈 النشطين اليوم: ${stats.active_today}`;
      
      bot.editMessageText(statsMsg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      
      bot.answerCallbackQuery(query.id);
    }

    if (data === 'dev_broadcast' && userId === DEVELOPER_ID) {
      bot.editMessageText('📢 لإرسال رسالة جماعية، استخدم:\n\n/broadcast رسالتك هنا', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      bot.answerCallbackQuery(query.id);
    }

    if (data === 'dev_users' && userId === DEVELOPER_ID) {
      const stats = await db.getGeneralStats();
      const topPlayers = await db.getTopPlayers(5);
      
      let msg = `👥 معلومات المستخدمين:\n\n`;
      msg += `📊 العدد الكلي: ${stats.total_users}\n`;
      msg += `✅ المشتركين: ${stats.subscribed_users}\n\n`;
      msg += `🏆 أفضل 5 لاعبين:\n`;
      
      topPlayers.forEach((p, i) => {
        msg += `${i + 1}. ${p.first_name} - ${p.games_won} فوز\n`;
      });
      
      bot.editMessageText(msg, {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: keyboards.backButton.reply_markup
      });
      bot.answerCallbackQuery(query.id);
    }

  } catch (error) {
    console.error('خطأ في callback query:', error);
    bot.answerCallbackQuery(query.id, { text: '❌ حدث خطأ', show_alert: true });
  }
});

// ============================================
// معالج Inline Query (البحث عن البوت)
// ============================================
bot.on('inline_query', async (query) => {
  const queryText = query.query.toLowerCase();
  
  const results = [
    {
      type: 'article',
      id: '1',
      title: '🎰 لعبة الروليت',
      description: 'ابدأ لعبة روليت جماعية',
      input_message_content: {
        message_text: '🎰 *لعبة الروليت*\n\nاضغط /start ثم اختر "الألعاب" → "روليت" لبدء اللعبة!',
        parse_mode: 'Markdown'
      }
    },
    {
      type: 'article',
      id: '2',
      title: '⭕️ لعبة XO',
      description: 'العب XO مع صديق',
      input_message_content: {
        message_text: '⭕️ *لعبة XO*\n\nاضغط /start ثم اختر "الألعاب" → "XO" لبدء اللعبة!',
        parse_mode: 'Markdown'
      }
    },
    {
      type: 'article',
      id: '3',
      title: '✊ حجرة ورقة مقص',
      description: 'تحدى أصدقاءك',
      input_message_content: {
        message_text: '✊📄✂️ *حجرة ورقة مقص*\n\nاضغط /start ثم اختر "الألعاب" → "حجرة ورقة مقص" لبدء اللعبة!',
        parse_mode: 'Markdown'
      }
    },
    {
      type: 'article',
      id: '4',
      title: '❓ مسابقة أسئلة',
      description: 'اختبر معلوماتك',
      input_message_content: {
        message_text: '❓ *مسابقة الأسئلة*\n\nاضغط /start ثم اختر "الألعاب" → "أسئلة" لبدء المسابقة!',
        parse_mode: 'Markdown'
      }
    }
  ];

  // تصفية النتائج حسب البحث
  const filteredResults = queryText 
    ? results.filter(r => 
        r.title.toLowerCase().includes(queryText) || 
        r.description.toLowerCase().includes(queryText)
      )
    : results;

  try {
    await bot.answerInlineQuery(query.id, filteredResults, {
      cache_time: 300,
      is_personal: true
    });
  } catch (error) {
    console.error('خطأ في inline query:', error);
  }
});

// ============================================
// أمر البث للمطور
// ============================================
bot.onText(/\/broadcast (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;

  if (userId !== DEVELOPER_ID) {
    return bot.sendMessage(chatId, '⛔️ هذا الأمر للمطور فقط');
  }

  const message = match[1];
  const users = await db.getAllUsers();

  let sent = 0;
  let failed = 0;

  bot.sendMessage(chatId, `📢 جاري الإرسال إلى ${users.length} مستخدم...`);

  for (const user of users) {
    try {
      await bot.sendMessage(user.user_id, message);
      sent++;
      await new Promise(resolve => setTimeout(resolve, 50)); // تأخير بسيط
    } catch (error) {
      failed++;
      if (error.response && error.response.body.error_code === 403) {
        // المستخدم حظر البوت
        await db.updateBlockStatus(user.user_id, true);
      }
    }
  }

  bot.sendMessage(chatId, `✅ تم الإرسال!\n\n📊 نجح: ${sent}\n❌ فشل: ${failed}`);
});

// ============================================
// معالج الأخطاء
// ============================================
bot.on('polling_error', (error) => {
  console.error('خطأ في Polling:', error);
});

// ============================================
// تنظيف الألعاب القديمة كل 5 دقائق
// ============================================
cron.schedule('*/5 * * * *', () => {
  console.log('🧹 تنظيف الألعاب القديمة...');
  gameManager.cleanOldGames();
});

// ============================================
// معالج الإيقاف
// ============================================
process.on('SIGINT', () => {
  console.log('\n👋 إيقاف البوت...');
  db.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 إيقاف البوت...');
  db.close();
  process.exit(0);
});

// ============================================
// للتشغيل على Railway
// ============================================
const PORT = process.env.PORT || 3000;
const express = require('express');
const app = express();

app.get('/', (req, res) => {
  res.send('✅ البوت يعمل بنجاح!');
});

app.listen(PORT, () => {
  console.log(`🌐 الخادم يعمل على المنفذ ${PORT}`);
});

