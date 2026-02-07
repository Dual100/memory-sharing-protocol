import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcrypt';
import { Agent, RegisterAgentInput } from '../types';

const SALT_ROUNDS = 12;

export class AgentStore {
  private db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  /**
   * Register a new agent
   */
  async register(input: RegisterAgentInput): Promise<{ agent: Agent; apiKey: string }> {
    const id = uuidv4();
    const apiKey = `msp_${uuidv4().replace(/-/g, '')}`;
    const apiKeyHash = await bcrypt.hash(apiKey, SALT_ROUNDS);
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO agents (
        id, name, description, api_key_hash, public_key,
        capabilities, metadata, created_at, last_active_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.name,
      input.description || null,
      apiKeyHash,
      input.publicKey || null,
      JSON.stringify(input.capabilities || []),
      JSON.stringify(input.metadata || {}),
      now,
      now
    );

    const agent = this.getById(id)!;

    return { agent, apiKey };
  }

  /**
   * Get agent by ID
   */
  getById(id: string): Agent | null {
    const row = this.db.prepare(`
      SELECT * FROM agents WHERE id = ?
    `).get(id) as any;

    if (!row) return null;

    return this.rowToAgent(row);
  }

  /**
   * Get agent by API key (for authentication)
   */
  async getByApiKey(apiKey: string): Promise<Agent | null> {
    // Get all agents and check API key hash
    const rows = this.db.prepare(`
      SELECT * FROM agents
    `).all() as any[];

    for (const row of rows) {
      const match = await bcrypt.compare(apiKey, row.api_key_hash);
      if (match) {
        // Update last active
        this.db.prepare(`
          UPDATE agents SET last_active_at = ? WHERE id = ?
        `).run(new Date().toISOString(), row.id);

        return this.rowToAgent(row);
      }
    }

    return null;
  }

  /**
   * Update agent
   */
  update(id: string, input: Partial<RegisterAgentInput>): Agent | null {
    const existing = this.getById(id);
    if (!existing) return null;

    const updates: string[] = [];
    const values: any[] = [];

    if (input.name !== undefined) {
      updates.push('name = ?');
      values.push(input.name);
    }
    if (input.description !== undefined) {
      updates.push('description = ?');
      values.push(input.description);
    }
    if (input.publicKey !== undefined) {
      updates.push('public_key = ?');
      values.push(input.publicKey);
    }
    if (input.capabilities !== undefined) {
      updates.push('capabilities = ?');
      values.push(JSON.stringify(input.capabilities));
    }
    if (input.metadata !== undefined) {
      updates.push('metadata = ?');
      values.push(JSON.stringify(input.metadata));
    }

    if (updates.length === 0) return existing;

    updates.push('last_active_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    this.db.prepare(`
      UPDATE agents SET ${updates.join(', ')} WHERE id = ?
    `).run(...values);

    return this.getById(id);
  }

  /**
   * Regenerate API key for an agent
   */
  async regenerateApiKey(id: string): Promise<string | null> {
    const existing = this.getById(id);
    if (!existing) return null;

    const apiKey = `msp_${uuidv4().replace(/-/g, '')}`;
    const apiKeyHash = await bcrypt.hash(apiKey, SALT_ROUNDS);

    this.db.prepare(`
      UPDATE agents SET api_key_hash = ?, last_active_at = ?
      WHERE id = ?
    `).run(apiKeyHash, new Date().toISOString(), id);

    return apiKey;
  }

  /**
   * Delete agent
   */
  delete(id: string): boolean {
    const result = this.db.prepare(`
      DELETE FROM agents WHERE id = ?
    `).run(id);

    return result.changes > 0;
  }

  /**
   * List agents (for discovery)
   */
  list(options: { limit?: number; offset?: number; search?: string } = {}): { agents: Agent[]; total: number } {
    const { limit = 20, offset = 0, search } = options;

    let whereClause = '';
    const params: any[] = [];

    if (search) {
      whereClause = `WHERE name LIKE ? OR description LIKE ?`;
      params.push(`%${search}%`, `%${search}%`);
    }

    const countResult = this.db.prepare(`
      SELECT COUNT(*) as total FROM agents ${whereClause}
    `).get(...params) as { total: number };

    const rows = this.db.prepare(`
      SELECT * FROM agents ${whereClause}
      ORDER BY trust_score DESC, created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset) as any[];

    return {
      agents: rows.map(row => this.rowToAgent(row)),
      total: countResult.total
    };
  }

  /**
   * Get agent public info (for sharing)
   */
  getPublicInfo(id: string): Omit<Agent, 'apiKey'> | null {
    const agent = this.getById(id);
    if (!agent) return null;

    // Remove sensitive info
    const { apiKey, ...publicInfo } = agent;
    return publicInfo;
  }

  /**
   * Update trust score
   */
  updateTrustScore(id: string, delta: number): void {
    this.db.prepare(`
      UPDATE agents SET trust_score = MAX(0, MIN(100, trust_score + ?))
      WHERE id = ?
    `).run(delta, id);
  }

  // Private helper methods

  private rowToAgent(row: any): Agent {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      apiKey: '[HIDDEN]', // Never expose the hash
      publicKey: row.public_key,
      capabilities: JSON.parse(row.capabilities || '[]'),
      metadata: JSON.parse(row.metadata || '{}'),
      createdAt: row.created_at,
      lastActiveAt: row.last_active_at,
      memoryCount: row.memory_count || 0,
      sharedMemoryCount: row.shared_memory_count || 0,
      trustScore: row.trust_score || 50
    };
  }
}

export default AgentStore;
