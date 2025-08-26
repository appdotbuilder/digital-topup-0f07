import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, transactionsTable } from '../db/schema';
import { type GetUserTransactionsInput } from '../schema';
import { getAllTransactions } from '../handlers/get_all_transactions';

describe('getAllTransactions', () => {
  let testUserId1: number;
  let testUserId2: number;
  let testProductId1: number;
  let testProductId2: number;

  beforeEach(async () => {
    await createDB();
    
    // Create test users
    const users = await db.insert(usersTable)
      .values([
        {
          email: 'user1@example.com',
          password_hash: 'hashedpassword1',
          first_name: 'John',
          last_name: 'Doe',
          referral_code: 'REF001',
          is_admin: false
        },
        {
          email: 'user2@example.com',
          password_hash: 'hashedpassword2',
          first_name: 'Jane',
          last_name: 'Smith',
          referral_code: 'REF002',
          is_admin: false
        }
      ])
      .returning()
      .execute();

    testUserId1 = users[0].id;
    testUserId2 = users[1].id;

    // Create test products
    const products = await db.insert(productsTable)
      .values([
        {
          name: 'Telkomsel 10K',
          description: 'Pulsa Telkomsel 10.000',
          category: 'PULSA',
          provider: 'Telkomsel',
          denomination: '10000',
          price: '10500',
          cost_price: '10200',
          is_active: true,
          sort_order: 1
        },
        {
          name: 'XL Data 1GB',
          description: 'Paket Data XL 1GB 30 Hari',
          category: 'DATA_PACKAGE',
          provider: 'XL',
          denomination: '1',
          price: '15000',
          cost_price: '14500',
          is_active: true,
          sort_order: 2
        }
      ])
      .returning()
      .execute();

    testProductId1 = products[0].id;
    testProductId2 = products[1].id;

    // Create test transactions
    await db.insert(transactionsTable)
      .values([
        {
          user_id: testUserId1,
          product_id: testProductId1,
          customer_identifier: '081234567890',
          amount: '10500',
          status: 'SUCCESS',
          provider_transaction_id: 'TRX123456789',
          provider_response: '{"status":"SUCCESS","message":"Transaction completed"}',
          notes: 'Test transaction 1'
        },
        {
          user_id: testUserId2,
          product_id: testProductId2,
          customer_identifier: '081987654321',
          amount: '15000',
          status: 'PENDING',
          provider_transaction_id: null,
          provider_response: null,
          notes: null
        },
        {
          user_id: testUserId1,
          product_id: testProductId2,
          customer_identifier: '081555666777',
          amount: '15000',
          status: 'FAILED',
          provider_transaction_id: 'TRX987654321',
          provider_response: '{"status":"FAILED","message":"Insufficient balance"}',
          notes: 'Failed transaction'
        }
      ])
      .execute();
  });

  afterEach(resetDB);

  it('should get all transactions without filters', async () => {
    const result = await getAllTransactions();

    expect(result).toHaveLength(3);
    
    // Verify first transaction (should be most recent due to DESC order)
    const transaction = result[0];
    expect(transaction.id).toBeDefined();
    expect(transaction.user_id).toBe(testUserId1);
    expect(transaction.product_id).toBe(testProductId2);
    expect(transaction.customer_identifier).toBe('081555666777');
    expect(transaction.amount).toBe(15000);
    expect(typeof transaction.amount).toBe('number');
    expect(transaction.status).toBe('FAILED');
    expect(transaction.provider_transaction_id).toBe('TRX987654321');
    expect(transaction.notes).toBe('Failed transaction');
    expect(transaction.created_at).toBeInstanceOf(Date);
    expect(transaction.updated_at).toBeInstanceOf(Date);

    // Verify product relation
    expect(transaction.product).toBeDefined();
    expect(transaction.product.id).toBe(testProductId2);
    expect(transaction.product.name).toBe('XL Data 1GB');
    expect(transaction.product.category).toBe('DATA_PACKAGE');
    expect(transaction.product.denomination).toBe(1);
    expect(typeof transaction.product.denomination).toBe('number');
    expect(transaction.product.price).toBe(15000);
    expect(typeof transaction.product.price).toBe('number');
    expect(transaction.product.cost_price).toBe(14500);
    expect(typeof transaction.product.cost_price).toBe('number');

    // Verify user relation
    expect(transaction.user).toBeDefined();
    expect(transaction.user.id).toBe(testUserId1);
    expect(transaction.user.email).toBe('user1@example.com');
    expect(transaction.user.first_name).toBe('John');
    expect(transaction.user.last_name).toBe('Doe');
  });

  it('should filter transactions by user_id', async () => {
    const input: GetUserTransactionsInput = {
      user_id: testUserId1
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(2);
    result.forEach(transaction => {
      expect(transaction.user_id).toBe(testUserId1);
      expect(transaction.user.id).toBe(testUserId1);
      expect(transaction.user.email).toBe('user1@example.com');
    });
  });

  it('should filter transactions by status', async () => {
    const input: GetUserTransactionsInput = {
      status: 'SUCCESS'
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('SUCCESS');
    expect(result[0].provider_transaction_id).toBe('TRX123456789');
    expect(result[0].notes).toBe('Test transaction 1');
  });

  it('should filter transactions by both user_id and status', async () => {
    const input: GetUserTransactionsInput = {
      user_id: testUserId1,
      status: 'FAILED'
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(1);
    expect(result[0].user_id).toBe(testUserId1);
    expect(result[0].status).toBe('FAILED');
    expect(result[0].customer_identifier).toBe('081555666777');
  });

  it('should apply limit and offset correctly', async () => {
    const input: GetUserTransactionsInput = {
      limit: 2,
      offset: 1
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(2);
    
    // Should skip the first (most recent) transaction and return the next 2
    expect(result[0].status).toBe('PENDING');
    expect(result[1].status).toBe('SUCCESS');
  });

  it('should use default limit when not specified', async () => {
    // Create additional transactions to test default limit
    const additionalTransactions = Array.from({ length: 60 }, (_, i) => ({
      user_id: testUserId1,
      product_id: testProductId1,
      customer_identifier: `08100${i.toString().padStart(4, '0')}`,
      amount: '10500',
      status: 'SUCCESS' as const,
      provider_transaction_id: `TRX${i}`,
      provider_response: '{"status":"SUCCESS"}',
      notes: `Transaction ${i}`
    }));

    await db.insert(transactionsTable)
      .values(additionalTransactions)
      .execute();

    const result = await getAllTransactions();

    // Should return default limit of 50
    expect(result).toHaveLength(50);
  });

  it('should order transactions by created_at DESC', async () => {
    const result = await getAllTransactions();

    expect(result).toHaveLength(3);
    
    // Verify order (most recent first)
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].created_at >= result[i].created_at).toBe(true);
    }
  });

  it('should handle empty results', async () => {
    const input: GetUserTransactionsInput = {
      status: 'CANCELLED' // No transactions with this status
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(0);
    expect(Array.isArray(result)).toBe(true);
  });

  it('should handle non-existent user_id', async () => {
    const input: GetUserTransactionsInput = {
      user_id: 99999 // Non-existent user
    };

    const result = await getAllTransactions(input);

    expect(result).toHaveLength(0);
  });

  it('should convert all numeric fields correctly', async () => {
    const result = await getAllTransactions();

    expect(result).toHaveLength(3);
    
    result.forEach(transaction => {
      // Transaction numeric fields
      expect(typeof transaction.amount).toBe('number');
      expect(transaction.amount).toBeGreaterThan(0);
      
      // Product numeric fields
      expect(typeof transaction.product.denomination).toBe('number');
      expect(typeof transaction.product.price).toBe('number');
      expect(typeof transaction.product.cost_price).toBe('number');
      expect(transaction.product.denomination).toBeGreaterThan(0);
      expect(transaction.product.price).toBeGreaterThan(0);
      expect(transaction.product.cost_price).toBeGreaterThan(0);
    });
  });
});