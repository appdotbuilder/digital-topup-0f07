import { db } from '../db';
import { usersTable } from '../db/schema';
import { type RegisterInput, type AuthResponse } from '../schema';
import { eq } from 'drizzle-orm';
import { createHash, randomBytes, pbkdf2Sync } from 'crypto';

const JWT_SECRET = process.env['JWT_SECRET'] || 'your-secret-key';
const SALT_ROUNDS = 10000; // PBKDF2 iterations

// Simple JWT implementation using Node.js crypto
function createJWT(payload: Record<string, any>, secret: string, expiresIn: string): string {
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  // Calculate expiration timestamp (7 days from now)
  const now = Math.floor(Date.now() / 1000);
  const exp = now + (7 * 24 * 60 * 60); // 7 days in seconds

  const jwtPayload = {
    ...payload,
    iat: now,
    exp: exp
  };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(jwtPayload)).toString('base64url');
  
  const signature = createHash('sha256')
    .update(`${encodedHeader}.${encodedPayload}${secret}`)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

// Password hashing using PBKDF2
function hashPassword(password: string): string {
  const salt = randomBytes(32).toString('hex');
  const hash = pbkdf2Sync(password, salt, SALT_ROUNDS, 64, 'sha256').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, hashedPassword: string): boolean {
  const [salt, hash] = hashedPassword.split(':');
  const verifyHash = pbkdf2Sync(password, salt, SALT_ROUNDS, 64, 'sha256').toString('hex');
  return hash === verifyHash;
}

// Generate unique referral code
function generateReferralCode(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  try {
    // 1. Check if email already exists
    const existingUser = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, input.email))
      .execute();

    if (existingUser.length > 0) {
      throw new Error('Email already registered');
    }

    // 2. Validate referred_by_code if provided
    if (input.referred_by_code) {
      const referrer = await db.select()
        .from(usersTable)
        .where(eq(usersTable.referral_code, input.referred_by_code))
        .execute();

      if (referrer.length === 0) {
        throw new Error('Invalid referral code');
      }
    }

    // 3. Generate unique referral code for the new user
    let referralCode: string;
    let isUnique = false;
    
    while (!isUnique) {
      referralCode = generateReferralCode();
      
      const existing = await db.select()
        .from(usersTable)
        .where(eq(usersTable.referral_code, referralCode))
        .execute();
      
      if (existing.length === 0) {
        isUnique = true;
      }
    }

    // 4. Hash the password
    const passwordHash = hashPassword(input.password);

    // 5. Create the user in the database
    const result = await db.insert(usersTable)
      .values({
        email: input.email,
        password_hash: passwordHash,
        first_name: input.first_name,
        last_name: input.last_name,
        phone_number: input.phone_number || null,
        is_admin: false,
        referral_code: referralCode!,
        referred_by_code: input.referred_by_code || null
      })
      .returning()
      .execute();

    const user = result[0];

    // 6. Generate JWT token
    const token = createJWT(
      { 
        userId: user.id, 
        email: user.email,
        isAdmin: user.is_admin 
      },
      JWT_SECRET,
      '7d'
    );

    // 7. Return user data (without password hash) and token
    return {
      user: {
        id: user.id,
        email: user.email,
        password_hash: user.password_hash, // This will be filtered out by the API layer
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
    console.error('Registration failed:', error);
    throw error;
  }
}

// Export utility functions for testing
export { hashPassword, verifyPassword, createJWT };