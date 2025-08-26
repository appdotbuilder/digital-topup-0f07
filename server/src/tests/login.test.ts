import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type LoginInput } from '../schema';
import { login } from '../handlers/login';
import { createHash, randomBytes } from 'crypto';

// Helper function to create password hash (matching login handler)
const createPasswordHash = (password: string): string => {
  const salt = randomBytes(16).toString('hex');
  const hash = createHash('sha256').update(password + salt).digest('hex');
  return `${hash}:${salt}`;
};

// Helper function to verify JWT-like tokens
const verifyToken = (token: string): any => {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Invalid token format');
  
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  return payload;
};

describe('login', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  const baseTestUser = {
    email: 'test@example.com',
    password: 'password123',
    first_name: 'John',
    last_name: 'Doe',
    phone_number: '+1234567890' as string | null,
    is_admin: false,
    referral_code: 'USER123',
    referred_by_code: null as string | null
  };

  const createTestUser = async (userData: typeof baseTestUser) => {
    const passwordHash = createPasswordHash(userData.password);
    
    const result = await db.insert(usersTable)
      .values({
        email: userData.email,
        password_hash: passwordHash,
        first_name: userData.first_name,
        last_name: userData.last_name,
        phone_number: userData.phone_number,
        is_admin: userData.is_admin,
        referral_code: userData.referral_code,
        referred_by_code: userData.referred_by_code
      })
      .returning()
      .execute();

    return result[0];
  };

  it('should successfully login with valid credentials', async () => {
    // Create test user
    const createdUser = await createTestUser(baseTestUser);

    const loginInput: LoginInput = {
      email: baseTestUser.email,
      password: baseTestUser.password
    };

    const result = await login(loginInput);

    // Verify user data
    expect(result.user.id).toEqual(createdUser.id);
    expect(result.user.email).toEqual(baseTestUser.email);
    expect(result.user.first_name).toEqual(baseTestUser.first_name);
    expect(result.user.last_name).toEqual(baseTestUser.last_name);
    expect(result.user.phone_number).toEqual(baseTestUser.phone_number);
    expect(result.user.is_admin).toEqual(baseTestUser.is_admin);
    expect(result.user.referral_code).toEqual(baseTestUser.referral_code);
    expect(result.user.referred_by_code).toEqual(baseTestUser.referred_by_code);
    expect(result.user.created_at).toBeInstanceOf(Date);
    expect(result.user.updated_at).toBeInstanceOf(Date);

    // Verify JWT token
    expect(result.token).toBeDefined();
    expect(typeof result.token).toBe('string');
    
    // Verify token payload
    const decoded = verifyToken(result.token);
    expect(decoded.userId).toEqual(createdUser.id);
    expect(decoded.email).toEqual(baseTestUser.email);
    expect(decoded.isAdmin).toEqual(baseTestUser.is_admin);
    expect(decoded.exp).toBeDefined();
  });

  it('should login admin user correctly', async () => {
    // Create admin test user
    const adminUser = {
      ...baseTestUser,
      email: 'admin@example.com',
      is_admin: true,
      referral_code: 'ADMIN123'
    };
    
    await createTestUser(adminUser);

    const loginInput: LoginInput = {
      email: adminUser.email,
      password: adminUser.password
    };

    const result = await login(loginInput);

    expect(result.user.is_admin).toBe(true);
    expect(result.user.email).toEqual(adminUser.email);

    // Verify token contains admin flag
    const decoded = verifyToken(result.token);
    expect(decoded.isAdmin).toBe(true);
  });

  it('should throw error for non-existent email', async () => {
    const loginInput: LoginInput = {
      email: 'nonexistent@example.com',
      password: 'password123'
    };

    await expect(login(loginInput)).rejects.toThrow(/invalid email or password/i);
  });

  it('should throw error for incorrect password', async () => {
    // Create test user
    await createTestUser(baseTestUser);

    const loginInput: LoginInput = {
      email: baseTestUser.email,
      password: 'wrongpassword'
    };

    await expect(login(loginInput)).rejects.toThrow(/invalid email or password/i);
  });

  it('should handle user with null phone number', async () => {
    // Create user with null phone number
    const userWithoutPhone = {
      ...baseTestUser,
      phone_number: null,
      email: 'nophone@example.com'
    };
    
    await createTestUser(userWithoutPhone);

    const loginInput: LoginInput = {
      email: userWithoutPhone.email,
      password: userWithoutPhone.password
    };

    const result = await login(loginInput);

    expect(result.user.phone_number).toBeNull();
    expect(result.user.email).toEqual(userWithoutPhone.email);
  });

  it('should handle user with referral codes', async () => {
    // Create referring user first
    const referringUser = {
      ...baseTestUser,
      email: 'referring@example.com',
      referral_code: 'REFER123'
    };
    await createTestUser(referringUser);

    // Create referred user
    const referredUser = {
      ...baseTestUser,
      email: 'referred@example.com',
      referral_code: 'REFERRED123',
      referred_by_code: 'REFER123'
    };
    await createTestUser(referredUser);

    const loginInput: LoginInput = {
      email: referredUser.email,
      password: referredUser.password
    };

    const result = await login(loginInput);

    expect(result.user.referral_code).toEqual('REFERRED123');
    expect(result.user.referred_by_code).toEqual('REFER123');
  });

  it('should handle malformed password hash', async () => {
    // Insert user with malformed password hash (no salt)
    await db.insert(usersTable)
      .values({
        email: 'baduser@example.com',
        password_hash: 'invalid_hash_format',
        first_name: 'Bad',
        last_name: 'User',
        phone_number: null,
        is_admin: false,
        referral_code: 'BAD123',
        referred_by_code: null
      })
      .execute();

    const loginInput: LoginInput = {
      email: 'baduser@example.com',
      password: 'anypassword'
    };

    await expect(login(loginInput)).rejects.toThrow(/invalid email or password/i);
  });
});