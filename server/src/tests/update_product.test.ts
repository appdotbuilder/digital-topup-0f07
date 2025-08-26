import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { productsTable } from '../db/schema';
import { type UpdateProductInput, type Product } from '../schema';
import { updateProduct } from '../handlers/update_product';
import { eq } from 'drizzle-orm';

// Test data for creating a product
const createTestProduct = async (): Promise<Product> => {
  const result = await db.insert(productsTable)
    .values({
      name: 'Test Product',
      description: 'Original description',
      category: 'PULSA',
      provider: 'Telkomsel',
      denomination: '10000',
      price: '10500',
      cost_price: '10200',
      is_active: true,
      sort_order: 1
    })
    .returning()
    .execute();

  const product = result[0];
  return {
    ...product,
    denomination: parseFloat(product.denomination),
    price: parseFloat(product.price),
    cost_price: parseFloat(product.cost_price)
  };
};

describe('updateProduct', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should update all product fields', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      name: 'Updated Product',
      description: 'Updated description',
      category: 'DATA_PACKAGE',
      provider: 'XL',
      denomination: 20000,
      price: 21000,
      cost_price: 20500,
      is_active: false,
      sort_order: 10
    };

    const result = await updateProduct(updateInput);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(testProduct.id);
    expect(result!.name).toEqual('Updated Product');
    expect(result!.description).toEqual('Updated description');
    expect(result!.category).toEqual('DATA_PACKAGE');
    expect(result!.provider).toEqual('XL');
    expect(result!.denomination).toEqual(20000);
    expect(result!.price).toEqual(21000);
    expect(result!.cost_price).toEqual(20500);
    expect(result!.is_active).toEqual(false);
    expect(result!.sort_order).toEqual(10);
    expect(result!.created_at).toEqual(testProduct.created_at);
    expect(result!.updated_at).toBeInstanceOf(Date);
    expect(result!.updated_at.getTime()).toBeGreaterThan(testProduct.updated_at.getTime());
  });

  it('should perform partial update with only provided fields', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      name: 'Partially Updated Product',
      price: 15000
    };

    const result = await updateProduct(updateInput);

    expect(result).not.toBeNull();
    expect(result!.name).toEqual('Partially Updated Product');
    expect(result!.price).toEqual(15000);
    // Unchanged fields should remain the same
    expect(result!.description).toEqual('Original description');
    expect(result!.category).toEqual('PULSA');
    expect(result!.provider).toEqual('Telkomsel');
    expect(result!.denomination).toEqual(10000);
    expect(result!.cost_price).toEqual(10200);
    expect(result!.is_active).toEqual(true);
    expect(result!.sort_order).toEqual(1);
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should save updated product to database', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      name: 'Database Updated Product',
      denomination: 5000
    };

    await updateProduct(updateInput);

    // Verify changes were persisted to database
    const products = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, testProduct.id))
      .execute();

    expect(products).toHaveLength(1);
    const dbProduct = products[0];
    expect(dbProduct.name).toEqual('Database Updated Product');
    expect(parseFloat(dbProduct.denomination)).toEqual(5000);
    expect(dbProduct.updated_at).toBeInstanceOf(Date);
  });

  it('should return null for non-existent product', async () => {
    const updateInput: UpdateProductInput = {
      id: 999999, // Non-existent ID
      name: 'Non-existent Product'
    };

    const result = await updateProduct(updateInput);

    expect(result).toBeNull();
  });

  it('should handle null description update', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      description: null
    };

    const result = await updateProduct(updateInput);

    expect(result).not.toBeNull();
    expect(result!.description).toBeNull();
  });

  it('should handle boolean field updates correctly', async () => {
    const testProduct = await createTestProduct();

    // Test setting to false
    const updateInput1: UpdateProductInput = {
      id: testProduct.id,
      is_active: false
    };

    const result1 = await updateProduct(updateInput1);
    expect(result1!.is_active).toEqual(false);

    // Test setting back to true
    const updateInput2: UpdateProductInput = {
      id: testProduct.id,
      is_active: true
    };

    const result2 = await updateProduct(updateInput2);
    expect(result2!.is_active).toEqual(true);
  });

  it('should handle numeric field type conversions correctly', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      denomination: 25000.50,
      price: 26000.75,
      cost_price: 25500.25
    };

    const result = await updateProduct(updateInput);

    expect(result).not.toBeNull();
    expect(typeof result!.denomination).toBe('number');
    expect(typeof result!.price).toBe('number');
    expect(typeof result!.cost_price).toBe('number');
    expect(result!.denomination).toEqual(25000.50);
    expect(result!.price).toEqual(26000.75);
    expect(result!.cost_price).toEqual(25500.25);
  });

  it('should update sort_order correctly including zero values', async () => {
    const testProduct = await createTestProduct();

    const updateInput: UpdateProductInput = {
      id: testProduct.id,
      sort_order: 0
    };

    const result = await updateProduct(updateInput);

    expect(result).not.toBeNull();
    expect(result!.sort_order).toEqual(0);
  });

  it('should handle all product categories', async () => {
    const testProduct = await createTestProduct();

    const categories = ['PULSA', 'DATA_PACKAGE', 'PLN_TOKEN', 'GAME_VOUCHER', 'POSTPAID'] as const;

    for (const category of categories) {
      const updateInput: UpdateProductInput = {
        id: testProduct.id,
        category: category
      };

      const result = await updateProduct(updateInput);
      expect(result!.category).toEqual(category);
    }
  });
});