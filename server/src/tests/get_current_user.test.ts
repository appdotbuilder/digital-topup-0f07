import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { getCurrentUser } from '../handlers/get_current_user';
import { eq } from 'drizzle-orm';

// Test user data
const testUser = {
  email: 'test@example.com',
  password_hash: 'hashed_password_123',
  first_name: 'John',
  last_name: 'Doe',
  phone_number: '+1234567890',
  is_admin: false,
  referral_code: 'REF123456',
  referred_by_code: 'PARENT_REF'
};

const testAdminUser = {
  email: 'admin@example.com',
  password_hash: 'admin_hashed_password',
  first_name: 'Admin',
  last_name: 'User',
  phone_number: null,
  is_admin: true,
  referral_code: 'ADMIN_REF',
  referred_by_code: null
};

describe('getCurrentUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return user data for existing user', async () => {
    // Create test user
    const insertResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const createdUser = insertResult[0];
    
    // Get current user
    const result = await getCurrentUser(createdUser.id);

    // Verify all user fields
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual('test@example.com');
    expect(result.password_hash).toEqual('hashed_password_123');
    expect(result.first_name).toEqual('John');
    expect(result.last_name).toEqual('Doe');
    expect(result.phone_number).toEqual('+1234567890');
    expect(result.is_admin).toEqual(false);
    expect(result.referral_code).toEqual('REF123456');
    expect(result.referred_by_code).toEqual('PARENT_REF');
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should return admin user data correctly', async () => {
    // Create admin user
    const insertResult = await db.insert(usersTable)
      .values(testAdminUser)
      .returning()
      .execute();

    const createdUser = insertResult[0];
    
    // Get current user
    const result = await getCurrentUser(createdUser.id);

    // Verify admin fields
    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual('admin@example.com');
    expect(result.first_name).toEqual('Admin');
    expect(result.last_name).toEqual('User');
    expect(result.phone_number).toBeNull();
    expect(result.is_admin).toEqual(true);
    expect(result.referral_code).toEqual('ADMIN_REF');
    expect(result.referred_by_code).toBeNull();
  });

  it('should handle user with minimal data', async () => {
    // Create user with minimal required fields
    const minimalUser = {
      email: 'minimal@example.com',
      password_hash: 'minimal_hash',
      first_name: 'Min',
      last_name: 'User',
      phone_number: null,
      is_admin: false,
      referral_code: 'MIN123',
      referred_by_code: null
    };

    const insertResult = await db.insert(usersTable)
      .values(minimalUser)
      .returning()
      .execute();

    const createdUser = insertResult[0];
    
    // Get current user
    const result = await getCurrentUser(createdUser.id);

    expect(result.id).toEqual(createdUser.id);
    expect(result.email).toEqual('minimal@example.com');
    expect(result.phone_number).toBeNull();
    expect(result.referred_by_code).toBeNull();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should throw error for non-existent user', async () => {
    // Try to get a user that doesn't exist
    await expect(getCurrentUser(99999)).rejects.toThrow(/User with ID 99999 not found/i);
  });

  it('should throw error for invalid user ID', async () => {
    // Try to get user with ID 0
    await expect(getCurrentUser(0)).rejects.toThrow(/User with ID 0 not found/i);
  });

  it('should return fresh data from database', async () => {
    // Create user
    const insertResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const createdUser = insertResult[0];
    
    // Get user data first time
    const result1 = await getCurrentUser(createdUser.id);
    expect(result1.first_name).toEqual('John');

    // Update user in database directly
    await db.update(usersTable)
      .set({ 
        first_name: 'Johnny',
        updated_at: new Date()
      })
      .where(eq(usersTable.id, createdUser.id))
      .execute();

    // Get user data again - should reflect the update
    const result2 = await getCurrentUser(createdUser.id);
    expect(result2.first_name).toEqual('Johnny');
    expect(result2.updated_at > result1.updated_at).toBe(true);
  });

  it('should preserve all user fields including sensitive data', async () => {
    // Create user with all fields
    const fullUser = {
      email: 'full@example.com',
      password_hash: 'very_secure_hash_12345',
      first_name: 'Full',
      last_name: 'User',
      phone_number: '+9876543210',
      is_admin: true,
      referral_code: 'FULL_REF_CODE',
      referred_by_code: 'PARENT_FULL_REF'
    };

    const insertResult = await db.insert(usersTable)
      .values(fullUser)
      .returning()
      .execute();

    const createdUser = insertResult[0];
    
    // Get current user
    const result = await getCurrentUser(createdUser.id);

    // Verify password_hash is included (as per schema requirement)
    expect(result.password_hash).toEqual('very_secure_hash_12345');
    
    // Verify all other fields are preserved
    expect(result.email).toEqual(fullUser.email);
    expect(result.first_name).toEqual(fullUser.first_name);
    expect(result.last_name).toEqual(fullUser.last_name);
    expect(result.phone_number).toEqual(fullUser.phone_number);
    expect(result.is_admin).toEqual(fullUser.is_admin);
    expect(result.referral_code).toEqual(fullUser.referral_code);
    expect(result.referred_by_code).toEqual(fullUser.referred_by_code);
  });
});