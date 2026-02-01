const crypto = require('crypto');

class GameManager {
  constructor(db) {
    this.db = db;
    this.activeGames = new Map();
    this.maxPlayers = parseInt(process.env.MAX_PLAYERS_PER_GAME) || 100;
  }

  // إنشاء معرف فريد للعبة
  generateGameId(chatId, gameType) {
    return `${gameType}_${chatId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }

  // إنشاء لعبة روليت
  createRouletteGame(chatId, creatorId, creatorName) {
    const gameId = this.generateGameId(chatId, 'roulette');
    const game = {
      id: gameId,
      type: 'roulette',
      chatId: chatId,
      creator: creatorId,
      players: [{ id: creatorId, name: creatorName }],
      bets: new Map(),
      status: 'waiting',
      createdAt: Date.now()
    };

    this.activeGames.set(gameId, game);
    return game;
  }

  // إنشاء لعبة XO
  createXOGame(chatId, creatorId, creatorName) {
    const gameId = this.generateGameId(chatId, 'xo');
    const game = {
      id: gameId,
      type: 'xo',
      chatId: chatId,
      creator: creatorId,
      players: [{ id: creatorId, name: creatorName, symbol: 'X' }],
      board: Array(9).fill(null),
      currentTurn: 0,
      status: 'waiting',
      createdAt: Date.now()
    };

    this.activeGames.set(gameId, game);
    return game;
  }

  // إنشاء لعبة حجرة ورقة مقص
  createRPSGame(chatId, creatorId, creatorName) {
    const gameId = this.generateGameId(chatId, 'rps');
    const game = {
      id: gameId,
      type: 'rps',
      chatId: chatId,
      creator: creatorId,
      players: [{ id: creatorId, name: creatorName, choice: null }],
      status: 'waiting',
      createdAt: Date.now()
    };

    this.activeGames.set(gameId, game);
    return game;
  }

  // إنشاء لعبة أسئلة
  async createQuizGame(chatId, creatorId, creatorName) {
    const gameId = this.generateGameId(chatId, 'quiz');
    const question = await this.db.getRandomQuestion();
    
    const game = {
      id: gameId,
      type: 'quiz',
      chatId: chatId,
      creator: creatorId,
      players: [],
      question: question,
      answers: new Map(),
      status: 'active',
      createdAt: Date.now()
    };

    this.activeGames.set(gameId, game);
    return game;
  }

  // إضافة لاعب للعبة
  addPlayer(gameId, playerId, playerName) {
    const game = this.activeGames.get(gameId);
    if (!game) return { success: false, message: 'اللعبة غير موجودة' };
    
    if (game.players.length >= this.maxPlayers) {
      return { success: false, message: 'اللعبة ممتلئة' };
    }

    // التحقق من وجود اللاعب
    if (game.players.some(p => p.id === playerId)) {
      return { success: false, message: 'أنت مشترك بالفعل' };
    }

    // إضافة اللاعب حسب نوع اللعبة
    if (game.type === 'xo') {
      if (game.players.length >= 2) {
        return { success: false, message: 'اللعبة ممتلئة (لاعبين فقط)' };
      }
      game.players.push({ id: playerId, name: playerName, symbol: 'O' });
      game.status = 'active';
    } else {
      game.players.push({ id: playerId, name: playerName });
    }

    return { success: true, game: game };
  }

  // لعب روليت
  playRoulette(gameId, playerId, betNumber) {
    const game = this.activeGames.get(gameId);
    if (!game || game.type !== 'roulette') return null;

    const player = game.players.find(p => p.id === playerId);
    if (!player) return null;

    game.bets.set(playerId, betNumber);

    // إذا راهن جميع اللاعبين، نبدأ اللعبة
    if (game.bets.size === game.players.length) {
      const winningNumber = Math.floor(Math.random() * 37); // 0-36
      const winners = [];

      game.players.forEach(player => {
        const bet = game.bets.get(player.id);
        if (bet === winningNumber) {
          winners.push(player);
        }
      });

      return { winningNumber, winners, game };
    }

    return null;
  }

  // لعب XO
  playXO(gameId, playerId, position) {
    const game = this.activeGames.get(gameId);
    if (!game || game.type !== 'xo' || game.status !== 'active') return null;

    const currentPlayer = game.players[game.currentTurn];
    if (currentPlayer.id !== playerId) {
      return { error: 'ليس دورك' };
    }

    if (game.board[position] !== null) {
      return { error: 'المربع محجوز' };
    }

    game.board[position] = currentPlayer.symbol;
    
    // التحقق من الفوز
    const winner = this.checkXOWinner(game.board);
    if (winner) {
      game.status = 'finished';
      return { winner: currentPlayer, game, board: game.board };
    }

    // التحقق من التعادل
    if (!game.board.includes(null)) {
      game.status = 'finished';
      return { draw: true, game, board: game.board };
    }

    // تبديل الدور
    game.currentTurn = (game.currentTurn + 1) % 2;
    return { game, board: game.board, nextPlayer: game.players[game.currentTurn] };
  }

  // التحقق من الفوز في XO
  checkXOWinner(board) {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8], // صفوف
      [0, 3, 6], [1, 4, 7], [2, 5, 8], // أعمدة
      [0, 4, 8], [2, 4, 6] // أقطار
    ];

    for (let line of lines) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    return null;
  }

  // لعب حجرة ورقة مقص
  playRPS(gameId, playerId, choice) {
    const game = this.activeGames.get(gameId);
    if (!game || game.type !== 'rps') return null;

    const player = game.players.find(p => p.id === playerId);
    if (!player) return null;

    player.choice = choice;

    // إذا اختار جميع اللاعبين
    const allChosen = game.players.every(p => p.choice !== null);
    if (allChosen && game.players.length >= 2) {
      const results = this.determineRPSWinner(game.players);
      game.status = 'finished';
      return { results, game };
    }

    return null;
  }

  // تحديد الفائز في حجرة ورقة مقص
  determineRPSWinner(players) {
    const choices = players.map(p => p.choice);
    const uniqueChoices = [...new Set(choices)];

    // إذا كانت جميع الاختيارات متشابهة = تعادل
    if (uniqueChoices.length === 1 || uniqueChoices.length === 3) {
      return { draw: true, players };
    }

    // تحديد الفائزين
    const winners = [];
    const rules = {
      'rock': 'scissors',
      'paper': 'rock',
      'scissors': 'paper'
    };

    players.forEach(player => {
      const beats = rules[player.choice];
      const isWinner = players.every(p => 
        p.id === player.id || p.choice === beats
      );
      if (isWinner) {
        winners.push(player);
      }
    });

    return { winners, players };
  }

  // الإجابة على سؤال
  answerQuiz(gameId, playerId, playerName, answer) {
    const game = this.activeGames.get(gameId);
    if (!game || game.type !== 'quiz') return null;

    // تسجيل الإجابة
    game.answers.set(playerId, { answer, name: playerName, time: Date.now() });

    return game;
  }

  // إنهاء لعبة الأسئلة
  finishQuiz(gameId) {
    const game = this.activeGames.get(gameId);
    if (!game || game.type !== 'quiz') return null;

    const correctAnswer = game.question.correct_answer;
    const winners = [];

    game.answers.forEach((data, playerId) => {
      if (data.answer === correctAnswer) {
        winners.push({ id: playerId, name: data.name, time: data.time });
      }
    });

    // ترتيب الفائزين حسب السرعة
    winners.sort((a, b) => a.time - b.time);

    game.status = 'finished';
    return { winners, correctAnswer, game };
  }

  // الحصول على لعبة
  getGame(gameId) {
    return this.activeGames.get(gameId);
  }

  // حذف لعبة
  deleteGame(gameId) {
    this.activeGames.delete(gameId);
  }

  // تنظيف الألعاب القديمة
  cleanOldGames() {
    const timeout = parseInt(process.env.GAME_TIMEOUT) || 300000; // 5 دقائق
    const now = Date.now();

    this.activeGames.forEach((game, gameId) => {
      if (now - game.createdAt > timeout) {
        this.activeGames.delete(gameId);
      }
    });
  }
}

module.exports = GameManager;
