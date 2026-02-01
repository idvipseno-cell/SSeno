// أزرار القائمة الرئيسية
const mainMenuKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [
        { text: '🎮 الألعاب', callback_data: 'games_menu' },
        { text: '📊 إحصائياتي', callback_data: 'my_stats' }
      ],
      [
        { text: '🏆 المتصدرين', callback_data: 'leaderboard' },
        { text: 'ℹ️ المساعدة', callback_data: 'help' }
      ],
      [
        { text: '👨‍💻 المطور', url: 'https://t.me/idseno' },
        { text: '📢 القناة', url: 'https://t.me/senovip' }
      ]
    ]
  }
};

// قائمة الألعاب
const gamesMenuKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [
        { text: '🎰 روليت', callback_data: 'game_roulette' },
        { text: '⭕️ XO', callback_data: 'game_xo' }
      ],
      [
        { text: '✊ حجرة ورقة مقص', callback_data: 'game_rps' },
        { text: '❓ أسئلة', callback_data: 'game_quiz' }
      ],
      [
        { text: '🔙 رجوع', callback_data: 'main_menu' }
      ]
    ]
  }
};

// أدوات المطور
const developerMenuKeyboard = {
  reply_markup: {
    inline_keyboard: [
      [
        { text: '📊 الإحصائيات', callback_data: 'dev_stats' },
        { text: '📢 إرسال رسالة', callback_data: 'dev_broadcast' }
      ],
      [
        { text: '👥 المستخدمين', callback_data: 'dev_users' },
        { text: '🔧 الإعدادات', callback_data: 'dev_settings' }
      ],
      [
        { text: '🔙 رجوع', callback_data: 'main_menu' }
      ]
    ]
  }
};

// لوحة الروليت (اختيار رقم)
function createRouletteKeyboard() {
  const keyboard = [];
  const numbers = Array.from({ length: 37 }, (_, i) => i); // 0-36
  
  for (let i = 0; i < numbers.length; i += 6) {
    const row = numbers.slice(i, i + 6).map(num => ({
      text: num.toString(),
      callback_data: `roulette_bet_${num}`
    }));
    keyboard.push(row);
  }
  
  keyboard.push([
    { text: '❌ إلغاء', callback_data: 'cancel_game' }
  ]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

// لوحة XO
function createXOBoard(board, gameId) {
  const keyboard = [];
  
  for (let i = 0; i < 9; i += 3) {
    const row = [];
    for (let j = 0; j < 3; j++) {
      const pos = i + j;
      const symbol = board[pos] === 'X' ? '❌' : board[pos] === 'O' ? '⭕️' : '⬜️';
      row.push({
        text: symbol,
        callback_data: `xo_move_${gameId}_${pos}`
      });
    }
    keyboard.push(row);
  }

  keyboard.push([
    { text: '❌ إنهاء اللعبة', callback_data: `end_game_${gameId}` }
  ]);

  return { reply_markup: { inline_keyboard: keyboard } };
}

// لوحة حجرة ورقة مقص
function createRPSKeyboard(gameId) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🪨 حجرة', callback_data: `rps_choice_${gameId}_rock` },
          { text: '📄 ورقة', callback_data: `rps_choice_${gameId}_paper` },
          { text: '✂️ مقص', callback_data: `rps_choice_${gameId}_scissors` }
        ],
        [
          { text: '❌ إلغاء', callback_data: `cancel_game_${gameId}` }
        ]
      ]
    }
  };
}

// لوحة الأسئلة
function createQuizKeyboard(gameId, options) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: `1️⃣ ${options[0]}`, callback_data: `quiz_answer_${gameId}_1` }
        ],
        [
          { text: `2️⃣ ${options[1]}`, callback_data: `quiz_answer_${gameId}_2` }
        ],
        [
          { text: `3️⃣ ${options[2]}`, callback_data: `quiz_answer_${gameId}_3` }
        ]
      ]
    }
  };
}

// زر الانضمام للعبة
function joinGameKeyboard(gameId) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ انضم للعبة', callback_data: `join_game_${gameId}` }
        ],
        [
          { text: '▶️ ابدأ اللعبة', callback_data: `start_game_${gameId}` },
          { text: '❌ إلغاء', callback_data: `cancel_game_${gameId}` }
        ]
      ]
    }
  };
}

// زر الاشتراك الإجباري
function forceSubscribeKeyboard(channelUsername) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '📢 اشترك في القناة', url: `https://t.me/${channelUsername.replace('@', '')}` }
        ],
        [
          { text: '✅ تحقق من الاشتراك', callback_data: 'check_subscription' }
        ]
      ]
    }
  };
}

// زر رجوع بسيط
const backButton = {
  reply_markup: {
    inline_keyboard: [
      [{ text: '🔙 رجوع', callback_data: 'main_menu' }]
    ]
  }
};

// تصدير الأزرار
module.exports = {
  mainMenuKeyboard,
  gamesMenuKeyboard,
  developerMenuKeyboard,
  createRouletteKeyboard,
  createXOBoard,
  createRPSKeyboard,
  createQuizKeyboard,
  joinGameKeyboard,
  forceSubscribeKeyboard,
  backButton
};
