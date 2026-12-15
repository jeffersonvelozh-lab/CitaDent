-- Fictitious load for measuring the agenda queries (task 1b-18b).
-- Run it ONLY on a throwaway database with the migrations applied, never on the development one:
--   psql -U citadent -d citadent_perf -v history_days=1825 -v future_days=180 -f agenda-load.sql
-- history_days=1825 (5 years) gives about 50 000 appointments; history_days=18250 gives about 500 000.
-- Every name, document and email is invented. Statuses: past appointments are Completed (2), Cancelled (3)
-- or NoShow (4); future ones are Scheduled (1) or Cancelled. The appointments never overlap, so the
-- EXCLUDE constraints accept them: 2 chairs, 3 dentists, 30-minute slots from 08:00 to 18:00 on weekdays,
-- and in each slot every chair gets a different dentist.

\set ON_ERROR_STOP on

BEGIN;

SELECT setseed(0.42);

CREATE TEMP TABLE perf_users AS
SELECT gen_random_uuid() AS id, n
FROM generate_series(0, 3) AS n; -- 0: reception, 1..3: dentists

INSERT INTO users (id, email, full_name, password_hash, role, is_active, created_at, updated_at)
SELECT id,
       'perf.user' || n || '@citadent.test',
       'Usuario Perf ' || n,
       'not-a-real-hash',
       CASE WHEN n = 0 THEN 2 ELSE 3 END,
       true, now(), now()
FROM perf_users;

CREATE TEMP TABLE perf_dentists AS
SELECT gen_random_uuid() AS id, n - 1 AS idx, u.id AS user_id
FROM perf_users u
WHERE n > 0;

INSERT INTO dentists (id, user_id, first_name, last_name, specialty, license_number, is_active, created_at, updated_at)
SELECT id, user_id, 'Odontologo', 'Perf ' || idx, NULL, 'PERF-LIC-' || idx, true, now(), now()
FROM perf_dentists;

-- Monday to Friday, 08:00 to 18:00.
INSERT INTO dentist_schedules (dentist_id, day_of_week, start_time, end_time)
SELECT d.id, dow, time '08:00', time '18:00'
FROM perf_dentists d
CROSS JOIN generate_series(1, 5) AS dow;

CREATE TEMP TABLE perf_chairs AS
SELECT gen_random_uuid() AS id, n AS idx
FROM generate_series(0, 1) AS n;

INSERT INTO chairs (id, name, is_active, created_at, updated_at)
SELECT id, 'Sillon Perf ' || idx, true, now(), now()
FROM perf_chairs;

CREATE TEMP TABLE perf_procedures AS
SELECT gen_random_uuid() AS id, n AS idx
FROM generate_series(0, 7) AS n;

INSERT INTO procedures (id, name, description, duration_minutes, base_price, is_active, created_at, updated_at)
SELECT id, 'Procedimiento Perf ' || idx, NULL, 30, 20 + idx * 5, true, now(), now()
FROM perf_procedures;

CREATE TEMP TABLE perf_patients AS
SELECT gen_random_uuid() AS id, n AS idx
FROM generate_series(0, 1999) AS n;

INSERT INTO patients (id, document_type, document_number, first_name, last_name, birth_date,
                      phone, email, address, guardian_name, guardian_phone, is_active, created_at, updated_at)
SELECT id, 2, 'PERF' || lpad(idx::text, 6, '0'), 'Paciente', 'Perf ' || idx, date '1980-01-01' + idx,
       NULL, NULL, NULL, NULL, NULL, true, now(), now()
FROM perf_patients;

-- About 85 % of the slots are taken.
WITH ids AS (
    SELECT (SELECT array_agg(id ORDER BY idx) FROM perf_patients) AS patients,
           (SELECT array_agg(id ORDER BY idx) FROM perf_procedures) AS procedures,
           (SELECT id FROM perf_users WHERE n = 0) AS reception
),
days AS (
    SELECT d::date AS day, d::date >= current_date AS is_future
    FROM generate_series(current_date - :history_days, current_date + :future_days, interval '1 day') AS d
    WHERE extract(isodow FROM d) BETWEEN 1 AND 5
),
slots AS (
    SELECT days.day, days.is_future, s AS slot, c.id AS chair_id, c.idx AS chair_idx, random() AS r
    FROM days
    CROSS JOIN generate_series(0, 19) AS s
    CROSS JOIN perf_chairs c
)
INSERT INTO appointments (id, patient_id, dentist_id, chair_id, procedure_id, status, cancel_reason,
                          created_by_user_id, created_at, updated_at, starts_at, ends_at)
SELECT gen_random_uuid(),
       ids.patients[1 + floor(random() * 2000)::int],
       d.id,
       slots.chair_id,
       ids.procedures[1 + floor(random() * 8)::int],
       status.value,
       CASE WHEN status.value = 3 THEN 'Cancelada por el paciente' END,
       ids.reception,
       now(), now(),
       ((slots.day + time '08:00' + slots.slot * interval '30 minutes') AT TIME ZONE 'America/Guayaquil'),
       ((slots.day + time '08:30' + slots.slot * interval '30 minutes') AT TIME ZONE 'America/Guayaquil')
FROM slots
CROSS JOIN ids
JOIN perf_dentists d ON d.idx = (slots.slot + slots.chair_idx) % 3
CROSS JOIN LATERAL (
    SELECT CASE
               WHEN slots.is_future THEN CASE WHEN slots.r < 0.77 THEN 1 ELSE 3 END
               WHEN slots.r < 0.68 THEN 2
               WHEN slots.r < 0.78 THEN 3
               ELSE 4
           END::smallint AS value
) AS status
WHERE slots.r < 0.85;

-- Blocks: per dentist, about two 2-hour blocks a week; clinic-wide, about one full day a month.
INSERT INTO schedule_blocks (id, dentist_id, reason, created_at, updated_at, starts_at, ends_at)
SELECT gen_random_uuid(), d.id, 'Bloqueo Perf', now(), now(),
       ((day + time '10:00') AT TIME ZONE 'America/Guayaquil'),
       ((day + time '12:00') AT TIME ZONE 'America/Guayaquil')
FROM perf_dentists d
CROSS JOIN generate_series(current_date - :history_days, current_date + :future_days, interval '1 day') AS g(day)
WHERE extract(isodow FROM day) BETWEEN 1 AND 5 AND random() < 0.4;

INSERT INTO schedule_blocks (id, dentist_id, reason, created_at, updated_at, starts_at, ends_at)
SELECT gen_random_uuid(), NULL, 'Feriado Perf', now(), now(),
       (day::date::timestamp AT TIME ZONE 'America/Guayaquil'),
       ((day::date + 1)::timestamp AT TIME ZONE 'America/Guayaquil')
FROM generate_series(current_date - :history_days, current_date + :future_days, interval '1 day') AS g(day)
WHERE random() < 0.033;

COMMIT;

ANALYZE;

SELECT 'appointments' AS table_name, count(*) AS rows FROM appointments
UNION ALL SELECT 'scheduled appointments', count(*) FROM appointments WHERE status = 1
UNION ALL SELECT 'schedule_blocks', count(*) FROM schedule_blocks
UNION ALL SELECT 'patients', count(*) FROM patients;
