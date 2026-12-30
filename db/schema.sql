-- Nexora Health schema, as applied to the Neon Postgres database.
-- Better Auth tables use camelCase column names; do not rename them.
-- Run one statement at a time if your SQL runner uses prepared statements.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE "user" (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  role text NOT NULL DEFAULT 'receptionist' CHECK (role IN ('administrator','receptionist','clinician')),
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE session (
  id text PRIMARY KEY,
  "expiresAt" timestamp NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);

CREATE TABLE account (
  id text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamp,
  "refreshTokenExpiresAt" timestamp,
  scope text,
  password text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamp NOT NULL,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX session_user_id_idx ON session ("userId");
CREATE INDEX account_user_id_idx ON account ("userId");

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mrn text NOT NULL UNIQUE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  date_of_birth date NOT NULL,
  sex text NOT NULL CHECK (sex IN ('female','male','other')),
  phone text,
  email text,
  is_synthetic boolean NOT NULL DEFAULT true,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX patients_last_name_idx ON patients (lower(last_name) text_pattern_ops);
CREATE INDEX patients_first_name_idx ON patients (lower(first_name) text_pattern_ops);

-- Overlap prevention is enforced by the database, so concurrent writers cannot double-book.
CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id),
  clinician_id text NOT NULL REFERENCES "user"(id),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  reason text,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appt_time_order CHECK (end_at > start_at),
  CONSTRAINT appt_no_clinician_overlap EXCLUDE USING gist (clinician_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status <> 'cancelled'),
  CONSTRAINT appt_no_patient_overlap EXCLUDE USING gist (patient_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status <> 'cancelled'),
  CONSTRAINT appt_id_clinician_key UNIQUE (id, clinician_id)
);

CREATE INDEX appointments_start_idx ON appointments (start_at);
CREATE INDEX appointments_clinician_start_idx ON appointments (clinician_id, start_at);
CREATE INDEX appointments_patient_idx ON appointments (patient_id);

-- The patient is derived through the appointment. The clinician is part of a composite foreign
-- key, so an encounter cannot name a clinician other than the appointment's.
CREATE TABLE encounters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES appointments(id),
  clinician_id text NOT NULL REFERENCES "user"(id),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT encounters_appointment_clinician_fkey FOREIGN KEY (appointment_id, clinician_id) REFERENCES appointments (id, clinician_id)
);

CREATE INDEX encounters_clinician_idx ON encounters (clinician_id);

CREATE TABLE vitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id uuid NOT NULL UNIQUE REFERENCES encounters(id) ON DELETE CASCADE,
  heart_rate_bpm integer CHECK (heart_rate_bpm BETWEEN 20 AND 300),
  systolic_mmhg integer CHECK (systolic_mmhg BETWEEN 40 AND 300),
  diastolic_mmhg integer CHECK (diastolic_mmhg BETWEEN 20 AND 200),
  temperature_c numeric(4,1) CHECK (temperature_c BETWEEN 30 AND 45),
  spo2_percent integer CHECK (spo2_percent BETWEEN 50 AND 100),
  weight_kg numeric(5,1) CHECK (weight_kg BETWEEN 1 AND 500),
  height_cm numeric(5,1) CHECK (height_cm BETWEEN 20 AND 260),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- Append-only audit trail. Rows can be inserted; UPDATE, DELETE and TRUNCATE are rejected.
CREATE TABLE audit_events (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id text NOT NULL REFERENCES "user"(id),
  actor_role text NOT NULL CHECK (actor_role IN ('administrator','receptionist','clinician')),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object')
);

CREATE INDEX audit_events_at_idx ON audit_events (at DESC);
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM PUBLIC;

CREATE FUNCTION audit_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only: % is not allowed', TG_OP USING ERRCODE = 'insufficient_privilege';
END $$;

CREATE TRIGGER audit_events_no_change BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION audit_events_append_only();
CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON audit_events FOR EACH STATEMENT EXECUTE FUNCTION audit_events_append_only();
