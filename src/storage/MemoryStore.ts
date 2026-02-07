import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';
import {
  Memory,
  MemoryType,
  AccessLevel,
  ConfidenceLevel,
  CreateMemoryInput,
  UpdateMemoryInput,
  SearchMemoriesInput,
  MemoryStats,
  MemoryShare,
  ShareMemoryInput
} from '../types';

export class MemoryStore {
  private db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  /**
   * Create a new memory
   */
  create(ownerId: string, input: CreateMemoryInput): Memory {
    const id = uuidv4();
    const now = new Date().toISOString();

    const stmt = this.db.prepare(`
      INSERT INTO memories (
        id, owner_id, type, title, content, tags, metadata,
        access_level, confidence, shared_with, related_memories,
        source_url, created_at, updated_at, expires_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      )
    `);

    stmt.run(
      id,
      ownerId,
      input.type,
      input.title,
      input.content,
      JSON.stringify(input.tags || []),
      JSON.stringify(input.metadata || {}),
      input.accessLevel || AccessLevel.PRIVATE,
      input.confidence || ConfidenceLevel.MEDIUM,
      JSON.stringify(input.sharedWith || []),
      JSON.stringify(input.relatedMemories || []),
      input.sourceUrl || null,
      now,
      now,
      input.expiresAt || null
    );

    // Update agent memory count
    this.db.prepare(`
      UPDATE agents SET memory_count = memory_count + 1, last_active_at = ?
      WHERE id = ?
    `).run(now, ownerId);

    return this.getById(id, ownerId)!;
  }

