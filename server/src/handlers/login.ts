import { db } from '../db';
import { usersTable } from '../db/schema';
import { type LoginInput, type AuthResponse } from '../schema';
import { eq } from 'drizzle-orm';
import { createHash, randomBytes } from 'crypto';

// Simple password hashing using crypto (for demo purposes)
const hashPassword = (password: string, salt: string): string => {
  return createHash('sha256').update(password + salt).digest('hex');
};

const verifyPassword = (password: string, hash: string, salt: string): boolean => {
  return hashPassword(password, salt) === hash;
};

// Simple JWT-like token generation (for demo purposes)
const generateToken = (payload: object): string => {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  
  const signature = createHash('sha256')
    .update(`${encodedHeader}.${encodedPayload}.${process.env['JWT_SECRET'] || 'fallback_secret'}`)
    .digest('base64url');
  
  return `${encodedHeader}.${encodedPayload}.${signature}`;
};

export async function login(input: LoginInput): Promise<AuthResponse> {
  try {
    // Find user by email
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, input.email))
      .execute();

    if (users.length === 0) {
      throw new Error('Invalid email or password');
    }

    const user = users[0];

    // For demo purposes, we'll assume password_hash contains "hash:salt"
    // In a real app, you'd use proper bcrypt or similar
    const [storedHash, salt] = user.password_hash.split(':');
    if (!salt || !verifyPassword(input.password, storedHash, salt)) {
      throw new Error('Invalid email or password');
    }

    // Generate token
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      isAdmin: user.is_admin,
      exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
    };

    const token = generateToken(tokenPayload);

    // Return user data and token
    return {
      user: {
        id: user.id,
        email: user.email,
        password_hash: user.password_hash,
        first_name: user.first_name,
        last_name: user.last_name,
        phone_number: user.phone_number,
        is_admin: user.is_admin,
        referral_code: user.referral_code,
        referred_by_code: user.referred_by_code,
        created_at: user.created_at,
        updated_at: user.updated_at
      },
      token
    };
  } catch (error) {
    console.error('Login failed:', error);
    throw error;
  }
}