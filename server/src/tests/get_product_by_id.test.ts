import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { productsTable } from '../db/schema';
import { getProductById } from '../handlers/get_product_by_id';
import { type Product } from '../schema';

// Test product data
const testProductData = {
  name: 'Telkomsel 10K',
  description: 'Pulsa Telkomsel 10.000',
  category: 'PULSA' as const,
  provider: 'Telkomsel',
  denomination: '10000.00', // String format for numeric column
  price: '10500.00',
  cost_price: '10200.00',
  is_active: true,
  sort_order: 1
};

const inactiveProductData = {
  name: 'Inactive Product',
  description: 'This product is inactive',
  category: 'DATA_PACKAGE' as const,
  provider: 'XL',
  denomination: '5000.00',
  price: '5500.00',
  cost_price: '5200.00',
  is_active: false,
  sort_order: 2
};

describe('getProductById', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return product when found', async () => {
    // Insert test product
    const insertedProducts = await db.insert(productsTable)
      .values(testProductData)
      .returning()
      .execute();

    const insertedProduct = insertedProducts[0];
    const result = await getProductById(insertedProduct.id);

    // Should return the product with proper type conversions
    expect(result).not.toBeNull();
    expect(result!.id).toBe(insertedProduct.id);
    expect(result!.name).toBe('Telkomsel 10K');
    expect(result!.description).toBe('Pulsa Telkomsel 10.000');
    expect(result!.category).toBe('PULSA');
    expect(result!.provider).toBe('Telkomsel');
    expect(result!.denomination).toBe(10000);
    expect(result!.price).toBe(10500);
    expect(result!.cost_price).toBe(10200);
    expect(result!.is_active).toBe(true);
    expect(result!.sort_order).toBe(1);
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);

    // Verify numeric types are correctly converted
    expect(typeof result!.denomination).toBe('number');
    expect(typeof result!.price).toBe('number');
    expect(typeof result!.cost_price).toBe('number');
  });

  it('should return null when product not found', async () => {
    const result = await getProductById(999);
    expect(result).toBeNull();
  });

  it('should return inactive products (no filtering by is_active)', async () => {
    // Insert inactive product
    const insertedProducts = await db.insert(productsTable)
      .values(inactiveProductData)
      .returning()
      .execute();

    const insertedProduct = insertedProducts[0];
    const result = await getProductById(insertedProduct.id);

    // Should return inactive product
    expect(result).not.toBeNull();
    expect(result!.is_active).toBe(false);
    expect(result!.name).toBe('Inactive Product');
  });

  it('should handle products with null description', async () => {
    // Insert product without description
    const productWithoutDescription = {
      ...testProductData,
      description: null
    };

    const insertedProducts = await db.insert(productsTable)
      .values(productWithoutDescription)
      .returning()
      .execute();

    const insertedProduct = insertedProducts[0];
    const result = await getProductById(insertedProduct.id);

    expect(result).not.toBeNull();
    expect(result!.description).toBeNull();
  });

  it('should handle decimal precision correctly', async () => {
    // Insert product with precise decimal values
    const preciseProductData = {
      ...testProductData,
      denomination: '9999.99',
      price: '10499.50',
      cost_price: '9850.75'
    };

    const insertedProducts = await db.insert(productsTable)
      .values(preciseProductData)
      .returning()
      .execute();

    const insertedProduct = insertedProducts[0];
    const result = await getProductById(insertedProduct.id);

    expect(result).not.toBeNull();
    expect(result!.denomination).toBe(9999.99);
    expect(result!.price).toBe(10499.50);
    expect(result!.cost_price).toBe(9850.75);
  });

  it('should return products with different categories', async () => {
    // Test different product categories
    const gameVoucherProduct = {
      name: 'Steam Wallet 100K',
      description: 'Steam Wallet 100.000',
      category: 'GAME_VOUCHER' as const,
      provider: 'Steam',
      denomination: '100000.00',
      price: '105000.00',
      cost_price: '102000.00',
      is_active: true,
      sort_order: 5
    };

    const insertedProducts = await db.insert(productsTable)
      .values(gameVoucherProduct)
      .returning()
      .execute();

    const insertedProduct = insertedProducts[0];
    const result = await getProductById(insertedProduct.id);

    expect(result).not.toBeNull();
    expect(result!.category).toBe('GAME_VOUCHER');
    expect(result!.provider).toBe('Steam');
    expect(result!.denomination).toBe(100000);
  });
});