-- Execution plans of the agenda queries (task 1b-18b), on the database filled by agenda-load.sql:
--   psql -U citadent -d citadent_perf -v day=2027-01-13 -f agenda-explain.sql
-- The SQL is exactly what EF Core generates (captured from its log with the repositories in
-- Infrastructure/Persistence/Repositories); only the parameters became psql variables.
-- If a repository query changes, capture it again and update it here.
-- Run it twice and keep the second run, so that the data is already in memory.

\set ON_ERROR_STOP on
\pset pager off

-- The clinic's day as instants, like ClinicClock.DayRange; the slot is 10:00 to 10:30 of that day.
SELECT (:'day'::date)::timestamp AT TIME ZONE 'America/Guayaquil' AS day_start,
       (:'day'::date + 1)::timestamp AT TIME ZONE 'America/Guayaquil' AS day_end,
       (:'day'::date + 31)::timestamp AT TIME ZONE 'America/Guayaquil' AS month_end,
       (:'day'::date + 366)::timestamp AT TIME ZONE 'America/Guayaquil' AS year_end,
       (:'day'::date + time '10:00') AT TIME ZONE 'America/Guayaquil' AS slot_start,
       (:'day'::date + time '10:30') AT TIME ZONE 'America/Guayaquil' AS slot_end,
       (SELECT id FROM dentists WHERE license_number = 'PERF-LIC-0') AS dentist_id,
       (SELECT id FROM chairs WHERE name = 'Sillon Perf 0') AS chair_id
\gset

\echo '### 1a. Agenda (ListAgendaAsync), one day, every dentist'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT a.id, a.starts_at, a.ends_at, a.status, a.cancel_reason, p.id, p.first_name || ' ' || p.last_name, d.id, d.first_name || ' ' || d.last_name, c.id, c.name, p0.id, p0.name
FROM appointments AS a
INNER JOIN patients AS p ON a.patient_id = p.id
INNER JOIN dentists AS d ON a.dentist_id = d.id
INNER JOIN chairs AS c ON a.chair_id = c.id
INNER JOIN procedures AS p0 ON a.procedure_id = p0.id
WHERE a.starts_at < :'day_end' AND :'day_start' < a.ends_at
ORDER BY a.starts_at, a.id;

\echo '### 1b. Agenda (ListAgendaAsync), one day, one dentist'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT a.id, a.starts_at, a.ends_at, a.status, a.cancel_reason, p.id, p.first_name || ' ' || p.last_name, d.id, d.first_name || ' ' || d.last_name, c.id, c.name, p0.id, p0.name
FROM appointments AS a
INNER JOIN patients AS p ON a.patient_id = p.id
INNER JOIN dentists AS d ON a.dentist_id = d.id
INNER JOIN chairs AS c ON a.chair_id = c.id
INNER JOIN procedures AS p0 ON a.procedure_id = p0.id
WHERE a.starts_at < :'day_end' AND :'day_start' < a.ends_at AND a.dentist_id = :'dentist_id'
ORDER BY a.starts_at, a.id;

\echo '### 1c. Agenda (ListAgendaAsync), 31 days, every dentist'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT a.id, a.starts_at, a.ends_at, a.status, a.cancel_reason, p.id, p.first_name || ' ' || p.last_name, d.id, d.first_name || ' ' || d.last_name, c.id, c.name, p0.id, p0.name
FROM appointments AS a
INNER JOIN patients AS p ON a.patient_id = p.id
INNER JOIN dentists AS d ON a.dentist_id = d.id
INNER JOIN chairs AS c ON a.chair_id = c.id
INNER JOIN procedures AS p0 ON a.procedure_id = p0.id
WHERE a.starts_at < :'month_end' AND :'day_start' < a.ends_at
ORDER BY a.starts_at, a.id;

\echo '### 2. Availability (ListAllScheduledOverlappingAsync), one day'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT a.id, a.cancel_reason, a.chair_id, a.created_at, a.created_by_user_id, a.dentist_id, a.patient_id, a.procedure_id, a.status, a.updated_at, a.ends_at, a.starts_at
FROM appointments AS a
WHERE a.status = 1 AND a.starts_at < :'day_end' AND :'day_start' < a.ends_at
ORDER BY a.starts_at, a.id;

\echo '### 3. Scheduling context (ListScheduledOverlappingAsync), one slot'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT a.id, a.cancel_reason, a.chair_id, a.created_at, a.created_by_user_id, a.dentist_id, a.patient_id, a.procedure_id, a.status, a.updated_at, a.ends_at, a.starts_at
FROM appointments AS a
WHERE a.status = 1 AND (a.dentist_id = :'dentist_id' OR a.chair_id = :'chair_id') AND a.starts_at < :'slot_end' AND :'slot_start' < a.ends_at
ORDER BY a.starts_at, a.id;

\echo '### 4a. Blocks (ScheduleBlockRepository.ListAsync), one day, dentist and clinic-wide (context and availability)'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT s.id, s.created_at, s.dentist_id, s.reason, s.updated_at, s.ends_at, s.starts_at
FROM schedule_blocks AS s
WHERE s.starts_at < :'day_end' AND :'day_start' < s.ends_at AND (s.dentist_id = :'dentist_id' OR s.dentist_id IS NULL)
ORDER BY s.starts_at, s.id;

\echo '### 4b. Blocks (ScheduleBlockRepository.ListAsync), 366 days, every block'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT s.id, s.created_at, s.dentist_id, s.reason, s.updated_at, s.ends_at, s.starts_at
FROM schedule_blocks AS s
WHERE s.starts_at < :'year_end' AND :'day_start' < s.ends_at
ORDER BY s.starts_at, s.id;

\echo '### 4c. Blocks (ScheduleBlockRepository.ListAsync), one day, only the dentist'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT s.id, s.created_at, s.dentist_id, s.reason, s.updated_at, s.ends_at, s.starts_at
FROM schedule_blocks AS s
WHERE s.starts_at < :'day_end' AND :'day_start' < s.ends_at AND s.dentist_id = :'dentist_id'
ORDER BY s.starts_at, s.id;

\echo '### 4d. Blocks (ScheduleBlockRepository.ListAsync), one day, every dentist without clinic-wide'
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT s.id, s.created_at, s.dentist_id, s.reason, s.updated_at, s.ends_at, s.starts_at
FROM schedule_blocks AS s
WHERE s.starts_at < :'day_end' AND :'day_start' < s.ends_at AND s.dentist_id IS NOT NULL
ORDER BY s.starts_at, s.id;
