import request from 'supertest';
import { initializeDatabase, closeDatabase } from '../src/storage/database';
import { createServer } from '../src/api/server';
import Database from 'better-sqlite3';
import { Express } from 'express';
import { MemoryType } from '../src/types';

describe('API Endpoints', () => {
  let db: Database.Database;
  let app: Express;
  let testApiKey: string;
  let testAgentId: string;

  beforeAll(async () => {
    db = initializeDatabase(':memory:');
    app = createServer({ db, enableLogging: false });

    // Register a test agent
    const response = await request(app)
      .post('/agents/register')
      .send({ name: 'Test API Agent' });

    testApiKey = response.body.data.apiKey;
    testAgentId = response.body.data.agent.id;
  });

  afterAll(() => {
    closeDatabase(db);
  });

  describe('Health Check', () => {
    it('GET /health should return healthy status', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('healthy');
    });
  });

  describe('API Info', () => {
    it('GET / should return API info', async () => {
      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('AI Agent Memory Sharing Protocol');
      expect(response.body.data.endpoints).toBeDefined();
    });
  });

  describe('Agent Endpoints', () => {
    it('POST /agents/register should register a new agent', async () => {
      const response = await request(app)
        .post('/agents/register')
        .send({
          name: 'New Agent',
          description: 'A new test agent',
          capabilities: ['search']
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.agent.name).toBe('New Agent');
      expect(response.body.data.apiKey).toMatch(/^msp_/);
      expect(response.body.data.token).toBeDefined();
    });

    it('GET /agents/me should return current agent', async () => {
      const response = await request(app)
        .get('/agents/me')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testAgentId);
    });

    it('should return 401 without authentication', async () => {
      const response = await request(app).get('/agents/me');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('PATCH /agents/me should update agent', async () => {
      const response = await request(app)
        .patch('/agents/me')
        .set('X-API-Key', testApiKey)
        .send({ description: 'Updated description' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.description).toBe('Updated description');
    });

    it('POST /agents/token should return JWT token', async () => {
      const response = await request(app)
        .post('/agents/token')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toBeDefined();
    });

    it('GET /agents should list agents', async () => {
      const response = await request(app)
        .get('/agents')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('Memory Endpoints', () => {
    let testMemoryId: string;

    it('POST /memories should create a memory', async () => {
      const response = await request(app)
        .post('/memories')
        .set('X-API-Key', testApiKey)
        .send({
          type: MemoryType.FACT,
          title: 'Test Memory',
          content: 'This is a test memory',
          tags: ['test', 'api']
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Test Memory');
      testMemoryId = response.body.data.id;
    });

    it('GET /memories/:id should get a memory', async () => {
      const response = await request(app)
        .get(`/memories/${testMemoryId}`)
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testMemoryId);
    });

    it('PATCH /memories/:id should update a memory', async () => {
      const response = await request(app)
        .patch(`/memories/${testMemoryId}`)
        .set('X-API-Key', testApiKey)
        .send({ title: 'Updated Memory Title' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Updated Memory Title');
    });

    it('POST /memories/search should search memories', async () => {
      const response = await request(app)
        .post('/memories/search')
        .set('X-API-Key', testApiKey)
        .send({ query: 'test' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('GET /memories/stats should return stats', async () => {
      const response = await request(app)
        .get('/memories/stats')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.totalMemories).toBeDefined();
    });

    it('DELETE /memories/:id should delete a memory', async () => {
      const response = await request(app)
        .delete(`/memories/${testMemoryId}`)
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for unknown endpoints', async () => {
      const response = await request(app).get('/unknown');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should validate request body', async () => {
      const response = await request(app)
        .post('/memories')
        .set('X-API-Key', testApiKey)
        .send({ invalid: 'data' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });
});
