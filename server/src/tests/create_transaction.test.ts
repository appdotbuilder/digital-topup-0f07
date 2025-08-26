import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, productsTable, transactionsTable } from '../db/schema';
import { type CreateTransactionInput } from '../schema';
import { createTransaction } from '../handlers/create_transaction';
import { eq } from 'drizzle-orm';

describe('createTransaction', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data
  let testUserId: number;
  let testProductId: number;
  let inactiveProductId: number;

  const testInput: CreateTransactionInput = {
    product_id: 0, // Will be set in beforeEach
    customer_identifier: '081234567890',
    notes: 'Test transaction'
  };

  beforeEach(async () => {
    // Create test user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        password_hash: 'hashed_password',
        first_name: 'Test',
        last_name: 'User',
        phone_number: '081234567890',
        is_admin: false,
        referral_code: 'TEST123',
        referred_by_code: null
      })
      .returning()
      .execute();

    testUserId = userResult[0].id;

    // Create active test product
    const activeProductResult = await db.insert(productsTable)
      .values({
        name: 'Pulsa 10k',
        description: 'Pulsa Telkomsel 10,000',
        category: 'PULSA',
        provider: 'Telkomsel',
        denomination: '10000',
        price: '11000', // 11k selling price
        cost_price: '9500', // 9.5k cost
        is_active: true,
        sort_order: 1
      })
      .returning()
      .execute();

    testProductId = activeProductResult[0].id;

    // Create inactive test product
    const inactiveProductResult = await db.insert(productsTable)
      .values({
        name: 'Inactive Product',
        description: 'This product is inactive',
        category: 'DATA_PACKAGE',
        provider: 'XL',
        denomination: '5000',
        price: '6000',
        cost_price: '5500',
        is_active: false,
        sort_order: 2
      })
      .returning()
      .execute();

    inactiveProductId = inactiveProductResult[0].id;

    // Update test input with valid product ID
    testInput.product_id = testProductId;
  });

  it('should create a transaction successfully', async () => {
    const result = await createTransaction(testUserId, testInput);

    // Basic field validation
    expect(result.user_id).toEqual(testUserId);
    expect(result.product_id).toEqual(testProductId);
    expect(result.customer_identifier).toEqual('081234567890');
    expect(result.amount).toEqual(11000); // Should match product price
    expect(result.status).toEqual('PENDING');
    expect(result.notes).toEqual('Test transaction');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.provider_transaction_id).toBeNull();
    expect(result.provider_response).toBeNull();

    // Verify numeric type
    expect(typeof result.amount).toBe('number');
  });

  it('should save transaction to database', async () => {
    const result = await createTransaction(testUserId, testInput);

    // Query database to verify transaction was saved
    const transactions = await db.select()
      .from(transactionsTable)
      .where(eq(transactionsTable.id, result.id))
      .execute();

    expect(transactions).toHaveLength(1);
    const savedTransaction = transactions[0];

    expect(savedTransaction.user_id).toEqual(testUserId);
    expect(savedTransaction.product_id).toEqual(testProductId);
    expect(savedTransaction.customer_identifier).toEqual('081234567890');
    expect(parseFloat(savedTransaction.amount)).toEqual(11000);
    expect(savedTransaction.status).toEqual('PENDING');
    expect(savedTransaction.notes).toEqual('Test transaction');
    expect(savedTransaction.created_at).toBeInstanceOf(Date);
    expect(savedTransaction.updated_at).toBeInstanceOf(Date);
  });

  it('should handle transaction without notes', async () => {
    const inputWithoutNotes: CreateTransactionInput = {
      product_id: testProductId,
      customer_identifier: '081234567890'
      // notes is optional
    };

    const result = await createTransaction(testUserId, inputWithoutNotes);

    expect(result.user_id).toEqual(testUserId);
    expect(result.product_id).toEqual(testProductId);
    expect(result.customer_identifier).toEqual('081234567890');
    expect(result.amount).toEqual(11000);
    expect(result.status).toEqual('PENDING');
    expect(result.notes).toBeNull();
  });

  it('should throw error for non-existent product', async () => {
    const invalidInput: CreateTransactionInput = {
      product_id: 99999, // Non-existent product ID
      customer_identifier: '081234567890',
      notes: 'Test transaction'
    };

    await expect(createTransaction(testUserId, invalidInput))
      .rejects.toThrow(/product not found/i);
  });

  it('should throw error for inactive product', async () => {
    const inactiveInput: CreateTransactionInput = {
      product_id: inactiveProductId,
      customer_identifier: '081234567890',
      notes: 'Test transaction'
    };

    await expect(createTransaction(testUserId, inactiveInput))
      .rejects.toThrow(/product is not active/i);
  });

  it('should create multiple transactions for same user', async () => {
    // Create first transaction
    const result1 = await createTransaction(testUserId, testInput);
    
    // Create second transaction with different customer identifier
    const input2: CreateTransactionInput = {
      product_id: testProductId,
      customer_identifier: '085678901234',
      notes: 'Second transaction'
    };
    
    const result2 = await createTransaction(testUserId, input2);

    // Verify both transactions exist
    expect(result1.id).not.toEqual(result2.id);
    expect(result1.customer_identifier).toEqual('081234567890');
    expect(result2.customer_identifier).toEqual('085678901234');
    
    // Query database to verify both are saved
    const transactions = await db.select()
      .from(transactionsTable)
      .where(eq(transactionsTable.user_id, testUserId))
      .execute();

    expect(transactions).toHaveLength(2);
  });

  it('should use correct product price for amount', async () => {
    // Create a product with different price
    const expensiveProductResult = await db.insert(productsTable)
      .values({
        name: 'Pulsa 50k',
        description: 'Pulsa Telkomsel 50,000',
        category: 'PULSA',
        provider: 'Telkomsel',
        denomination: '50000',
        price: '52000', // 52k selling price
        cost_price: '49500',
        is_active: true,
        sort_order: 3
      })
      .returning()
      .execute();

    const expensiveInput: CreateTransactionInput = {
      product_id: expensiveProductResult[0].id,
      customer_identifier: '081234567890',
      notes: 'Expensive transaction'
    };

    const result = await createTransaction(testUserId, expensiveInput);

    expect(result.amount).toEqual(52000); // Should use the expensive product's price
    expect(typeof result.amount).toBe('number');
  });
});