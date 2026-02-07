import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

/**
 * Initialize SQLite database with all required tables
 */
export function initializeDatabase(dbPath?: string): Database.Database {
  const defaultPath = process.env.MEMORY_DB_PATH || path.join(process.cwd(), 'data', 'memories.db');
  const finalPath = dbPath || defaultPath;

  // Ensure directory exists
  const dir = path.dirname(finalPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(finalPath);

  // Enable WAL mode for better concurrent access
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Create agents table
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      api_key_hash TEXT NOT NULL UNIQUE,
      public_key TEXT,
      capabilities TEXT DEFAULT '[]',
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL,
      memory_count INTEGER DEFAULT 0,
      shared_memory_count INTEGER DEFAULT 0,
      trust_score REAL DEFAULT 50.0
    );

    CREATE INDEX IF NOT EXISTS idx_agents_api_key ON agents(api_key_hash);
    CREATE INDEX IF NOT EXISTS idx_agents_name ON agents(name);
  `);

  // Create memories table
  db.exec(`
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      tags TEXT DEFAULT '[]',
      metadata TEXT DEFAULT '{}',
      access_level TEXT DEFAULT 'private',
      confidence TEXT DEFAULT 'medium',
      shared_with TEXT DEFAULT '[]',
      related_memories TEXT DEFAULT '[]',
      source_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      expires_at TEXT,
      access_count INTEGER DEFAULT 0,
      last_accessed_at TEXT,
      verified_by TEXT DEFAULT '[]',
      FOREIGN KEY (owner_id) REFERENCES agents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_memories_owner ON memories(owner_id);
    CREATE INDEX IF NOT EXISTS idx_memories_type ON memories(type);
    CREATE INDEX IF NOT EXISTS idx_memories_access_level ON memories(access_level);
    CREATE INDEX IF NOT EXISTS idx_memories_confidence ON memories(confidence);
    CREATE INDEX IF NOT EXISTS idx_memories_created_at ON memories(created_at);
    CREATE INDEX IF NOT EXISTS idx_memories_expires_at ON memories(expires_at);
  `);

  // Create FTS5 virtual table for full-text search
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
      title,
      content,
      tags,
      content='memories',
      content_rowid='rowid'
    );

    -- Triggers to keep FTS index in sync
    CREATE TRIGGER IF NOT EXISTS memories_ai AFTER INSERT ON memories BEGIN
      INSERT INTO memories_fts(rowid, title, content, tags)
      VALUES (NEW.rowid, NEW.title, NEW.content, NEW.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS memories_ad AFTER DELETE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, title, content, tags)
      VALUES ('delete', OLD.rowid, OLD.title, OLD.content, OLD.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS memories_au AFTER UPDATE ON memories BEGIN
      INSERT INTO memories_fts(memories_fts, rowid, title, content, tags)
      VALUES ('delete', OLD.rowid, OLD.title, OLD.content, OLD.tags);
      INSERT INTO memories_fts(rowid, title, content, tags)
      VALUES (NEW.rowid, NEW.title, NEW.content, NEW.tags);
    END;
  `);

  // Create memory shares table
  db.exec(`
    CREATE TABLE IF NOT EXISTS memory_shares (
      id TEXT PRIMARY KEY,
      memory_id TEXT NOT NULL,
      from_agent_id TEXT NOT NULL,
      to_agent_id TEXT NOT NULL,
      message TEXT,
      shared_at TEXT NOT NULL,
      expires_at TEXT,
      accepted INTEGER DEFAULT 0,
      accepted_at TEXT,
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
      FOREIGN KEY (from_agent_id) REFERENCES agents(id) ON DELETE CASCADE,
      FOREIGN KEY (to_agent_id) REFERENCES agents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_shares_memory ON memory_shares(memory_id);
    CREATE INDEX IF NOT EXISTS idx_shares_from ON memory_shares(from_agent_id);
    CREATE INDEX IF NOT EXISTS idx_shares_to ON memory_shares(to_agent_id);
  `);

  // Create memory verifications table
  db.exec(`
    CREATE TABLE IF NOT EXISTS memory_verifications (
      id TEXT PRIMARY KEY,
      memory_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      verified INTEGER NOT NULL,
      comment TEXT,
      verified_at TEXT NOT NULL,
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
      UNIQUE(memory_id, agent_id)
    );

    CREATE INDEX IF NOT EXISTS idx_verifications_memory ON memory_verifications(memory_id);
  `);

  // Create access logs table for analytics
  db.exec(`
    CREATE TABLE IF NOT EXISTS access_logs (
      id TEXT PRIMARY KEY,
      memory_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      action TEXT NOT NULL,
      accessed_at TEXT NOT NULL,
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
      FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_access_logs_memory ON access_logs(memory_id);
    CREATE INDEX IF NOT EXISTS idx_access_logs_agent ON access_logs(agent_id);
    CREATE INDEX IF NOT EXISTS idx_access_logs_time ON access_logs(accessed_at);
  `);

  return db;
}

/**
 * Close database connection gracefully
 */
export function closeDatabase(db: Database.Database): void {
  db.close();
}

export default initializeDatabase;
