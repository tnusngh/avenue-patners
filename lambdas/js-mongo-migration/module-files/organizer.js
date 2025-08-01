const migrateOrganizers = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        const db = mongoClient.db();
        const collection = db.collection('organizers');

        const cursor = collection.find({});
        let migratedCount = 0;

        for await (const doc of cursor) {
            const {
                user_id,
                name,
                stripeAccountId,
                profile_image,
                cover_image,
                bio,
                email,
                phone,
                url,
                website,
                _id
            } = doc;

            const mongoUserId = user_id?.toString().trim(); // ✅ ensures it's a string

            // Unique fallback values
            const baseSlug = url || `slug-${mongoUserId}`;
            const baseEmail = email || `unknown+${mongoUserId}@placeholder.com`;
            const basePhone = phone || '0000000000';

            let uniqueSlug = baseSlug;
            let uniqueEmail = baseEmail;
            let uniquePhone = basePhone;

            // Deduplicate slug
            let slugSuffix = 1;
            while (true) {
                const slugCheck = await pgClient.query(
                    `SELECT 1 FROM "organizer"."organizers" WHERE slug = $1 LIMIT 1`,
                    [uniqueSlug]
                );
                if (slugCheck.rowCount === 0) break;
                uniqueSlug = `${baseSlug}-${slugSuffix++}`;
            }

            // Deduplicate email
            let emailSuffix = 1;
            while (true) {
                const emailCheck = await pgClient.query(
                    `SELECT 1 FROM "organizer"."organizers" WHERE email = $1 LIMIT 1`,
                    [uniqueEmail]
                );
                if (emailCheck.rowCount === 0) break;
                uniqueEmail = `unknown+${mongoUserId}-${emailSuffix++}@placeholder.com`;
            }

            // Deduplicate phone
            let phoneSuffix = 1;
            while (true) {
                const phoneCheck = await pgClient.query(
                    `SELECT 1 FROM "organizer"."organizers" WHERE phone = $1 LIMIT 1`,
                    [uniquePhone]
                );
                if (phoneCheck.rowCount === 0) break;
                uniquePhone = `000000000${phoneSuffix++}`; // grows: 0000000001, 0000000002, etc.
            }


            const result = await pgClient.query(
                `SELECT id FROM "user"."users" WHERE user_mongo_id = $1 LIMIT 1`,
                [mongoUserId]
            );

            if (result.rows.length === 0) {
                console.warn(`⚠️ Skipping organizer — no matching user found for mongoUserId: ${mongoUserId}`);
                continue;
            }

            const postgresUserId = result.rows[0].id;

            const organizerQuery = `
              INSERT INTO "organizer"."organizers"
              (user_id, name, stripe_account_id, profile_image, cover_image, bio, email, phone, slug, website, is_stripe_onboarded, country, currency, is_active, organizer_mongo_id)
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              RETURNING id;
            `;

            const organizerValues = [
                postgresUserId,
                name || null,
                stripeAccountId || null,
                profile_image || null,
                cover_image || null,
                bio || null,
                uniqueEmail,
                uniquePhone,
                uniqueSlug,
                website || null,
                true,
                '1a3c0038-f0e6-47ec-a8c1-8107d0fc96bd',
                'USD',
                true,
                _id.toString()
            ];

            try {
                const organizerResult = await pgClient.query(organizerQuery, organizerValues);

                if (organizerResult.rows.length > 0) {
                    const organizerId = organizerResult.rows[0].id;

                    // Insert into organizer_roles table
                    const roleQuery = `
                        INSERT INTO "organizer"."organizer_roles"
                        (organizer_id, name, description, is_default, state)
                        VALUES ($1, $2, $3, $4, $5)
                        RETURNING id;
                    `;

                    const roleValues = [
                        organizerId,
                        'Administrator',
                        'Full access to all event and organizer features.',
                        true,
                        'active'
                    ];

                    const roleResult = await pgClient.query(roleQuery, roleValues);

                    if (roleResult.rows.length > 0) {
                        const roleId = roleResult.rows[0].id;

                        // Insert into organizer_role_permission table
                        const permissionQuery = `
                            INSERT INTO "organizer"."organizer_role_permissions"
                            (role_id, permission_key, state)
                            VALUES ($1, $2, $3);
                        `;

                        const permissionValues = [
                            roleId,
                            'system.admin',
                            'active'
                        ];

                        await pgClient.query(permissionQuery, permissionValues);
                        
                        // Migrate social media links
                        const socialLinks = [];
                        
                        // Helper function to validate social media link
                        const isValidSocialLink = (link) => {
                            return link && 
                                   link !== undefined && 
                                   link !== null && 
                                   link !== '' && 
                                   link.trim() !== '';
                        };
                        
                        // Check for Instagram
                        if (isValidSocialLink(doc.instagram)) {
                            socialLinks.push({
                                title: 'instagram',
                                link: doc.instagram.trim()
                            });
                        }
                        
                        // Check for Twitter
                        if (isValidSocialLink(doc.twitter)) {
                            socialLinks.push({
                                title: 'twitter',
                                link: doc.twitter.trim()
                            });
                        }
                        
                        // Check for Facebook
                        if (isValidSocialLink(doc.facebook)) {
                            socialLinks.push({
                                title: 'facebook',
                                link: doc.facebook.trim()
                            });
                        }
                        
                        // Check for LinkedIn
                        if (isValidSocialLink(doc.linkedin)) {
                            socialLinks.push({
                                title: 'linkedin',
                                link: doc.linkedin.trim()
                            });
                        }
                        
                        // Check for YouTube
                        if (isValidSocialLink(doc.youtube)) {
                            socialLinks.push({
                                title: 'youtube',
                                link: doc.youtube.trim()
                            });
                        }
                        
                        // Check for TikTok
                        if (isValidSocialLink(doc.tiktok)) {
                            socialLinks.push({
                                title: 'tiktok',
                                link: doc.tiktok.trim()
                            });
                        }
                        
                        // Insert social media links
                        if (socialLinks.length > 0) {
                            const socialQuery = `
                                INSERT INTO "organizer"."organizer_socials"
                                (organizer_id, title, link)
                                VALUES ($1, $2, $3);
                            `;
                            
                            for (const social of socialLinks) {
                                await pgClient.query(socialQuery, [
                                    organizerId,
                                    social.title,
                                    social.link
                                ]);
                            }
                            
                            console.log(`✅ Successfully migrated organizer ${mongoUserId} with role, permissions, and ${socialLinks.length} social media links`);
                        } else {
                            console.log(`✅ Successfully migrated organizer ${mongoUserId} with role and permissions (no social media links found)`);
                        }
                    }

                    migratedCount++;
                } else {
                    console.log(`ℹ️ Organizer ${mongoUserId} already exists, skipping role and permission creation`);
                }
            } catch (err) {
                console.error(`❌ Failed to insert organizer for user_id ${mongoUserId}:`, err.message);
            }
        }


        console.log(`\n✅ Migration complete. Total organizers migrated: ${migratedCount}`);
    } catch (err) {
        console.error('❌ Migration failed:', err.message);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
};

migrateOrganizers();