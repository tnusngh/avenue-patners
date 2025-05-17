import { countryTable, type UpdateCountry, type NewCountry } from "@/db/schema/common/country.db";
import { db, redis } from "../connection";
import { eq, isNull } from "drizzle-orm";
import logger from "../../lib/logger";

const cacheKey = "common:countries";

export namespace CommonService {
  /**
   * Create a new country
   * @param country - The country to create
   * @returns The created country
   */
  export async function createCountry(country: NewCountry) {
    try {
      const newCountry = await db
        .insert(countryTable)
        .values(country)
        .onConflictDoUpdate({
          target: countryTable.code,
          set: {
            deletedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            name: country.name,
            nationality: country.nationality,
            currency: country.currency,
            phoneCode: country.phoneCode,
          },
          setWhere: eq(countryTable.code, country.code),
        })
        .returning();
      try {
        await redis.del(cacheKey);
      } catch (error) {
        logger.error("Failed to delete cache", {
          module: "common",
          action: "service:createCountry",
          error,
          cacheKey,
        });
      }
      return newCountry;
    } catch (error) {
      logger.error("Failed to create country", {
        module: "common",
        action: "service:createCountry",
        error,
      });
      throw error;
    }
  }

  /**
   * Get all countries
   * @returns All countries
   */
  export async function getAllCountries() {
    try {
      try {
        const cachedCountries = await redis.get(cacheKey);
        if (cachedCountries) {
          return JSON.parse(cachedCountries);
        }
      } catch (err) {
        logger.warn("Failed to get cached countries, falling back to db", {
          module: "common",
          action: "service:getAllCountries",
          error: err,
        });
      }

      const countries = await db
        .select({
          id: countryTable.id,
          name: countryTable.name,
          code: countryTable.code,
          nationality: countryTable.nationality,
          currency: countryTable.currency,
          phoneCode: countryTable.phoneCode,
        })
        .from(countryTable)
        .where(isNull(countryTable.deletedAt));
      await redis.set(cacheKey, JSON.stringify(countries), { EX: 60 * 60 * 24 * 30 }); // Cache for 30 days as this won't change much
      return countries;
    } catch (err) {
      logger.error("Failed to get all countries", {
        module: "common",
        action: "service:getAllCountries",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Update a country
   * @param id - The id of the country to update
   * @param country - The country to update
   * @returns The updated country
   */
  export async function updateCountryByCode(code: string, country: UpdateCountry) {
    try {
      const updatedCountry = await db
        .update(countryTable)
        .set(country)
        .where(eq(countryTable.code, code))
        .returning();

      try {
        await redis.del(cacheKey);
      } catch (error) {
        logger.error("Failed to delete cache", {
          module: "common",
          action: "service:updateCountryByCode",
          error,
          cacheKey,
        });
      }
      return updatedCountry;
    } catch (err) {
      logger.error("Failed to update country", {
        module: "common",
        action: "service:updateCountryByCode",
        error: err,
      });

      throw err;
    }
  }

  /**
   * Delete a country
   * @param id - The id of the country to delete
   * @returns The deleted country
   */
  export async function deleteCountryByCode(code: string) {
    try {
      const deletedCountry = await db
        .update(countryTable)
        .set({ deletedAt: new Date() })
        .where(eq(countryTable.code, code))
        .returning();

      try {
        await redis.del(cacheKey);
      } catch (error) {
        logger.error("Failed to delete cache", {
          module: "common",
          action: "service:deleteCountryByCode",
          error,
          cacheKey,
        });
      }

      return deletedCountry;
    } catch (err) {
      logger.error("Failed to delete country", {
        module: "common",
        action: "service:deleteCountryByCode",
        error: err,
      });
    }
  }
}
