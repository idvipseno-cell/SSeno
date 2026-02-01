const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
  constructor() {
    this.db = new sqlite3.Database(process.env.DATABASE_PATH || './database.db', (err) => {
      if (err) {
        console.error('❌ خطأ في الاتصال بقاعدة البيانات:', err);
      } else {
        console.log('✅ تم الاتصال بقاعدة البيانات بنجاح');
        this.init();
      }
    });
  }

  init() {
    this.db.serialize(() => {
      // جدول المستخدمين
      this.db.run(`
        CREATE TABLE IF NOT EXISTS users (
          user_id INTEGER PRIMARY KEY,
          username TEXT,
          first_name TEXT,
          joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          is_subscribed INTEGER DEFAULT 0,
          is_blocked INTEGER DEFAULT 0,
          games_played INTEGER DEFAULT 0,
          games_won INTEGER DEFAULT 0,
          total_score INTEGER DEFAULT 0
        )
      `);

      // جدول الألعاب النشطة
      this.db.run(`
        CREATE TABLE IF NOT EXISTS active_games (
          game_id TEXT PRIMARY KEY,
          game_type TEXT NOT NULL,
          chat_id INTEGER NOT NULL,
          created_by INTEGER NOT NULL,
          players TEXT,
          game_data TEXT,
          status TEXT DEFAULT 'waiting',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // جدول الإحصائيات
      this.db.run(`
        CREATE TABLE IF NOT EXISTS statistics (
          stat_id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          game_type TEXT,
          result TEXT,
          score INTEGER,
          played_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // جدول الأسئلة
      this.db.run(`
        CREATE TABLE IF NOT EXISTS quiz_questions (
          question_id INTEGER PRIMARY KEY AUTOINCREMENT,
          question TEXT NOT NULL,
          option1 TEXT NOT NULL,
          option2 TEXT NOT NULL,
          option3 TEXT NOT NULL,
          correct_answer INTEGER NOT NULL,
          category TEXT DEFAULT 'general'
        )
      `);

      // إضافة أسئلة افتراضية
      this.addDefaultQuestions();
    });
  }

  addDefaultQuestions() {
    const questions = [
      {
        question: 'ما هي عاصمة العراق؟',
        options: ['بغداد', 'البصرة', 'أربيل'],
        correct: 1
      },
      {
        question: 'كم عدد أيام السنة؟',
        options: ['360', '365', '370'],
        correct: 2
      },
      {
        question: 'ما هو أكبر كوكب في المجموعة الشمسية؟',
        options: ['الأرض', 'المشتري', 'زحل'],
        correct: 2
      },
      {
        question: 'من هو مخترع الهاتف؟',
        options: ['توماس إديسون', 'ألكسندر غراهام بيل', 'نيكولا تيسلا'],
        correct: 2
      },
      {
        question: 'كم عدد قارات العالم؟',
        options: ['5', '7', '6'],
        correct: 2
      }
    ];

    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO quiz_questions 
      (question, option1, option2, option3, correct_answer) 
      VALUES (?, ?, ?, ?, ?)
    `);

    questions.forEach(q => {
      stmt.run(q.question, q.options[0], q.options[1], q.options[2], q.correct);
    });

    stmt.finalize();
  }

  // إضافة مستخدم جديد
  addUser(userId, username, firstName) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT OR IGNORE INTO users (user_id, username, first_name) VALUES (?, ?, ?)`,
        [userId, username, firstName],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // تحديث حالة الاشتراك
  updateSubscription(userId, isSubscribed) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `UPDATE users SET is_subscribed = ? WHERE user_id = ?`,
        [isSubscribed ? 1 : 0, userId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // تحديث حالة الحظر
  updateBlockStatus(userId, isBlocked) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `UPDATE users SET is_blocked = ? WHERE user_id = ?`,
        [isBlocked ? 1 : 0, userId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // الحصول على معلومات مستخدم
  getUser(userId) {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT * FROM users WHERE user_id = ?`,
        [userId],
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  // حفظ لعبة جديدة
  saveGame(gameId, gameType, chatId, createdBy, players, gameData) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT OR REPLACE INTO active_games 
        (game_id, game_type, chat_id, created_by, players, game_data, status) 
        VALUES (?, ?, ?, ?, ?, ?, 'active')`,
        [gameId, gameType, chatId, createdBy, JSON.stringify(players), JSON.stringify(gameData)],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // الحصول على لعبة نشطة
  getGame(gameId) {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT * FROM active_games WHERE game_id = ? AND status = 'active'`,
        [gameId],
        (err, row) => {
          if (err) reject(err);
          else {
            if (row) {
              row.players = JSON.parse(row.players);
              row.game_data = JSON.parse(row.game_data);
            }
            resolve(row);
          }
        }
      );
    });
  }

  // حذف لعبة
  deleteGame(gameId) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `DELETE FROM active_games WHERE game_id = ?`,
        [gameId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // حفظ إحصائيات
  saveStatistics(userId, gameType, result, score) {
    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT INTO statistics (user_id, game_type, result, score) VALUES (?, ?, ?, ?)`,
        [userId, gameType, result, score],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  }

  // تحديث إحصائيات المستخدم
  updateUserStats(userId, won) {
    return new Promise((resolve, reject) => {
      const sql = won 
        ? `UPDATE users SET games_played = games_played + 1, games_won = games_won + 1 WHERE user_id = ?`
        : `UPDATE users SET games_played = games_played + 1 WHERE user_id = ?`;
      
      this.db.run(sql, [userId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  // الحصول على إحصائيات عامة
  getGeneralStats() {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT 
          (SELECT COUNT(*) FROM users) as total_users,
          (SELECT COUNT(*) FROM users WHERE is_subscribed = 1) as subscribed_users,
          (SELECT COUNT(*) FROM users WHERE is_blocked = 1) as blocked_users,
          (SELECT COUNT(*) FROM statistics) as total_games,
          (SELECT COUNT(DISTINCT user_id) FROM statistics WHERE date(played_at) = date('now')) as active_today
        `,
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows[0]);
        }
      );
    });
  }

  // الحصول على أفضل اللاعبين
  getTopPlayers(limit = 10) {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT user_id, username, first_name, games_won, games_played, total_score 
        FROM users 
        WHERE games_played > 0 
        ORDER BY games_won DESC, total_score DESC 
        LIMIT ?`,
        [limit],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  // الحصول على سؤال عشوائي
  getRandomQuestion() {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT * FROM quiz_questions ORDER BY RANDOM() LIMIT 1`,
        (err, row) => {
          if (err) reject(err);
          else resolve(row);
        }
      );
    });
  }

  // الحصول على جميع المستخدمين
  getAllUsers() {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT user_id FROM users WHERE is_blocked = 0`,
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  }

  close() {
    this.db.close();
  }
}

module.exports = Database;
