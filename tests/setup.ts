import { initializeDatabase, closeDatabase } from '../src/storage/database';
import Database from 'better-sqlite3';

let testDb: Database.Database;

beforeAll(() => {
  // Use in-memory database for tests
  testDb = initializeDatabase(':memory:');
});

afterAll(() => {
  if (testDb) {
    closeDatabase(testDb);
  }
});

export function getTestDb(): Database.Database {
  return testDb;
}
