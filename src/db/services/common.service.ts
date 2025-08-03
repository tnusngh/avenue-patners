import { countryTable, type UpdateCountry, type NewCountry } from "@/db/schema/common/country.db";
import { db } from "../connection";
import { eq, isNull } from "drizzle-orm";
import logger from "../../lib/logger";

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
      const whereClause = isNull(countryTable.deletedAt);

      const countries = await db.query.countryTable.findMany({
        columns: {
          id: true,
          name: true,
          code: true,
          nationality: true,
          currency: true,
          phoneCode: true,
        },
        where: whereClause,
      });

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
