const migrateMembersOrganizers = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        console.log('🔄 Starting organizer members migration...');

        // Get all organizers from the organizer table
        const organizerQuery = `
            SELECT id, user_id 
            FROM "organizer"."organizers" 
            WHERE user_id IS NOT NULL
        `;

        const organizerResult = await pgClient.query(organizerQuery);
        console.log(`📊 Found ${organizerResult.rows.length} organizers to process`);

        let migratedCount = 0;
        let skippedCount = 0;

        for (const organizer of organizerResult.rows) {
            try {
                const { id: organizerId, user_id: userId } = organizer;

                // Find the corresponding role_id from organizer_role table
                const roleQuery = `
                    SELECT id as role_id 
                    FROM "organizer"."organizer_roles" 
                    WHERE organizer_id = $1
                    LIMIT 1
                `;

                const roleResult = await pgClient.query(roleQuery, [organizerId]);

                if (roleResult.rows.length === 0) {
                    console.log(`⚠️  No role found for organizer ${organizerId}, skipping...`);
                    continue;
                }

                const { role_id } = roleResult.rows[0];

                // Check if organizer_member already exists
                const checkQuery = `
                    SELECT id 
                    FROM "organizer"."organizer_members" 
                    WHERE user_id = $1 AND organizer_id = $2 AND role_id = $3
                `;

                const checkResult = await pgClient.query(checkQuery, [userId, organizerId, role_id]);

                if (checkResult.rows.length > 0) {
                    console.log(`⏭️  Organizer member already exists for user ${userId}, organizer ${organizerId}, role ${role_id}`);
                    skippedCount++;
                    continue;
                }

                // Insert into organizer_member table
                const insertQuery = `
                    INSERT INTO "organizer"."organizer_members" 
                    (user_id, organizer_id, event_id, role_id) 
                    VALUES ($1, $2, $3, $4)
                `;

                const insertValues = [userId, organizerId, null, role_id];

                await pgClient.query(insertQuery, insertValues);

                console.log(`✅ Migrated organizer member: user ${userId}, organizer ${organizerId}, role ${role_id}`);
                migratedCount++;

            } catch (error) {
                console.error(`❌ Error processing organizer ${organizer.id}:`, error);
            }
        }

        console.log(`✅ Migration complete. Migrated: ${migratedCount}, Skipped: ${skippedCount}`);

    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
}

migrateMembersOrganizers();