import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { productsTable } from '../db/schema';
import { type CreateProductInput, type ProductCategory } from '../schema';
import { createProduct } from '../handlers/create_product';
import { eq } from 'drizzle-orm';

// Test input with all required fields
const testInput: CreateProductInput = {
  name: 'Telkomsel 10K Pulsa',
  description: 'Pulsa Telkomsel 10,000 rupiah',
  category: 'PULSA' as ProductCategory,
  provider: 'Telkomsel',
  denomination: 10000,
  price: 11000,
  cost_price: 9500,
  is_active: true,
  sort_order: 1
};

// Minimal test input (testing defaults)
const minimalInput: CreateProductInput = {
  name: 'XL Data Package',
  category: 'DATA_PACKAGE' as ProductCategory,
  provider: 'XL',
  denomination: 5000,
  price: 5500,
  cost_price: 4800
};

describe('createProduct', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a product with all fields', async () => {
    const result = await createProduct(testInput);

    // Verify all field values
    expect(result.name).toEqual('Telkomsel 10K Pulsa');
    expect(result.description).toEqual('Pulsa Telkomsel 10,000 rupiah');
    expect(result.category).toEqual('PULSA');
    expect(result.provider).toEqual('Telkomsel');
    expect(result.denomination).toEqual(10000);
    expect(result.price).toEqual(11000);
    expect(result.cost_price).toEqual(9500);
    expect(result.is_active).toEqual(true);
    expect(result.sort_order).toEqual(1);
    
    // Verify auto-generated fields
    expect(result.id).toBeDefined();
    expect(typeof result.id).toEqual('number');
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);

    // Verify numeric fields are proper numbers
    expect(typeof result.denomination).toEqual('number');
    expect(typeof result.price).toEqual('number');
    expect(typeof result.cost_price).toEqual('number');
  });

  it('should create a product with default values for optional fields', async () => {
    const result = await createProduct(minimalInput);

    // Verify required fields
    expect(result.name).toEqual('XL Data Package');
    expect(result.category).toEqual('DATA_PACKAGE');
    expect(result.provider).toEqual('XL');
    expect(result.denomination).toEqual(5000);
    expect(result.price).toEqual(5500);
    expect(result.cost_price).toEqual(4800);

    // Verify default values are applied
    expect(result.description).toBeNull();
    expect(result.is_active).toEqual(true);
    expect(result.sort_order).toEqual(0);
    
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save product to database correctly', async () => {
    const result = await createProduct(testInput);

    // Query the database to verify product was saved
    const products = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, result.id))
      .execute();

    expect(products).toHaveLength(1);
    
    const savedProduct = products[0];
    expect(savedProduct.name).toEqual('Telkomsel 10K Pulsa');
    expect(savedProduct.description).toEqual('Pulsa Telkomsel 10,000 rupiah');
    expect(savedProduct.category).toEqual('PULSA');
    expect(savedProduct.provider).toEqual('Telkomsel');
    
    // Verify numeric fields are stored as strings in database but parsed correctly
    expect(parseFloat(savedProduct.denomination)).toEqual(10000);
    expect(parseFloat(savedProduct.price)).toEqual(11000);
    expect(parseFloat(savedProduct.cost_price)).toEqual(9500);
    
    expect(savedProduct.is_active).toEqual(true);
    expect(savedProduct.sort_order).toEqual(1);
    expect(savedProduct.created_at).toBeInstanceOf(Date);
    expect(savedProduct.updated_at).toBeInstanceOf(Date);
  });

  it('should handle different product categories correctly', async () => {
    const gameVoucherInput: CreateProductInput = {
      name: 'Mobile Legends 100 Diamonds',
      category: 'GAME_VOUCHER' as ProductCategory,
      provider: 'Moonton',
      denomination: 100,
      price: 25000,
      cost_price: 22000
    };

    const result = await createProduct(gameVoucherInput);

    expect(result.name).toEqual('Mobile Legends 100 Diamonds');
    expect(result.category).toEqual('GAME_VOUCHER');
    expect(result.provider).toEqual('Moonton');
    expect(result.denomination).toEqual(100);
    expect(result.price).toEqual(25000);
    expect(result.cost_price).toEqual(22000);
    expect(result.is_active).toEqual(true); // Default value
    expect(result.sort_order).toEqual(0); // Default value
  });

  it('should handle PLN token products correctly', async () => {
    const plnInput: CreateProductInput = {
      name: 'PLN Token 50K',
      description: 'Token listrik PLN 50,000 rupiah',
      category: 'PLN_TOKEN' as ProductCategory,
      provider: 'PLN',
      denomination: 50000,
      price: 51500,
      cost_price: 49000,
      is_active: false,
      sort_order: 10
    };

    const result = await createProduct(plnInput);

    expect(result.category).toEqual('PLN_TOKEN');
    expect(result.provider).toEqual('PLN');
    expect(result.denomination).toEqual(50000);
    expect(result.is_active).toEqual(false);
    expect(result.sort_order).toEqual(10);

    // Verify it's saved in database
    const savedProducts = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, result.id))
      .execute();

    expect(savedProducts).toHaveLength(1);
    expect(savedProducts[0].category).toEqual('PLN_TOKEN');
    expect(savedProducts[0].is_active).toEqual(false);
  });

  it('should handle decimal amounts correctly', async () => {
    const decimalInput: CreateProductInput = {
      name: 'Indosat 25K Data',
      category: 'DATA_PACKAGE' as ProductCategory,
      provider: 'Indosat',
      denomination: 25000.50,
      price: 26500.75,
      cost_price: 24000.25
    };

    const result = await createProduct(decimalInput);

    expect(result.denomination).toEqual(25000.50);
    expect(result.price).toEqual(26500.75);
    expect(result.cost_price).toEqual(24000.25);

    // Verify precision is maintained in database
    const savedProducts = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, result.id))
      .execute();

    expect(parseFloat(savedProducts[0].denomination)).toEqual(25000.50);
    expect(parseFloat(savedProducts[0].price)).toEqual(26500.75);
    expect(parseFloat(savedProducts[0].cost_price)).toEqual(24000.25);
  });
});