import { initializeDatabase, closeDatabase } from '../src/storage/database';
import { MemoryStore } from '../src/storage/MemoryStore';
import { AgentStore } from '../src/storage/AgentStore';
import { MemoryType, AccessLevel, ConfidenceLevel } from '../src/types';
import Database from 'better-sqlite3';

describe('MemoryStore', () => {
  let db: Database.Database;
  let memoryStore: MemoryStore;
  let agentStore: AgentStore;
  let testAgentId: string;
  let testAgent2Id: string;

  beforeAll(async () => {
    db = initializeDatabase(':memory:');
    memoryStore = new MemoryStore(db);
    agentStore = new AgentStore(db);

    // Create test agents
    const result1 = await agentStore.register({ name: 'Test Agent 1' });
    testAgentId = result1.agent.id;

    const result2 = await agentStore.register({ name: 'Test Agent 2' });
    testAgent2Id = result2.agent.id;
  });

  afterAll(() => {
    closeDatabase(db);
  });

  describe('create', () => {
    it('should create a memory successfully', () => {
      const memory = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Test Fact',
        content: 'This is a test fact',
        tags: ['test', 'fact']
      });

      expect(memory.id).toBeDefined();
      expect(memory.ownerId).toBe(testAgentId);
      expect(memory.type).toBe(MemoryType.FACT);
      expect(memory.title).toBe('Test Fact');
      expect(memory.content).toBe('This is a test fact');
      expect(memory.tags).toEqual(['test', 'fact']);
      expect(memory.accessLevel).toBe(AccessLevel.PRIVATE);
      expect(memory.confidence).toBe(ConfidenceLevel.MEDIUM);
    });

    it('should create memories with all types', () => {
      const types = [MemoryType.FACT, MemoryType.LEARNING, MemoryType.EXPERIENCE, MemoryType.SKILL];

      for (const type of types) {
        const memory = memoryStore.create(testAgentId, {
          type,
          title: `Test ${type}`,
          content: `Content for ${type}`
        });

        expect(memory.type).toBe(type);
      }
    });
  });

  describe('getById', () => {
    it('should retrieve a memory by ID', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.LEARNING,
        title: 'Learning to Test',
        content: 'Testing is important'
      });

      const retrieved = memoryStore.getById(created.id, testAgentId);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.title).toBe('Learning to Test');
    });

    it('should return null for non-existent memory', () => {
      const result = memoryStore.getById('non-existent-id', testAgentId);
      expect(result).toBeNull();
    });

    it('should not allow access to private memories from other agents', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Private Fact',
        content: 'This is private',
        accessLevel: AccessLevel.PRIVATE
      });

      const result = memoryStore.getById(created.id, testAgent2Id);
      expect(result).toBeNull();
    });

    it('should allow access to public memories from any agent', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Public Fact',
        content: 'This is public',
        accessLevel: AccessLevel.PUBLIC
      });

      const result = memoryStore.getById(created.id, testAgent2Id);
      expect(result).toBeDefined();
      expect(result?.title).toBe('Public Fact');
    });
  });

  describe('update', () => {
    it('should update a memory', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.EXPERIENCE,
        title: 'Original Title',
        content: 'Original content'
      });

      const updated = memoryStore.update(created.id, testAgentId, {
        id: created.id,
        title: 'Updated Title',
        content: 'Updated content',
        confidence: ConfidenceLevel.HIGH
      });

      expect(updated).toBeDefined();
      expect(updated?.title).toBe('Updated Title');
      expect(updated?.content).toBe('Updated content');
      expect(updated?.confidence).toBe(ConfidenceLevel.HIGH);
    });

    it('should not update another agent\\'s memory', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.SKILL,
        title: 'My Skill',
        content: 'I can do this'
      });

      const result = memoryStore.update(created.id, testAgent2Id, {
        id: created.id,
        title: 'Hacked Title'
      });

      expect(result).toBeNull();
    });
  });

  describe('delete', () => {
    it('should delete a memory', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'To Delete',
        content: 'Will be deleted'
      });

      const deleted = memoryStore.delete(created.id, testAgentId);
      expect(deleted).toBe(true);

      const retrieved = memoryStore.getById(created.id, testAgentId);
      expect(retrieved).toBeNull();
    });

    it('should not delete another agent\\'s memory', () => {
      const created = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Protected',
        content: 'Cannot be deleted by others'
      });

      const deleted = memoryStore.delete(created.id, testAgent2Id);
      expect(deleted).toBe(false);
    });
  });

  describe('search', () => {
    beforeAll(() => {
      // Create some searchable memories
      memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'JavaScript Basics',
        content: 'JavaScript is a programming language',
        tags: ['javascript', 'programming'],
        accessLevel: AccessLevel.PUBLIC
      });

      memoryStore.create(testAgentId, {
        type: MemoryType.LEARNING,
        title: 'TypeScript Types',
        content: 'TypeScript adds types to JavaScript',
        tags: ['typescript', 'programming'],
        accessLevel: AccessLevel.PUBLIC
      });

      memoryStore.create(testAgentId, {
        type: MemoryType.SKILL,
        title: 'Node.js Development',
        content: 'Building servers with Node.js',
        tags: ['nodejs', 'backend'],
        accessLevel: AccessLevel.SHARED,
        sharedWith: [testAgent2Id]
      });
    });

    it('should search by query', () => {
      const { memories, total } = memoryStore.search(testAgentId, {
        query: 'JavaScript'
      });

      expect(total).toBeGreaterThan(0);
      expect(memories.some(m => m.title.includes('JavaScript'))).toBe(true);
    });

    it('should filter by type', () => {
      const { memories } = memoryStore.search(testAgentId, {
        types: [MemoryType.LEARNING]
      });

      expect(memories.every(m => m.type === MemoryType.LEARNING)).toBe(true);
    });

    it('should filter by tags', () => {
      const { memories } = memoryStore.search(testAgentId, {
        tags: ['programming']
      });

      expect(memories.every(m => m.tags.includes('programming'))).toBe(true);
    });

    it('should respect pagination', () => {
      const page1 = memoryStore.search(testAgentId, { limit: 2, offset: 0 });
      const page2 = memoryStore.search(testAgentId, { limit: 2, offset: 2 });

      expect(page1.memories.length).toBeLessThanOrEqual(2);
      expect(page2.memories.length).toBeLessThanOrEqual(2);
    });

    it('should include shared memories for authorized agents', () => {
      const { memories } = memoryStore.search(testAgent2Id, {
        includeShared: true
      });

      const sharedMemory = memories.find(m => m.title === 'Node.js Development');
      expect(sharedMemory).toBeDefined();
    });
  });

  describe('shareMemory', () => {
    it('should share a memory with another agent', () => {
      const memory = memoryStore.create(testAgentId, {
        type: MemoryType.EXPERIENCE,
        title: 'Shareable Experience',
        content: 'This will be shared'
      });

      const shares = memoryStore.shareMemory(testAgentId, {
        memoryId: memory.id,
        targetAgentIds: [testAgent2Id],
        message: 'Check this out!'
      });

      expect(shares.length).toBe(1);
      expect(shares[0].toAgentId).toBe(testAgent2Id);
      expect(shares[0].message).toBe('Check this out!');
    });

    it('should allow shared memory access', () => {
      const memory = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Shared Fact',
        content: 'This fact is shared'
      });

      memoryStore.shareMemory(testAgentId, {
        memoryId: memory.id,
        targetAgentIds: [testAgent2Id]
      });

      const retrieved = memoryStore.getById(memory.id, testAgent2Id);
      expect(retrieved).toBeDefined();
      expect(retrieved?.title).toBe('Shared Fact');
    });
  });

  describe('verifyMemory', () => {
    it('should verify a memory', () => {
      const memory = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'Verifiable Fact',
        content: 'This can be verified',
        accessLevel: AccessLevel.PUBLIC
      });

      const verified = memoryStore.verifyMemory(memory.id, testAgent2Id, true, 'Looks correct!');
      expect(verified).toBe(true);

      const updated = memoryStore.getById(memory.id, testAgentId);
      expect(updated?.verifiedBy).toContain(testAgent2Id);
    });

    it('should not allow self-verification', () => {
      const memory = memoryStore.create(testAgentId, {
        type: MemoryType.FACT,
        title: 'My Own Fact',
        content: 'Cannot verify myself'
      });

      const verified = memoryStore.verifyMemory(memory.id, testAgentId, true);
      expect(verified).toBe(false);
    });
  });

  describe('getStats', () => {
    it('should return memory statistics', () => {
      const stats = memoryStore.getStats(testAgentId);

      expect(stats.totalMemories).toBeGreaterThan(0);
      expect(stats.byType).toBeDefined();
      expect(stats.byAccessLevel).toBeDefined();
      expect(stats.byConfidence).toBeDefined();
    });
  });
});
