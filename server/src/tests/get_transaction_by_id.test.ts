import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, transactionsTable } from '../db/schema';
import { getTransactionById } from '../handlers/get_transaction_by_id';

describe('getTransactionById', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;
  let testAdminId: number;
  let testProductId: number;
  let testTransactionId: number;

  beforeEach(async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'user@test.com',
        password_hash: 'hashed_password',
        first_name: 'John',
        last_name: 'Doe',
        phone_number: '081234567890',
        is_admin: false,
        referral_code: 'USER123',
        referred_by_code: null
      })
      .returning()
      .execute();
    testUserId = userResult[0].id;

    // Create test admin user
    const adminResult = await db.insert(usersTable)
      .values({
        email: 'admin@test.com',
        password_hash: 'hashed_password',
        first_name: 'Admin',
        last_name: 'User',
        phone_number: '081234567891',
        is_admin: true,
        referral_code: 'ADMIN123',
        referred_by_code: null
      })
      .returning()
      .execute();
    testAdminId = adminResult[0].id;

    // Create test product
    const productResult = await db.insert(productsTable)
      .values({
        name: 'Telkomsel 10K',
        description: 'Pulsa Telkomsel 10.000',
        category: 'PULSA',
        provider: 'Telkomsel',
        denomination: '10000.00',
        price: '10500.00',
        cost_price: '10200.00',
        is_active: true,
        sort_order: 1
      })
      .returning()
      .execute();
    testProductId = productResult[0].id;

    // Create test transaction
    const transactionResult = await db.insert(transactionsTable)
      .values({
        user_id: testUserId,
        product_id: testProductId,
        customer_identifier: '081234567890',
        amount: '10500.00',
        status: 'SUCCESS',
        provider_transaction_id: 'TRX123456789',
        provider_response: '{"status":"SUCCESS","message":"Transaction completed"}',
        notes: 'Test transaction'
      })
      .returning()
      .execute();
    testTransactionId = transactionResult[0].id;
  });

  it('should return transaction details for owner', async () => {
    const result = await getTransactionById(testUserId, testTransactionId, false);

    expect(result).not.toBeNull();
    expect(result!.id).toBe(testTransactionId);
    expect(result!.user_id).toBe(testUserId);
    expect(result!.product_id).toBe(testProductId);
    expect(result!.customer_identifier).toBe('081234567890');
    expect(result!.amount).toBe(10500);
    expect(typeof result!.amount).toBe('number');
    expect(result!.status).toBe('SUCCESS');
    expect(result!.provider_transaction_id).toBe('TRX123456789');
    expect(result!.provider_response).toBe('{"status":"SUCCESS","message":"Transaction completed"}');
    expect(result!.notes).toBe('Test transaction');
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);

    // Check product details
    expect(result!.product).toBeDefined();
    expect(result!.product.id).toBe(testProductId);
    expect(result!.product.name).toBe('Telkomsel 10K');
    expect(result!.product.description).toBe('Pulsa Telkomsel 10.000');
    expect(result!.product.category).toBe('PULSA');
    expect(result!.product.provider).toBe('Telkomsel');
    expect(result!.product.denomination).toBe(10000);
    expect(result!.product.price).toBe(10500);
    expect(result!.product.cost_price).toBe(10200);
    expect(typeof result!.product.denomination).toBe('number');
    expect(typeof result!.product.price).toBe('number');
    expect(typeof result!.product.cost_price).toBe('number');
    expect(result!.product.is_active).toBe(true);
    expect(result!.product.sort_order).toBe(1);

    // Check user details (limited for security)
    expect(result!.user).toBeDefined();
    expect(result!.user.id).toBe(testUserId);
    expect(result!.user.email).toBe('user@test.com');
    expect(result!.user.first_name).toBe('John');
    expect(result!.user.last_name).toBe('Doe');
  });

  it('should return transaction details for admin', async () => {
    const result = await getTransactionById(testAdminId, testTransactionId, true);

    expect(result).not.toBeNull();
    expect(result!.id).toBe(testTransactionId);
    expect(result!.user_id).toBe(testUserId); // Transaction belongs to regular user
    expect(result!.amount).toBe(10500);
    expect(typeof result!.amount).toBe('number');

    // Admin should see complete transaction details including product and user info
    expect(result!.product).toBeDefined();
    expect(result!.user).toBeDefined();
    expect(result!.user.id).toBe(testUserId); // Should show transaction owner, not admin
  });

  it('should return null for non-owner trying to access transaction', async () => {
    // Create another user
    const otherUserResult = await db.insert(usersTable)
      .values({
        email: 'other@test.com',
        password_hash: 'hashed_password',
        first_name: 'Other',
        last_name: 'User',
        phone_number: '081234567892',
        is_admin: false,
        referral_code: 'OTHER123',
        referred_by_code: null
      })
      .returning()
      .execute();

    const result = await getTransactionById(otherUserResult[0].id, testTransactionId, false);
    expect(result).toBeNull();
  });

  it('should return null for non-existent transaction', async () => {
    const result = await getTransactionById(testUserId, 99999, false);
    expect(result).toBeNull();
  });

  it('should return null for admin accessing non-existent transaction', async () => {
    const result = await getTransactionById(testAdminId, 99999, true);
    expect(result).toBeNull();
  });

  it('should handle transactions with null optional fields', async () => {
    // Create transaction with minimal data
    const minimalTransactionResult = await db.insert(transactionsTable)
      .values({
        user_id: testUserId,
        product_id: testProductId,
        customer_identifier: '081234567890',
        amount: '5000.00',
        status: 'PENDING',
        provider_transaction_id: null,
        provider_response: null,
        notes: null
      })
      .returning()
      .execute();

    const result = await getTransactionById(testUserId, minimalTransactionResult[0].id, false);

    expect(result).not.toBeNull();
    expect(result!.amount).toBe(5000);
    expect(result!.status).toBe('PENDING');
    expect(result!.provider_transaction_id).toBeNull();
    expect(result!.provider_response).toBeNull();
    expect(result!.notes).toBeNull();
  });

  it('should handle products with null description', async () => {
    // Create product with null description
    const productResult = await db.insert(productsTable)
      .values({
        name: 'XL 5K',
        description: null,
        category: 'PULSA',
        provider: 'XL',
        denomination: '5000.00',
        price: '5200.00',
        cost_price: '5100.00',
        is_active: true,
        sort_order: 2
      })
      .returning()
      .execute();

    // Create transaction with this product
    const transactionResult = await db.insert(transactionsTable)
      .values({
        user_id: testUserId,
        product_id: productResult[0].id,
        customer_identifier: '081234567890',
        amount: '5200.00',
        status: 'SUCCESS'
      })
      .returning()
      .execute();

    const result = await getTransactionById(testUserId, transactionResult[0].id, false);

    expect(result).not.toBeNull();
    expect(result!.product.description).toBeNull();
    expect(result!.product.name).toBe('XL 5K');
  });

  it('should correctly convert all numeric fields', async () => {
    const result = await getTransactionById(testUserId, testTransactionId, false);

    expect(result).not.toBeNull();
    
    // Transaction numeric fields
    expect(typeof result!.amount).toBe('number');
    expect(result!.amount).toBe(10500);
    
    // Product numeric fields
    expect(typeof result!.product.denomination).toBe('number');
    expect(typeof result!.product.price).toBe('number');
    expect(typeof result!.product.cost_price).toBe('number');
    expect(result!.product.denomination).toBe(10000);
    expect(result!.product.price).toBe(10500);
    expect(result!.product.cost_price).toBe(10200);
  });
});