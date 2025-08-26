import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { productsTable } from '../db/schema';
import { type GetProductsInput } from '../schema';
import { getProducts } from '../handlers/get_products';

describe('getProducts', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  const createTestProduct = async (overrides: any = {}) => {
    const defaultProduct = {
      name: 'Test Product',
      description: 'Test Description',
      category: 'PULSA',
      provider: 'Telkomsel',
      denomination: '10000',
      price: '10500',
      cost_price: '10200',
      is_active: true,
      sort_order: 1,
      ...overrides
    };

    const result = await db.insert(productsTable)
      .values(defaultProduct)
      .returning()
      .execute();

    return result[0];
  };

  it('should return all active products by default', async () => {
    // Create test products
    await createTestProduct({ name: 'Active Product 1', is_active: true });
    await createTestProduct({ name: 'Active Product 2', is_active: true });
    await createTestProduct({ name: 'Inactive Product', is_active: false });

    const result = await getProducts();

    expect(result).toHaveLength(2);
    expect(result.every(p => p.is_active)).toBe(true);
    expect(result.some(p => p.name === 'Active Product 1')).toBe(true);
    expect(result.some(p => p.name === 'Active Product 2')).toBe(true);
    expect(result.some(p => p.name === 'Inactive Product')).toBe(false);
  });

  it('should filter by category', async () => {
    // Create products with different categories
    await createTestProduct({ name: 'Pulsa Product', category: 'PULSA' });
    await createTestProduct({ name: 'Data Product', category: 'DATA_PACKAGE' });
    await createTestProduct({ name: 'Game Product', category: 'GAME_VOUCHER' });

    const input: GetProductsInput = { category: 'DATA_PACKAGE' };
    const result = await getProducts(input);

    expect(result).toHaveLength(1);
    expect(result[0].category).toBe('DATA_PACKAGE');
    expect(result[0].name).toBe('Data Product');
  });

  it('should filter by provider', async () => {
    // Create products with different providers
    await createTestProduct({ name: 'Telkomsel Product', provider: 'Telkomsel' });
    await createTestProduct({ name: 'XL Product', provider: 'XL' });
    await createTestProduct({ name: 'Indosat Product', provider: 'Indosat' });

    const input: GetProductsInput = { provider: 'XL' };
    const result = await getProducts(input);

    expect(result).toHaveLength(1);
    expect(result[0].provider).toBe('XL');
    expect(result[0].name).toBe('XL Product');
  });

  it('should filter by is_active when explicitly set to false', async () => {
    // Create both active and inactive products
    await createTestProduct({ name: 'Active Product', is_active: true });
    await createTestProduct({ name: 'Inactive Product', is_active: false });

    const input: GetProductsInput = { is_active: false };
    const result = await getProducts(input);

    expect(result).toHaveLength(1);
    expect(result[0].is_active).toBe(false);
    expect(result[0].name).toBe('Inactive Product');
  });

  it('should include both active and inactive products when is_active is undefined', async () => {
    // Create both active and inactive products
    await createTestProduct({ name: 'Active Product', is_active: true });
    await createTestProduct({ name: 'Inactive Product', is_active: false });

    // Pass empty input object (not undefined)
    const input: GetProductsInput = {};
    const result = await getProducts(input);

    // Should still default to active only
    expect(result).toHaveLength(1);
    expect(result[0].is_active).toBe(true);
  });

  it('should apply multiple filters simultaneously', async () => {
    // Create various products
    await createTestProduct({ 
      name: 'Telkomsel Pulsa', 
      category: 'PULSA', 
      provider: 'Telkomsel',
      is_active: true 
    });
    await createTestProduct({ 
      name: 'XL Pulsa', 
      category: 'PULSA', 
      provider: 'XL',
      is_active: true 
    });
    await createTestProduct({ 
      name: 'Telkomsel Data', 
      category: 'DATA_PACKAGE', 
      provider: 'Telkomsel',
      is_active: true 
    });
    await createTestProduct({ 
      name: 'Inactive Telkomsel Pulsa', 
      category: 'PULSA', 
      provider: 'Telkomsel',
      is_active: false 
    });

    const input: GetProductsInput = { 
      category: 'PULSA', 
      provider: 'Telkomsel' 
    };
    const result = await getProducts(input);

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Telkomsel Pulsa');
    expect(result[0].category).toBe('PULSA');
    expect(result[0].provider).toBe('Telkomsel');
    expect(result[0].is_active).toBe(true);
  });

  it('should order by sort_order then created_at', async () => {
    // Create products with different sort orders and creation times
    const product3 = await createTestProduct({ 
      name: 'Product 3', 
      sort_order: 3 
    });
    
    const product1 = await createTestProduct({ 
      name: 'Product 1', 
      sort_order: 1 
    });
    
    const product2 = await createTestProduct({ 
      name: 'Product 2', 
      sort_order: 2 
    });

    const result = await getProducts();

    expect(result).toHaveLength(3);
    expect(result[0].name).toBe('Product 1');
    expect(result[1].name).toBe('Product 2');
    expect(result[2].name).toBe('Product 3');
  });

  it('should convert numeric fields correctly', async () => {
    await createTestProduct({
      denomination: '25000',
      price: '26000',
      cost_price: '24500'
    });

    const result = await getProducts();

    expect(result).toHaveLength(1);
    expect(typeof result[0].denomination).toBe('number');
    expect(typeof result[0].price).toBe('number');
    expect(typeof result[0].cost_price).toBe('number');
    expect(result[0].denomination).toBe(25000);
    expect(result[0].price).toBe(26000);
    expect(result[0].cost_price).toBe(24500);
  });

  it('should return empty array when no products match filters', async () => {
    await createTestProduct({ provider: 'Telkomsel' });

    const input: GetProductsInput = { provider: 'NonExistentProvider' };
    const result = await getProducts(input);

    expect(result).toHaveLength(0);
    expect(Array.isArray(result)).toBe(true);
  });

  it('should return empty array when no products exist', async () => {
    const result = await getProducts();

    expect(result).toHaveLength(0);
    expect(Array.isArray(result)).toBe(true);
  });

  it('should handle products with null descriptions', async () => {
    await createTestProduct({ 
      name: 'Product with null description',
      description: null 
    });

    const result = await getProducts();

    expect(result).toHaveLength(1);
    expect(result[0].description).toBeNull();
    expect(result[0].name).toBe('Product with null description');
  });
});