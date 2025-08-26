import { db } from '../db';
import { productsTable } from '../db/schema';
import { type CreateProductInput, type Product } from '../schema';

export const createProduct = async (input: CreateProductInput): Promise<Product> => {
  try {
    // Insert product record with proper numeric field conversions
    const result = await db.insert(productsTable)
      .values({
        name: input.name,
        description: input.description || null,
        category: input.category,
        provider: input.provider,
        denomination: input.denomination.toString(), // Convert number to string for numeric column
        price: input.price.toString(), // Convert number to string for numeric column
        cost_price: input.cost_price.toString(), // Convert number to string for numeric column
        is_active: input.is_active ?? true, // Apply default value
        sort_order: input.sort_order ?? 0 // Apply default value
      })
      .returning()
      .execute();

    // Convert numeric fields back to numbers before returning
    const product = result[0];
    return {
      ...product,
      denomination: parseFloat(product.denomination), // Convert string back to number
      price: parseFloat(product.price), // Convert string back to number
      cost_price: parseFloat(product.cost_price) // Convert string back to number
    };
  } catch (error) {
    console.error('Product creation failed:', error);
    throw error;
  }
};