  /**
   * Get memory by ID (with access control)
   */
  getById(id: string, requestingAgentId: string): Memory | null {
    const row = this.db.prepare(`
      SELECT * FROM memories WHERE id = ?
    `).get(id) as any;

    if (!row) return null;

    const memory = this.rowToMemory(row);

    // Check access
    if (!this.canAccess(memory, requestingAgentId)) {
      return null;
    }

    // Update access count
    this.db.prepare(`
      UPDATE memories SET access_count = access_count + 1, last_accessed_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), id);

    // Log access
    this.logAccess(id, requestingAgentId, 'read');

    return memory;
  }

  /**
   * Update a memory
   */
  update(id: string, ownerId: string, input: UpdateMemoryInput): Memory | null {
    const existing = this.db.prepare(`
      SELECT * FROM memories WHERE id = ? AND owner_id = ?
    `).get(id, ownerId) as any;

    if (!existing) return null;

    const now = new Date().toISOString();
    const updates: string[] = [];
    const values: any[] = [];

    if (input.type !== undefined) {
      updates.push('type = ?');
      values.push(input.type);
    }
    if (input.title !== undefined) {
      updates.push('title = ?');
      values.push(input.title);
    }
    if (input.content !== undefined) {
      updates.push('content = ?');
      values.push(input.content);
    }
    if (input.tags !== undefined) {
      updates.push('tags = ?');
      values.push(JSON.stringify(input.tags));
    }
    if (input.metadata !== undefined) {
      updates.push('metadata = ?');
      values.push(JSON.stringify(input.metadata));
    }
    if (input.accessLevel !== undefined) {
      updates.push('access_level = ?');
      values.push(input.accessLevel);
    }
    if (input.confidence !== undefined) {
      updates.push('confidence = ?');
      values.push(input.confidence);
    }
    if (input.sharedWith !== undefined) {
      updates.push('shared_with = ?');
      values.push(JSON.stringify(input.sharedWith));
    }
    if (input.relatedMemories !== undefined) {
      updates.push('related_memories = ?');
      values.push(JSON.stringify(input.relatedMemories));
    }
    if (input.sourceUrl !== undefined) {
      updates.push('source_url = ?');
      values.push(input.sourceUrl);
    }
    if (input.expiresAt !== undefined) {
      updates.push('expires_at = ?');
      values.push(input.expiresAt);
    }

    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);
    values.push(ownerId);

    this.db.prepare(`
      UPDATE memories SET ${updates.join(', ')}
      WHERE id = ? AND owner_id = ?
    `).run(...values);

    return this.getById(id, ownerId);
  }

  /**
   * Delete a memory
   */
  delete(id: string, ownerId: string): boolean {
    const result = this.db.prepare(`
      DELETE FROM memories WHERE id = ? AND owner_id = ?
    `).run(id, ownerId);

    if (result.changes > 0) {
      // Update agent memory count
      this.db.prepare(`
        UPDATE agents SET memory_count = memory_count - 1
        WHERE id = ?
      `).run(ownerId);
      return true;
    }

    return false;
  }

  /**
   * Search memories with full-text search and filters
   */
  search(requestingAgentId: string, input: SearchMemoriesInput): { memories: Memory[]; total: number } {
    let baseQuery = `FROM memories m`;
    const conditions: string[] = [];
    const params: any[] = [];

    // Full-text search
    if (input.query) {
      baseQuery = `FROM memories m
        JOIN memories_fts fts ON m.rowid = fts.rowid`;
      conditions.push(`memories_fts MATCH ?`);
      // Escape special FTS5 characters and create a proper query
      const escapedQuery = input.query.replace(/['"]/g, '');
      params.push(`"${escapedQuery}"`);
    }

    // Access control: show memories that the agent can access
    const accessConditions: string[] = [];
    accessConditions.push(`m.owner_id = ?`);
    params.push(requestingAgentId);

    if (input.includeShared) {
      accessConditions.push(`(m.shared_with LIKE ? AND m.access_level = 'shared')`);
      params.push(`%${requestingAgentId}%`);
    }

    if (input.includePublic) {
      accessConditions.push(`m.access_level = 'public'`);
    }

    conditions.push(`(${accessConditions.join(' OR ')})`);

    // Filter by type
    if (input.types && input.types.length > 0) {
      conditions.push(`m.type IN (${input.types.map(() => '?').join(', ')})`);
      params.push(...input.types);
    }

    // Filter by tags
    if (input.tags && input.tags.length > 0) {
      const tagConditions = input.tags.map(() => `m.tags LIKE ?`);
      conditions.push(`(${tagConditions.join(' OR ')})`);
      params.push(...input.tags.map(t => `%"${t}"%`));
    }

    // Filter by access level
    if (input.accessLevel) {
      conditions.push(`m.access_level = ?`);
      params.push(input.accessLevel);
    }

    // Filter by confidence
    if (input.confidence) {
      conditions.push(`m.confidence = ?`);
      params.push(input.confidence);
    }

    // Filter by owner
    if (input.ownerId) {
      conditions.push(`m.owner_id = ?`);
      params.push(input.ownerId);
    }

    // Filter by date range
    if (input.fromDate) {
      conditions.push(`m.created_at >= ?`);
      params.push(input.fromDate);
    }
    if (input.toDate) {
      conditions.push(`m.created_at <= ?`);
      params.push(input.toDate);
    }

    // Exclude expired memories
    conditions.push(`(m.expires_at IS NULL OR m.expires_at > datetime('now'))`);

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `SELECT COUNT(*) as total ${baseQuery} ${whereClause}`;
    const totalResult = this.db.prepare(countQuery).get(...params) as { total: number };

    // Get paginated results
    const selectQuery = `
      SELECT m.* ${baseQuery} ${whereClause}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `;
    params.push(input.limit || 20, input.offset || 0);

    const rows = this.db.prepare(selectQuery).all(...params) as any[];

    return {
      memories: rows.map(row => this.rowToMemory(row)),
      total: totalResult.total
    };
  }

  /**
   * Share a memory with other agents
   */
  shareMemory(fromAgentId: string, input: ShareMemoryInput): MemoryShare[] {
    // Verify ownership
    const memory = this.db.prepare(`
      SELECT * FROM memories WHERE id = ? AND owner_id = ?
    `).get(input.memoryId, fromAgentId) as any;

    if (!memory) {
      throw new Error('Memory not found or access denied');
    }

    const shares: MemoryShare[] = [];
    const now = new Date().toISOString();

    for (const targetAgentId of input.targetAgentIds) {
      // Check if target agent exists
      const targetAgent = this.db.prepare(`
        SELECT id FROM agents WHERE id = ?
      `).get(targetAgentId);

      if (!targetAgent) continue;

      const shareId = uuidv4();

      this.db.prepare(`
        INSERT INTO memory_shares (
          id, memory_id, from_agent_id, to_agent_id, message,
          shared_at, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        shareId,
        input.memoryId,
        fromAgentId,
        targetAgentId,
        input.message || null,
        now,
        input.expiresAt || null
      );

      // Update shared_with array in memory
      const currentSharedWith = JSON.parse(memory.shared_with || '[]');
      if (!currentSharedWith.includes(targetAgentId)) {
        currentSharedWith.push(targetAgentId);
        this.db.prepare(`
          UPDATE memories SET shared_with = ?, access_level = ?
          WHERE id = ?
        `).run(
          JSON.stringify(currentSharedWith),
          input.accessLevel || AccessLevel.SHARED,
          input.memoryId
        );
      }

      shares.push({
        id: shareId,
        memoryId: input.memoryId,
        fromAgentId,
        toAgentId: targetAgentId,
        message: input.message,
        sharedAt: now,
        expiresAt: input.expiresAt,
        accepted: false
      });
    }

    // Update shared memory count for owner
    this.db.prepare(`
      UPDATE agents SET shared_memory_count = shared_memory_count + 1
      WHERE id = ?
    `).run(fromAgentId);

    return shares;
  }

