-- Fix existing members who have isPayrollEnabled: true by default
-- Only keep payroll enabled for members who have "Payroll Employee" as their primary role
-- or have payrollRoleId in their stats (explicitly added via payroll API)

UPDATE "organizer"."organizer_members" 
SET "stats" = jsonb_set(
  "stats", 
  '{isPayrollEnabled}', 
  'false'::jsonb
)
WHERE 
  "stats"->>'isPayrollEnabled' = 'true'
  AND "role_id" NOT IN (
    SELECT "id" FROM "organizer"."organizer_roles" 
    WHERE "name" = 'Payroll Employee'
  )
  AND ("stats"->>'payrollRoleId' IS NULL OR "stats"->>'payrollRoleId' = '');
