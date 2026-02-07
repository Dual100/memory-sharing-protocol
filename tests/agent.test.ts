import { initializeDatabase, closeDatabase } from '../src/storage/database';
import { AgentStore } from '../src/storage/AgentStore';
import Database from 'better-sqlite3';

describe('AgentStore', () => {
  let db: Database.Database;
  let agentStore: AgentStore;

  beforeAll(() => {
    db = initializeDatabase(':memory:');
    agentStore = new AgentStore(db);
  });

  afterAll(() => {
    closeDatabase(db);
  });

  describe('register', () => {
    it('should register a new agent', async () => {
      const { agent, apiKey } = await agentStore.register({
        name: 'Test Agent',
        description: 'A test agent',
        capabilities: ['search', 'learn']
      });

      expect(agent.id).toBeDefined();
      expect(agent.name).toBe('Test Agent');
      expect(agent.description).toBe('A test agent');
      expect(agent.capabilities).toEqual(['search', 'learn']);
      expect(agent.trustScore).toBe(50);
      expect(apiKey).toMatch(/^msp_/);
    });

    it('should generate unique API keys', async () => {
      const result1 = await agentStore.register({ name: 'Agent 1' });
      const result2 = await agentStore.register({ name: 'Agent 2' });

      expect(result1.apiKey).not.toBe(result2.apiKey);
    });
  });

  describe('getById', () => {
    it('should retrieve an agent by ID', async () => {
      const { agent } = await agentStore.register({ name: 'Retrievable Agent' });

      const retrieved = agentStore.getById(agent.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.name).toBe('Retrievable Agent');
    });

    it('should return null for non-existent agent', () => {
      const result = agentStore.getById('non-existent-id');
      expect(result).toBeNull();
    });
  });

  describe('getByApiKey', () => {
    it('should authenticate with valid API key', async () => {
      const { agent, apiKey } = await agentStore.register({ name: 'API Key Agent' });

      const authenticated = await agentStore.getByApiKey(apiKey);

      expect(authenticated).toBeDefined();
      expect(authenticated?.id).toBe(agent.id);
    });

    it('should return null for invalid API key', async () => {
      const result = await agentStore.getByApiKey('invalid-api-key');
      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update agent information', async () => {
      const { agent } = await agentStore.register({ name: 'Original Name' });

      const updated = agentStore.update(agent.id, {
        name: 'Updated Name',
        description: 'New description'
      });

      expect(updated).toBeDefined();
      expect(updated?.name).toBe('Updated Name');
      expect(updated?.description).toBe('New description');
    });
  });

  describe('regenerateApiKey', () => {
    it('should regenerate API key', async () => {
      const { agent, apiKey: oldApiKey } = await agentStore.register({ name: 'Regen Agent' });

      const newApiKey = await agentStore.regenerateApiKey(agent.id);

      expect(newApiKey).toBeDefined();
      expect(newApiKey).not.toBe(oldApiKey);

      // Old key should not work
      const oldAuth = await agentStore.getByApiKey(oldApiKey);
      expect(oldAuth).toBeNull();

      // New key should work
      const newAuth = await agentStore.getByApiKey(newApiKey!);
      expect(newAuth).toBeDefined();
    });
  });

  describe('delete', () => {
    it('should delete an agent', async () => {
      const { agent } = await agentStore.register({ name: 'To Delete' });

      const deleted = agentStore.delete(agent.id);
      expect(deleted).toBe(true);

      const retrieved = agentStore.getById(agent.id);
      expect(retrieved).toBeNull();
    });
  });

  describe('list', () => {
    it('should list all agents', async () => {
      const { agents, total } = agentStore.list();

      expect(total).toBeGreaterThan(0);
      expect(agents.length).toBeGreaterThan(0);
    });

    it('should search agents by name', async () => {
      await agentStore.register({ name: 'Searchable Agent XYZ' });

      const { agents } = agentStore.list({ search: 'XYZ' });

      expect(agents.some(a => a.name.includes('XYZ'))).toBe(true);
    });

    it('should respect pagination', async () => {
      const page1 = agentStore.list({ limit: 2, offset: 0 });
      const page2 = agentStore.list({ limit: 2, offset: 2 });

      expect(page1.agents.length).toBeLessThanOrEqual(2);
      expect(page2.agents.length).toBeLessThanOrEqual(2);
    });
  });

  describe('getPublicInfo', () => {
    it('should return agent info without API key', async () => {
      const { agent } = await agentStore.register({ name: 'Public Info Agent' });

      const publicInfo = agentStore.getPublicInfo(agent.id);

      expect(publicInfo).toBeDefined();
      expect(publicInfo?.name).toBe('Public Info Agent');
      expect((publicInfo as any).apiKey).toBeUndefined();
    });
  });

  describe('updateTrustScore', () => {
    it('should update trust score', async () => {
      const { agent } = await agentStore.register({ name: 'Trust Agent' });

      agentStore.updateTrustScore(agent.id, 10);

      const updated = agentStore.getById(agent.id);
      expect(updated?.trustScore).toBe(60);
    });

    it('should clamp trust score between 0 and 100', async () => {
      const { agent } = await agentStore.register({ name: 'Clamp Agent' });

      agentStore.updateTrustScore(agent.id, 100);
      let updated = agentStore.getById(agent.id);
      expect(updated?.trustScore).toBe(100);

      agentStore.updateTrustScore(agent.id, -200);
      updated = agentStore.getById(agent.id);
      expect(updated?.trustScore).toBe(0);
    });
  });
});