  /**
   * Accept a shared memory
   */
  acceptShare(shareId: string, agentId: string): boolean {
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      UPDATE memory_shares
      SET accepted = 1, accepted_at = ?
      WHERE id = ? AND to_agent_id = ?
    `).run(now, shareId, agentId);

    return result.changes > 0;
  }

  /**
   * Get pending shares for an agent
   */
  getPendingShares(agentId: string): MemoryShare[] {
    const rows = this.db.prepare(`
      SELECT * FROM memory_shares
      WHERE to_agent_id = ? AND accepted = 0
      AND (expires_at IS NULL OR expires_at > datetime('now'))
      ORDER BY shared_at DESC
    `).all(agentId) as any[];

    return rows.map(row => ({
      id: row.id,
      memoryId: row.memory_id,
      fromAgentId: row.from_agent_id,
      toAgentId: row.to_agent_id,
      message: row.message,
      sharedAt: row.shared_at,
      expiresAt: row.expires_at,
      accepted: !!row.accepted,
      acceptedAt: row.accepted_at
    }));
  }

  /**
   * Verify a memory
   */
  verifyMemory(memoryId: string, agentId: string, verified: boolean, comment?: string): boolean {
    const now = new Date().toISOString();

    // Check if memory exists and is accessible
    const memory = this.db.prepare(`
      SELECT * FROM memories WHERE id = ?
    `).get(memoryId) as any;

    if (!memory) return false;

    // Can't verify own memories
    if (memory.owner_id === agentId) return false;

    // Must have access to verify
    const memoryObj = this.rowToMemory(memory);
    if (!this.canAccess(memoryObj, agentId)) return false;

    // Insert or update verification
    this.db.prepare(`
      INSERT INTO memory_verifications (id, memory_id, agent_id, verified, comment, verified_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(memory_id, agent_id) DO UPDATE SET
        verified = excluded.verified,
        comment = excluded.comment,
        verified_at = excluded.verified_at
    `).run(uuidv4(), memoryId, agentId, verified ? 1 : 0, comment || null, now);

    // Update verified_by array and confidence
    const verifications = this.db.prepare(`
      SELECT agent_id FROM memory_verifications
      WHERE memory_id = ? AND verified = 1
    `).all(memoryId) as { agent_id: string }[];

    const verifiedBy = verifications.map(v => v.agent_id);

    // Upgrade confidence if enough verifications
    let newConfidence = memory.confidence;
    if (verifiedBy.length >= 3) {
      newConfidence = ConfidenceLevel.VERIFIED;
    } else if (verifiedBy.length >= 2 && memory.confidence === ConfidenceLevel.LOW) {
      newConfidence = ConfidenceLevel.MEDIUM;
    } else if (verifiedBy.length >= 1 && memory.confidence === ConfidenceLevel.LOW) {
      newConfidence = ConfidenceLevel.MEDIUM;
    }

    this.db.prepare(`
      UPDATE memories SET verified_by = ?, confidence = ?
      WHERE id = ?
    `).run(JSON.stringify(verifiedBy), newConfidence, memoryId);

    // Update trust score for the memory owner
    this.updateTrustScore(memory.owner_id);

    return true;
  }

  /**
   * Get memory statistics for an agent
   */
  getStats(agentId: string): MemoryStats {
    const ownMemories = this.db.prepare(`
      SELECT
        type,
        access_level,
        confidence,
        COUNT(*) as count
      FROM memories
      WHERE owner_id = ?
      GROUP BY type, access_level, confidence
    `).all(agentId) as any[];

    const stats: MemoryStats = {
      totalMemories: 0,
      byType: {
        [MemoryType.FACT]: 0,
        [MemoryType.LEARNING]: 0,
        [MemoryType.EXPERIENCE]: 0,
        [MemoryType.SKILL]: 0
      },
      byAccessLevel: {
        [AccessLevel.PRIVATE]: 0,
        [AccessLevel.SHARED]: 0,
        [AccessLevel.PUBLIC]: 0
      },
      byConfidence: {
        [ConfidenceLevel.LOW]: 0,
        [ConfidenceLevel.MEDIUM]: 0,
        [ConfidenceLevel.HIGH]: 0,
        [ConfidenceLevel.VERIFIED]: 0
      },
      sharedCount: 0,
      publicCount: 0,
      verifiedCount: 0,
      avgConfidence: 0
    };

    let confidenceSum = 0;
    const confidenceValues: Record<string, number> = {
      low: 1,
      medium: 2,
      high: 3,
      verified: 4
    };

    for (const row of ownMemories) {
      stats.totalMemories += row.count;
      stats.byType[row.type as MemoryType] += row.count;
      stats.byAccessLevel[row.access_level as AccessLevel] += row.count;
      stats.byConfidence[row.confidence as ConfidenceLevel] += row.count;
      confidenceSum += confidenceValues[row.confidence] * row.count;

      if (row.access_level === AccessLevel.SHARED) {
        stats.sharedCount += row.count;
      }
      if (row.access_level === AccessLevel.PUBLIC) {
        stats.publicCount += row.count;
      }
      if (row.confidence === ConfidenceLevel.VERIFIED) {
        stats.verifiedCount += row.count;
      }
    }

    if (stats.totalMemories > 0) {
      stats.avgConfidence = confidenceSum / stats.totalMemories;
    }

    return stats;
  }

  /**
   * Clean up expired memories
   */
  cleanupExpired(): number {
    const result = this.db.prepare(`
      DELETE FROM memories WHERE expires_at IS NOT NULL AND expires_at <= datetime('now')
    `).run();

    return result.changes;
  }

  // Private helper methods

  private canAccess(memory: Memory, agentId: string): boolean {
    // Owner always has access
    if (memory.ownerId === agentId) return true;

    // Public memories are accessible to all
    if (memory.accessLevel === AccessLevel.PUBLIC) return true;

    // Check if agent is in shared list
    if (memory.accessLevel === AccessLevel.SHARED && memory.sharedWith.includes(agentId)) {
      return true;
    }

    return false;
  }

  private rowToMemory(row: any): Memory {
    return {
      id: row.id,
      ownerId: row.owner_id,
      type: row.type as MemoryType,
      title: row.title,
      content: row.content,
      tags: JSON.parse(row.tags || '[]'),
      metadata: JSON.parse(row.metadata || '{}'),
      accessLevel: row.access_level as AccessLevel,
      confidence: row.confidence as ConfidenceLevel,
      sharedWith: JSON.parse(row.shared_with || '[]'),
      relatedMemories: JSON.parse(row.related_memories || '[]'),
      sourceUrl: row.source_url,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      expiresAt: row.expires_at,
      accessCount: row.access_count || 0,
      lastAccessedAt: row.last_accessed_at,
      verifiedBy: JSON.parse(row.verified_by || '[]')
    };
  }

  private logAccess(memoryId: string, agentId: string, action: string): void {
    this.db.prepare(`
      INSERT INTO access_logs (id, memory_id, agent_id, action, accessed_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), memoryId, agentId, action, new Date().toISOString());
  }

  private updateTrustScore(agentId: string): void {
    // Calculate trust score based on verified memories and positive verifications
    const result = this.db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM memories WHERE owner_id = ? AND confidence = 'verified') as verified_count,
        (SELECT COUNT(*) FROM memories WHERE owner_id = ?) as total_count,
        (SELECT COUNT(*) FROM memory_verifications v
         JOIN memories m ON v.memory_id = m.id
         WHERE m.owner_id = ? AND v.verified = 1) as positive_verifications
    `).get(agentId, agentId, agentId) as any;

    let trustScore = 50; // Base score

    if (result.total_count > 0) {
      // Add points for verified memories (max 25 points)
      trustScore += Math.min(25, (result.verified_count / result.total_count) * 25);

      // Add points for positive verifications (max 25 points)
      trustScore += Math.min(25, result.positive_verifications * 5);
    }

    this.db.prepare(`
      UPDATE agents SET trust_score = ? WHERE id = ?
    `).run(Math.min(100, trustScore), agentId);
  }
}

export default MemoryStore;
