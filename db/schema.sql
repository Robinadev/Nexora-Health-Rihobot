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
  CONSTRAINT appt_no_patient_overlap EXCLUDE USING gist (patient_id WITH =, tstzrange(start_at, end_at) WITH &&) WHERE (status <> 'cancelled')
);

CREATE INDEX appointments_start_idx ON appointments (start_at);
CREATE INDEX appointments_clinician_start_idx ON appointments (clinician_id, start_at);
CREATE INDEX appointments_patient_idx ON appointments (patient_id);

CREATE TABLE encounters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES appointments(id),
  patient_id uuid NOT NULL REFERENCES patients(id),
  clinician_id text NOT NULL REFERENCES "user"(id),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX encounters_clinician_idx ON encounters (clinician_id);
CREATE INDEX encounters_patient_idx ON encounters (patient_id);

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
