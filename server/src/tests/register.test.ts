import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type RegisterInput } from '../schema';
import { register, verifyPassword } from '../handlers/register';
import { eq } from 'drizzle-orm';
import { createHash } from 'crypto';

const JWT_SECRET = process.env['JWT_SECRET'] || 'your-secret-key';

// JWT verification helper
function verifyJWT(token: string, secret: string): any {
  const [encodedHeader, encodedPayload, signature] = token.split('.');
  
  const expectedSignature = createHash('sha256')
    .update(`${encodedHeader}.${encodedPayload}${secret}`)
    .digest('base64url');

  if (signature !== expectedSignature) {
    throw new Error('Invalid token signature');
  }

  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString());
  
  // Check expiration
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) {
    throw new Error('Token expired');
  }

  return payload;
}

describe('register', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should register a new user successfully', async () => {
    const input: RegisterInput = {
      email: 'test@example.com',
      password: 'password123',
      first_name: 'John',
      last_name: 'Doe',
      phone_number: '+628123456789',
      referred_by_code: null
    };

    const result = await register(input);

    // Validate returned data
    expect(result.user.email).toEqual('test@example.com');
    expect(result.user.first_name).toEqual('John');
    expect(result.user.last_name).toEqual('Doe');
    expect(result.user.phone_number).toEqual('+628123456789');
    expect(result.user.is_admin).toBe(false);
    expect(result.user.referred_by_code).toBeNull();
    expect(result.user.id).toBeDefined();
    expect(result.user.referral_code).toBeDefined();
    expect(result.user.referral_code.length).toBe(8);
    expect(result.user.created_at).toBeInstanceOf(Date);
    expect(result.user.updated_at).toBeInstanceOf(Date);
    expect(result.token).toBeDefined();
  });

  it('should save user to database with hashed password', async () => {
    const input: RegisterInput = {
      email: 'dbtest@example.com',
      password: 'password123',
      first_name: 'Database',
      last_name: 'Test',
      phone_number: '+628123456789',
      referred_by_code: null
    };

    const result = await register(input);

    // Query database to verify user was saved
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.user.id))
      .execute();

    expect(users).toHaveLength(1);
    const user = users[0];

    expect(user.email).toEqual('dbtest@example.com');
    expect(user.first_name).toEqual('Database');
    expect(user.last_name).toEqual('Test');
    expect(user.phone_number).toEqual('+628123456789');
    expect(user.is_admin).toBe(false);
    expect(user.referral_code).toBeDefined();

    // Verify password is hashed
    expect(user.password_hash).not.toEqual('password123');
    expect(user.password_hash).toContain(':'); // Should contain salt separator
    const isValidPassword = verifyPassword('password123', user.password_hash);
    expect(isValidPassword).toBe(true);
  });

  it('should generate a valid JWT token', async () => {
    const input: RegisterInput = {
      email: 'jwt@example.com',
      password: 'password123',
      first_name: 'JWT',
      last_name: 'Test',
      phone_number: null,
      referred_by_code: null
    };

    const result = await register(input);

    // Verify token can be decoded
    const decoded = verifyJWT(result.token, JWT_SECRET);
    expect(decoded.userId).toEqual(result.user.id);
    expect(decoded.email).toEqual('jwt@example.com');
    expect(decoded.isAdmin).toBe(false);
    expect(decoded.exp).toBeDefined(); // Should have expiration
    expect(decoded.iat).toBeDefined(); // Should have issued at
  });

  it('should generate unique referral codes for multiple users', async () => {
    const input1: RegisterInput = {
      email: 'user1@example.com',
      password: 'password123',
      first_name: 'User',
      last_name: 'One',
      phone_number: null,
      referred_by_code: null
    };
    const input2: RegisterInput = {
      email: 'user2@example.com',
      password: 'password123',
      first_name: 'User',
      last_name: 'Two',
      phone_number: null,
      referred_by_code: null
    };

    const result1 = await register(input1);
    const result2 = await register(input2);

    expect(result1.user.referral_code).not.toEqual(result2.user.referral_code);
    expect(result1.user.referral_code.length).toBe(8);
    expect(result2.user.referral_code.length).toBe(8);
  });

  it('should handle referral code correctly', async () => {
    // First, create a referrer
    const referrerInput: RegisterInput = {
      email: 'referrer@example.com',
      password: 'password123',
      first_name: 'Jane',
      last_name: 'Smith',
      phone_number: null,
      referred_by_code: null
    };

    const referrer = await register(referrerInput);

    // Then register a new user with the referral code
    const referredInput: RegisterInput = {
      email: 'referred@example.com',
      password: 'password123',
      first_name: 'Referred',
      last_name: 'User',
      phone_number: null,
      referred_by_code: referrer.user.referral_code as string
    };

    const result = await register(referredInput);

    expect(result.user.referred_by_code).toEqual(referrer.user.referral_code);
  });

  it('should handle user without phone number', async () => {
    const input: RegisterInput = {
      email: 'nophone@example.com',
      password: 'password123',
      first_name: 'No',
      last_name: 'Phone',
      phone_number: null,
      referred_by_code: null
    };

    const result = await register(input);

    expect(result.user.phone_number).toBeNull();
  });

  it('should reject duplicate email addresses', async () => {
    const input1: RegisterInput = {
      email: 'duplicate@example.com',
      password: 'password123',
      first_name: 'First',
      last_name: 'User',
      phone_number: null,
      referred_by_code: null
    };

    await register(input1);

    // Try to register with same email
    const input2: RegisterInput = {
      email: 'duplicate@example.com',
      password: 'password123',
      first_name: 'Second',
      last_name: 'User',
      phone_number: null,
      referred_by_code: null
    };

    await expect(register(input2)).rejects.toThrow(/email already registered/i);
  });

  it('should reject invalid referral codes', async () => {
    const input: RegisterInput = {
      email: 'invalid@example.com',
      password: 'password123',
      first_name: 'Invalid',
      last_name: 'Referral',
      phone_number: null,
      referred_by_code: 'INVALID123'
    };

    await expect(register(input)).rejects.toThrow(/invalid referral code/i);
  });

  it('should handle missing phone number in input', async () => {
    const input: RegisterInput = {
      email: 'missing@example.com',
      password: 'password123',
      first_name: 'Missing',
      last_name: 'Phone',
      phone_number: null,
      referred_by_code: null
    };

    const result = await register(input);

    expect(result.user.phone_number).toBeNull();
    expect(result.user.referred_by_code).toBeNull();
  });

  it('should create users with proper timestamps', async () => {
    const input: RegisterInput = {
      email: 'timestamp@example.com',
      password: 'password123',
      first_name: 'Time',
      last_name: 'Stamp',
      phone_number: null,
      referred_by_code: null
    };

    const beforeRegistration = new Date();
    const result = await register(input);
    const afterRegistration = new Date();

    expect(result.user.created_at.getTime()).toBeGreaterThanOrEqual(beforeRegistration.getTime());
    expect(result.user.created_at.getTime()).toBeLessThanOrEqual(afterRegistration.getTime());
    expect(result.user.updated_at.getTime()).toBeGreaterThanOrEqual(beforeRegistration.getTime());
    expect(result.user.updated_at.getTime()).toBeLessThanOrEqual(afterRegistration.getTime());
  });

  it('should verify user data is persisted correctly in database', async () => {
    const input: RegisterInput = {
      email: 'persist@example.com',
      password: 'password123',
      first_name: 'Persist',
      last_name: 'Test',
      phone_number: '+628987654321',
      referred_by_code: null
    };

    const result = await register(input);

    // Query the database directly
    const savedUsers = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, 'persist@example.com'))
      .execute();

    expect(savedUsers).toHaveLength(1);
    const savedUser = savedUsers[0];

    expect(savedUser.id).toEqual(result.user.id);
    expect(savedUser.email).toEqual('persist@example.com');
    expect(savedUser.first_name).toEqual('Persist');
    expect(savedUser.last_name).toEqual('Test');
    expect(savedUser.phone_number).toEqual('+628987654321');
    expect(savedUser.is_admin).toBe(false);
    expect(savedUser.referral_code).toEqual(result.user.referral_code);
    expect(savedUser.referred_by_code).toBeNull();
    expect(savedUser.created_at).toBeInstanceOf(Date);
    expect(savedUser.updated_at).toBeInstanceOf(Date);
  });

  it('should verify password hashing works correctly', async () => {
    const password = 'testpassword123';
    const input: RegisterInput = {
      email: 'hash@example.com',
      password: password,
      first_name: 'Hash',
      last_name: 'Test',
      phone_number: null,
      referred_by_code: null
    };
    
    const result = await register(input);
    
    // Get the stored hash from database
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.user.id))
      .execute();
    
    const storedHash = users[0].password_hash;
    
    // Should verify correct password
    expect(verifyPassword(password, storedHash)).toBe(true);
    
    // Should reject wrong password
    expect(verifyPassword('wrongpassword', storedHash)).toBe(false);
  });

  it('should create valid JWT tokens with correct structure', async () => {
    const input: RegisterInput = {
      email: 'jwtstructure@example.com',
      password: 'password123',
      first_name: 'JWT',
      last_name: 'Structure',
      phone_number: null,
      referred_by_code: null
    };

    const result = await register(input);
    
    // Token should have 3 parts separated by dots
    const tokenParts = result.token.split('.');
    expect(tokenParts).toHaveLength(3);
    
    // Should be able to decode and verify
    const decoded = verifyJWT(result.token, JWT_SECRET);
    expect(decoded.userId).toEqual(result.user.id);
    expect(decoded.email).toEqual('jwtstructure@example.com');
    expect(decoded.isAdmin).toBe(false);
    
    // Should have reasonable expiration time (7 days from now)
    const now = Math.floor(Date.now() / 1000);
    expect(decoded.exp).toBeGreaterThan(now);
    expect(decoded.exp).toBeLessThanOrEqual(now + (7 * 24 * 60 * 60) + 10); // Allow 10 seconds tolerance
  });
});