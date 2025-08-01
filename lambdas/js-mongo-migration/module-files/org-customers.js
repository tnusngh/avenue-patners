const organizerCustomer = async () => {
    try {
        await pgClient.connect();

        console.log('🔄 Starting organizer_customers migration from PostgreSQL data...');

        // Get aggregated data from event_ticket_transactions
        const query = `
            SELECT 
                t.customer_id,
                t.organizer_id,
                SUM(t.checkin_quantity) as tickets_bought,
                SUM(t.organizer_share) as total_ticket_amount_spent,
                MAX(t.created_at) as last_bought_at
            FROM "event"."event_ticket_transactions" t
            WHERE t.customer_id IS NOT NULL 
                AND t.organizer_id IS NOT NULL
                AND t.checkin_quantity > 0
            GROUP BY t.customer_id, t.organizer_id
            ORDER BY t.customer_id, t.organizer_id
        `;

        const result = await pgClient.query(query);
        console.log(`📊 Found ${result.rows.length} customer-organizer relationships`);

        let migratedCount = 0;
        let skippedCount = 0;

        for (const row of result.rows) {
            console.log(`\n🔍 Processing: customer_id=${row.customer_id}, organizer_id=${row.organizer_id}`);
            console.log(`  tickets_bought: ${row.tickets_bought}`);
            console.log(`  total_ticket_amount_spent: ${row.total_ticket_amount_spent}`);
            console.log(`  last_bought_at: ${row.last_bought_at}`);

            // Apply amount calculation for first 10 records
            let calculatedAmount = parseInt(row.total_ticket_amount_spent) || 0;
            if (calculatedAmount > 0) {
                // Formula: (amount - 89) / 1.90 * 100
                calculatedAmount = Math.round((calculatedAmount - 89) / 1.90 * 100);
                console.log(`🔢 Applied amount calculation: ${row.total_ticket_amount_spent} -> ${calculatedAmount}`);
            }

            // Insert into organizer.organizer_customers
            const insertQuery = `
                INSERT INTO "organizer"."organizer_customers" (
                    user_id, 
                    organizer_id, 
                    is_restricted, 
                    tickets_bought, 
                    total_ticket_amount_spent, 
                    last_bought_at
                )
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (user_id, organizer_id) DO UPDATE SET
                    tickets_bought = EXCLUDED.tickets_bought,
                    total_ticket_amount_spent = EXCLUDED.total_ticket_amount_spent,
                    last_bought_at = EXCLUDED.last_bought_at
            `;

            const values = [
                row.customer_id,
                row.organizer_id,
                false, // is_restricted - default to false
                parseInt(row.tickets_bought) || 0,
                calculatedAmount,
                row.last_bought_at ? new Date(row.last_bought_at) : null
            ];

            try {
                await pgClient.query(insertQuery, values);
                migratedCount++;
                console.log(`  ✅ Successfully inserted record`);
            } catch (error) {
                console.log(`  ❌ Error inserting record: ${error.message}`);
                skippedCount++;
            }
        }

        console.log(`\n✅ Migration complete!`);
        console.log(`📊 Total records processed: ${result.rows.length}`);
        console.log(`✅ Successfully migrated: ${migratedCount}`);
        console.log(`⚠️  Skipped: ${skippedCount}`);

    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await pgClient.end();
    }
}

organizerCustomer()