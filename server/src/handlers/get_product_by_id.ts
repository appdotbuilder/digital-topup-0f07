import { db } from '../db';
import { productsTable } from '../db/schema';
import { eq } from 'drizzle-orm';
import { type Product } from '../schema';

export const getProductById = async (id: number): Promise<Product | null> => {
  try {
    // Query single product by ID
    const results = await db.select()
      .from(productsTable)
      .where(eq(productsTable.id, id))
      .limit(1)
      .execute();

    // Return null if product not found
    if (results.length === 0) {
      return null;
    }

    const product = results[0];

    // Convert numeric fields back to numbers before returning
    return {
      ...product,
      denomination: parseFloat(product.denomination),
      price: parseFloat(product.price),
      cost_price: parseFloat(product.cost_price)
    };
  } catch (error) {
    console.error('Get product by ID failed:', error);
    throw error;
  }
};