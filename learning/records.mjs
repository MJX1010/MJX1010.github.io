import { DatabaseSync } from "node:sqlite"

export const parents = ["爸爸", "妈妈", "爸爸妈妈一起"]
export const reactions = ["看过来", "笑了", "伸手探索", "模仿动作", "发声回应", "想休息"]

export function openRecords(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA busy_timeout=3000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS flags (
      item TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('saved','read')),
      at INTEGER NOT NULL,
      PRIMARY KEY (item, type)
    );
    CREATE TABLE IF NOT EXISTS plays (
      token TEXT PRIMARY KEY NOT NULL,
      item TEXT NOT NULL,
      parent TEXT NOT NULL,
      reaction TEXT NOT NULL,
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `)

  const selectFlags = db.prepare("SELECT item, type, at FROM flags ORDER BY at DESC")
  const selectPlays = db.prepare("SELECT * FROM plays ORDER BY at DESC, rowid DESC")
  const selectAge = db.prepare("SELECT value FROM preferences WHERE key='age'")
  const setAge = db.prepare(
    "INSERT INTO preferences VALUES ('age', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
  )
  const insert = db.prepare(
    "INSERT INTO flags (item, type, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
  )
  const remove = db.prepare("DELETE FROM flags WHERE item=? AND type=?")
  const record = db.prepare(
    "INSERT INTO plays (token, item, parent, reaction, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(token) DO NOTHING",
  )
  const undo = db.prepare("DELETE FROM plays WHERE token=? AND item=?")
  return {
    snapshot() {
      const flags = selectFlags.all()
      return {
        age: selectAge.get()?.value ?? "9–11",
        saved: flags.filter((row) => row.type === "saved").map((row) => row.item),
        read: Object.fromEntries(
          flags.filter((row) => row.type === "read").map((row) => [row.item, row.at]),
        ),
        plays: selectPlays.all(),
      }
    },
    setAge(age) {
      setAge.run(age)
    },
    setFlag(item, flag, enabled) {
      if (enabled) insert.run(item, flag, Date.now())
      else remove.run(item, flag)
    },
    // 一次陪玩对应一个客户端生成的编号。网络重试沿用原编号，多人操作时按编号撤销。
    play({ token, item, parent, reaction }) {
      record.run(token, item, parent, reaction, Date.now())
    },
    undo(token, item) {
      undo.run(token, item)
    },
    close() {
      db.close()
    },
  }
}
