-- The database of version 1.1.0 with cases in every state, made by using that version and pg_dump. Do not edit.
SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;
CREATE TYPE public.asset AS ENUM (
    'BTC',
    'ETH',
    'USDC'
);
CREATE TYPE public.case_event_type AS ENUM (
    'CREATED',
    'APPROVED',
    'REJECTED',
    'SETTLED',
    'CANCELLED'
);
CREATE TYPE public.case_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'PARTIALLY_SETTLED',
    'SETTLED',
    'CANCELLED'
);
CREATE TYPE public.role AS ENUM (
    'TRADER',
    'APPROVER',
    'ADMIN'
);
CREATE TYPE public.side AS ENUM (
    'BUY',
    'SELL'
);
SET default_tablespace = '';
SET default_table_access_method = heap;
CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);
CREATE TABLE public.app_user (
    id text NOT NULL,
    name text NOT NULL,
    email text NOT NULL,
    role public.role NOT NULL,
    team_id text,
    password_hash text NOT NULL,
    CONSTRAINT app_user_email_lower_case CHECK ((email = lower(email))),
    CONSTRAINT app_user_team_unless_admin CHECK (((role = 'ADMIN'::public.role) = (team_id IS NULL)))
);
CREATE TABLE public.case_event (
    id integer NOT NULL,
    case_id text NOT NULL,
    type public.case_event_type NOT NULL,
    at timestamp(3) with time zone NOT NULL,
    by_id text NOT NULL,
    note text,
    amount numeric(14,2),
    CONSTRAINT case_event_amount_of_settlement CHECK (
CASE
    WHEN (type = 'SETTLED'::public.case_event_type) THEN ((amount IS NOT NULL) AND (amount > (0)::numeric))
    ELSE (amount IS NULL)
END)
);
CREATE SEQUENCE public.case_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.case_event_id_seq OWNED BY public.case_event.id;
CREATE TABLE public.client (
    id text NOT NULL,
    name text NOT NULL,
    jurisdiction text NOT NULL,
    consent_expires_on date NOT NULL,
    team_id text NOT NULL,
    CONSTRAINT client_jurisdiction_is_code CHECK ((jurisdiction ~ '^[A-Z]{2}$'::text))
);
CREATE TABLE public.desk (
    id text NOT NULL,
    name text NOT NULL,
    min numeric(14,2) NOT NULL,
    max numeric(14,2) NOT NULL,
    currencies text[],
    perimeter text[],
    has_agreement boolean NOT NULL,
    timezone text NOT NULL,
    cutoff text NOT NULL,
    open_limit numeric(14,2) NOT NULL,
    CONSTRAINT desk_cutoff_is_time CHECK ((cutoff ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'::text))
);
CREATE TABLE public.desk_fee_tier (
    desk_id text NOT NULL,
    up_to numeric(14,2) NOT NULL,
    fee_pct numeric(5,2) NOT NULL
);
CREATE TABLE public.session (
    token_hash text NOT NULL,
    user_id text NOT NULL,
    signed_in_at timestamp(3) with time zone NOT NULL
);
CREATE TABLE public.sign_in_failure (
    email text NOT NULL,
    count integer NOT NULL
);
CREATE TABLE public.sign_in_lock (
    id integer NOT NULL,
    email text NOT NULL,
    locked_at timestamp(3) with time zone NOT NULL
);
CREATE SEQUENCE public.sign_in_lock_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.sign_in_lock_id_seq OWNED BY public.sign_in_lock.id;
CREATE TABLE public.team (
    id text NOT NULL,
    name text NOT NULL
);
CREATE TABLE public.trade_case (
    id text NOT NULL,
    number integer NOT NULL,
    request_id uuid NOT NULL,
    status public.case_status NOT NULL,
    team_id text NOT NULL,
    client_id text NOT NULL,
    desk_id text NOT NULL,
    side public.side NOT NULL,
    asset public.asset NOT NULL,
    currency text NOT NULL,
    amount numeric(14,2) NOT NULL,
    fee_pct numeric(5,2) NOT NULL,
    fee_amount numeric(14,2) NOT NULL,
    created_at timestamp(3) with time zone NOT NULL,
    created_by_id text NOT NULL,
    settled_amount numeric(14,2) DEFAULT 0 NOT NULL,
    CONSTRAINT trade_case_amount_positive CHECK ((amount > (0)::numeric)),
    CONSTRAINT trade_case_currency_is_code CHECK ((currency ~ '^[A-Z]{3}$'::text)),
    CONSTRAINT trade_case_settled_amount_fits_status CHECK (
CASE status
    WHEN 'SETTLED'::public.case_status THEN (settled_amount = amount)
    WHEN 'PARTIALLY_SETTLED'::public.case_status THEN ((settled_amount > (0)::numeric) AND (settled_amount < amount))
    ELSE (settled_amount = (0)::numeric)
END)
);
CREATE SEQUENCE public.trade_case_number_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;
ALTER SEQUENCE public.trade_case_number_seq OWNED BY public.trade_case.number;
ALTER TABLE ONLY public.case_event ALTER COLUMN id SET DEFAULT nextval('public.case_event_id_seq'::regclass);
ALTER TABLE ONLY public.sign_in_lock ALTER COLUMN id SET DEFAULT nextval('public.sign_in_lock_id_seq'::regclass);
ALTER TABLE ONLY public.trade_case ALTER COLUMN number SET DEFAULT nextval('public.trade_case_number_seq'::regclass);
INSERT INTO public._prisma_migrations VALUES ('360eb1a6-a555-433f-b984-8667353ab132', '0b4fa61b89cbd596eee037f5102845189a4ebcebf20f72435270964056b278b7', '2026-12-30 15:12:51.835+00', '20261230000000_init', NULL, NULL, '2026-12-30 15:12:51.751462+00', 1);
INSERT INTO public._prisma_migrations VALUES ('96d3290c-64ff-4412-ba0d-baf06952729d', 'f6be44ed5e17e827b068b36c4bede7f62483e3a31919b66c58f6a8790eb62bbf', '2026-12-30 15:12:51.84056+00', '20261230100000_partially_settled', NULL, NULL, '2026-12-30 15:12:51.836454+00', 1);
INSERT INTO public._prisma_migrations VALUES ('471579a2-ec31-457f-883c-50808dc2f23f', '9b6a869edf33de58563b99307e0ef19cf08f7bab64175ab89154955c6226f4dd', '2026-12-30 15:12:51.854803+00', '20261230100100_settling_in_parts', NULL, NULL, '2026-12-30 15:12:51.841718+00', 1);
INSERT INTO public.app_user VALUES ('user-nora', 'Nora Lind', 'nora.lind@otc.example', 'TRADER', 'team-north', 'd1367ff7ea256f209ec7e8de52f975fb:80c74b8c7e334d78cead93f541d38ba634c85e64a485605604127e9358f06ab1');
INSERT INTO public.app_user VALUES ('user-niels', 'Niels Aro', 'niels.aro@otc.example', 'TRADER', 'team-north', '907c5e22a4d3b0e8952ad84cc322cea5:d0fa051fbd0ff5c4337d8fb0b34836d74397c31439c1ff4e8bc03e525569d7f3');
INSERT INTO public.app_user VALUES ('user-nadia', 'Nadia Berg', 'nadia.berg@otc.example', 'APPROVER', 'team-north', 'ec17f08aaca56706c83484aec12b9919:1641f708e009854ffe264bd1c0343b8420d1001a43d1c897d425b57b91292f95');
INSERT INTO public.app_user VALUES ('user-noah', 'Noah Vance', 'noah.vance@otc.example', 'APPROVER', 'team-north', '6dd268820b70ab5a19df1c643e56c4fb:1d3e9a90911e19e124b09a65c11d579dc3e66296f75d627ba91dc827b410307a');
INSERT INTO public.app_user VALUES ('user-sami', 'Sami Okoye', 'sami.okoye@otc.example', 'TRADER', 'team-south', '7567d9aecdba938b6d2eba5df2be7a0c:82ab487de0625b0467c061ef615618ffd5dc117cae9d43009e71b258dd33ef6a');
INSERT INTO public.app_user VALUES ('user-selma', 'Selma Ruiz', 'selma.ruiz@otc.example', 'TRADER', 'team-south', 'f3ac337766384d533e0f8fd2b485215b:0b768ea3f65f04f1100e22ccfd23f67c1c35ae45cc2de17c17f66eda15058614');
INSERT INTO public.app_user VALUES ('user-sofia', 'Sofia Marsh', 'sofia.marsh@otc.example', 'APPROVER', 'team-south', 'e9240ebfb57dc6155be1fe029759ce0c:5672a0b17dee3fe263af463a1288efc49b6be94f8e1dbeb75feb9a2b8fea853c');
INSERT INTO public.app_user VALUES ('user-silas', 'Silas Thorn', 'silas.thorn@otc.example', 'APPROVER', 'team-south', '14fb20739afae9c2f2e16c4840acd992:236de3d4b635bcd3567fa32d37e24b0c196ae5534171b27a73e1999bdd8574fd');
INSERT INTO public.app_user VALUES ('user-adam', 'Adam Frost', 'adam.frost@otc.example', 'ADMIN', NULL, '8a50ed356f2537eea0b2afb044f83b08:e2a8cf75f6e749fe5e7107cddb1eb0b69c4b874a9fdadb7b3c1f0b97e48b716f');
INSERT INTO public.case_event VALUES (1, 'case-0001', 'CREATED', '2027-03-10 09:08:00+00', 'user-nora', NULL, NULL);
INSERT INTO public.case_event VALUES (2, 'case-0002', 'CREATED', '2027-03-10 09:09:00+00', 'user-nora', NULL, NULL);
INSERT INTO public.case_event VALUES (3, 'case-0002', 'APPROVED', '2027-03-10 09:10:00+00', 'user-nadia', NULL, NULL);
INSERT INTO public.case_event VALUES (4, 'case-0003', 'CREATED', '2027-03-10 09:11:00+00', 'user-niels', NULL, NULL);
INSERT INTO public.case_event VALUES (5, 'case-0003', 'APPROVED', '2027-03-10 09:12:00+00', 'user-nadia', NULL, NULL);
INSERT INTO public.case_event VALUES (6, 'case-0003', 'APPROVED', '2027-03-10 09:13:00+00', 'user-noah', NULL, NULL);
INSERT INTO public.case_event VALUES (7, 'case-0003', 'SETTLED', '2027-03-10 09:14:00+00', 'user-nora', 'P-1', 750000.25);
INSERT INTO public.case_event VALUES (8, 'case-0004', 'CREATED', '2027-03-10 09:15:00+00', 'user-nora', NULL, NULL);
INSERT INTO public.case_event VALUES (9, 'case-0005', 'CREATED', '2027-03-10 09:16:00+00', 'user-niels', NULL, NULL);
INSERT INTO public.case_event VALUES (10, 'case-0005', 'SETTLED', '2027-03-10 09:17:00+00', 'user-niels', 'A', 40000.00);
INSERT INTO public.case_event VALUES (11, 'case-0005', 'SETTLED', '2027-03-10 09:18:00+00', 'user-nora', 'B', 60000.00);
INSERT INTO public.case_event VALUES (12, 'case-0006', 'CREATED', '2027-03-10 09:19:00+00', 'user-nora', NULL, NULL);
INSERT INTO public.case_event VALUES (13, 'case-0006', 'REJECTED', '2027-03-10 09:20:00+00', 'user-noah', 'Too large', NULL);
INSERT INTO public.case_event VALUES (14, 'case-0007', 'CREATED', '2027-03-10 09:21:00+00', 'user-niels', NULL, NULL);
INSERT INTO public.case_event VALUES (15, 'case-0007', 'CANCELLED', '2027-03-10 09:22:00+00', 'user-niels', NULL, NULL);
INSERT INTO public.case_event VALUES (16, 'case-0008', 'CREATED', '2027-03-10 09:23:00+00', 'user-nadia', NULL, NULL);
INSERT INTO public.case_event VALUES (17, 'case-0009', 'CREATED', '2027-03-10 09:24:00+00', 'user-sami', NULL, NULL);
INSERT INTO public.case_event VALUES (18, 'case-0010', 'CREATED', '2027-03-10 09:25:00+00', 'user-sofia', NULL, NULL);
INSERT INTO public.case_event VALUES (19, 'case-0011', 'CREATED', '2027-03-10 09:26:00+00', 'user-sami', NULL, NULL);
INSERT INTO public.case_event VALUES (20, 'case-0012', 'CREATED', '2027-03-10 09:27:00+00', 'user-sami', NULL, NULL);
INSERT INTO public.case_event VALUES (21, 'case-0013', 'CREATED', '2027-03-10 09:28:00+00', 'user-sofia', NULL, NULL);
INSERT INTO public.case_event VALUES (22, 'case-0014', 'CREATED', '2027-03-10 09:29:00+00', 'user-nora', NULL, NULL);
INSERT INTO public.client VALUES ('client-01', 'Alder Quay Group', 'DE', '2028-12-31', 'team-north');
INSERT INTO public.client VALUES ('client-02', 'Bramble & Finch', 'DE', '2027-03-10', 'team-north');
INSERT INTO public.client VALUES ('client-03', 'Copperfield Assets', 'FR', '2028-06-30', 'team-north');
INSERT INTO public.client VALUES ('client-04', 'Dunmore Reserve', 'NL', '2028-12-31', 'team-north');
INSERT INTO public.client VALUES ('client-05', 'Eastmoor Foundation', 'GB', '2028-12-31', 'team-south');
INSERT INTO public.client VALUES ('client-06', 'Foxglove Industries', 'GB', '2026-06-30', 'team-south');
INSERT INTO public.client VALUES ('client-07', 'Glenrowan AG', 'CH', '2028-12-31', 'team-north');
INSERT INTO public.client VALUES ('client-08', 'Hollis Park Group', 'US', '2028-12-31', 'team-south');
INSERT INTO public.client VALUES ('client-09', 'Isolde Shipping', 'SG', '2026-11-15', 'team-south');
INSERT INTO public.client VALUES ('client-10', 'Jessamine Energy', 'JP', '2028-12-31', 'team-north');
INSERT INTO public.client VALUES ('client-11', 'Kestrel Maritime', 'DE', '2028-12-31', 'team-south');
INSERT INTO public.client VALUES ('client-12', 'Larch & Lowe', 'GB', '2028-12-31', 'team-north');
INSERT INTO public.client VALUES ('x-1', 'Müller & Söhne', 'DE', '2030-01-01', 'team-south');
INSERT INTO public.client VALUES ('x-2', 'Café Zoë Holding', 'DE', '2030-01-01', 'team-south');
INSERT INTO public.desk VALUES ('desk-quarry', 'Quarry Lane Markets', 100000.00, 4000000.00, '{EUR,USD,CHF}', '{DE,FR,NL,CH}', true, 'Europe/Berlin', '17:00', 500000000.00);
INSERT INTO public.desk VALUES ('desk-tidewater', 'Tidewater Exchange', 50000.00, 1000000.00, '{GBP,EUR,USD}', '{GB,DE,FR,NL}', true, 'Europe/London', '16:30', 3000000.00);
INSERT INTO public.desk VALUES ('desk-saltmarsh', 'Saltmarsh Brokerage', 250000.00, 5000000.00, '{USD,EUR}', '{US,GB,DE,SG}', true, 'America/New_York', '16:00', 500000000.00);
INSERT INTO public.desk VALUES ('desk-ironwood', 'Ironwood Settlement', 100000.00, 3000000.00, '{USD,SGD,EUR}', '{SG,US,DE}', true, 'Asia/Singapore', '18:00', 9000000.00);
INSERT INTO public.desk VALUES ('desk-larkspur', 'Larkspur Trading House', 100000.00, 1500000.00, '{CHF,EUR}', '{CH,DE,FR}', false, 'Europe/Zurich', '17:30', 5000000.00);
INSERT INTO public.desk_fee_tier VALUES ('desk-quarry', 500000.00, 0.50);
INSERT INTO public.desk_fee_tier VALUES ('desk-quarry', 4000000.00, 0.40);
INSERT INTO public.desk_fee_tier VALUES ('desk-tidewater', 250000.00, 0.60);
INSERT INTO public.desk_fee_tier VALUES ('desk-tidewater', 1000000.00, 0.45);
INSERT INTO public.desk_fee_tier VALUES ('desk-saltmarsh', 1000000.00, 0.35);
INSERT INTO public.desk_fee_tier VALUES ('desk-saltmarsh', 5000000.00, 0.25);
INSERT INTO public.desk_fee_tier VALUES ('desk-ironwood', 1000000.00, 0.40);
INSERT INTO public.desk_fee_tier VALUES ('desk-ironwood', 3000000.00, 0.30);
INSERT INTO public.desk_fee_tier VALUES ('desk-larkspur', 750000.00, 0.40);
INSERT INTO public.desk_fee_tier VALUES ('desk-larkspur', 1500000.00, 0.30);
INSERT INTO public.session VALUES ('f603c267206c41074c8fd3acae48124eea337d02bdf301a0959b6155eea89eab', 'user-nora', '2027-03-10 09:00:00+00');
INSERT INTO public.session VALUES ('9fc0fc3ad1b54252c7f07c7c174836cfcca56744579e1f36a065c5d506d46842', 'user-niels', '2027-03-10 09:01:00+00');
INSERT INTO public.session VALUES ('531a60014883c6e6dac92c7be4640d55f10084b8ff22fff13810b375eecc1f11', 'user-nadia', '2027-03-10 09:02:00+00');
INSERT INTO public.session VALUES ('fd7ab276731739a9cc379d0a96ef07cf9c914358b51e241d7feb876187c29b9d', 'user-noah', '2027-03-10 09:03:00+00');
INSERT INTO public.session VALUES ('6bf4cfd89bce4f6a88847334609b40fcd4d4967439b2fe3ea98f5237dc61a62e', 'user-sami', '2027-03-10 09:04:00+00');
INSERT INTO public.session VALUES ('cde789b63cc67a7f14571d2505d77880db0d4b133b07b3b60baf5fa8ec0d12b2', 'user-sofia', '2027-03-10 09:05:00+00');
INSERT INTO public.session VALUES ('45d21e652b0b6c27ed6c0f65777ecfba8be346e65a263653426d0c344815e9a1', 'user-adam', '2027-03-10 09:06:00+00');
INSERT INTO public.team VALUES ('team-north', 'North');
INSERT INTO public.team VALUES ('team-south', 'South');
INSERT INTO public.trade_case VALUES ('case-0001', 1, '2dfc5266-6421-4e2e-baf8-480993333405', 'PENDING', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:08:00+00', 'user-nora', 0.00);
INSERT INTO public.trade_case VALUES ('case-0002', 2, '51538a6c-7236-47af-99ce-d9bde7b5f402', 'PENDING', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 2000000.00, 0.40, 8000.00, '2027-03-10 09:09:00+00', 'user-nora', 0.00);
INSERT INTO public.trade_case VALUES ('case-0003', 3, '822ccc57-a045-46c1-a5b4-ccfb79de87c3', 'PARTIALLY_SETTLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 2000000.00, 0.40, 8000.00, '2027-03-10 09:11:00+00', 'user-niels', 750000.25);
INSERT INTO public.trade_case VALUES ('case-0004', 4, '8c0bc785-4e8a-48eb-b86d-f961c166859e', 'APPROVED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 100000.00, 0.50, 500.00, '2027-03-10 09:15:00+00', 'user-nora', 0.00);
INSERT INTO public.trade_case VALUES ('case-0005', 5, '8544f2e9-a904-4d48-a946-fc4a6adeff2e', 'SETTLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 100000.00, 0.50, 500.00, '2027-03-10 09:16:00+00', 'user-niels', 100000.00);
INSERT INTO public.trade_case VALUES ('case-0006', 6, 'c0a81f69-824f-4c3a-b35b-e0ba239ccc5e', 'REJECTED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:19:00+00', 'user-nora', 0.00);
INSERT INTO public.trade_case VALUES ('case-0007', 7, 'a78f8be0-de04-4dd1-b3ad-87fe6f6231e7', 'CANCELLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:21:00+00', 'user-niels', 0.00);
INSERT INTO public.trade_case VALUES ('case-0008', 8, 'bb9464b1-844d-40fa-8134-7d529b018d2a', 'PENDING', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:23:00+00', 'user-nadia', 0.00);
INSERT INTO public.trade_case VALUES ('case-0009', 9, 'd65967f6-f2da-45e3-bc8c-5492f2437bed', 'PENDING', 'team-south', 'x-1', 'desk-ironwood', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:24:00+00', 'user-sami', 0.00);
INSERT INTO public.trade_case VALUES ('case-0010', 10, 'e56d238f-2876-49af-854d-00a00adb8fbf', 'APPROVED', 'team-south', 'x-2', 'desk-ironwood', 'BUY', 'BTC', 'EUR', 300000.00, 0.40, 1200.00, '2027-03-10 09:25:00+00', 'user-sofia', 0.00);
INSERT INTO public.trade_case VALUES ('case-0011', 11, 'fdfb3480-1ef0-4552-968f-1e1b80a6b50c', 'PENDING', 'team-south', 'client-05', 'desk-tidewater', 'BUY', 'BTC', 'GBP', 1000000.00, 0.45, 4500.00, '2027-03-10 09:26:00+00', 'user-sami', 0.00);
INSERT INTO public.trade_case VALUES ('case-0012', 12, 'cf52dec7-5d78-4698-8333-716d14de00e2', 'PENDING', 'team-south', 'client-05', 'desk-tidewater', 'BUY', 'BTC', 'GBP', 1000000.00, 0.45, 4500.00, '2027-03-10 09:27:00+00', 'user-sami', 0.00);
INSERT INTO public.trade_case VALUES ('case-0013', 13, '9cccf783-60dc-4a6b-a790-14876373f2d2', 'APPROVED', 'team-south', 'client-05', 'desk-tidewater', 'BUY', 'BTC', 'GBP', 500000.00, 0.45, 2250.00, '2027-03-10 09:28:00+00', 'user-sofia', 0.00);
INSERT INTO public.trade_case VALUES ('case-0014', 14, '90a11a57-1bb7-4161-b2a6-ace33eceacb9', 'APPROVED', 'team-north', 'client-12', 'desk-tidewater', 'BUY', 'BTC', 'GBP', 400000.00, 0.45, 1800.00, '2027-03-10 09:29:00+00', 'user-nora', 0.00);
SELECT pg_catalog.setval('public.case_event_id_seq', 22, true);
SELECT pg_catalog.setval('public.sign_in_lock_id_seq', 1, false);
SELECT pg_catalog.setval('public.trade_case_number_seq', 14, true);
ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.app_user
    ADD CONSTRAINT app_user_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.case_event
    ADD CONSTRAINT case_event_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.client
    ADD CONSTRAINT client_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.desk_fee_tier
    ADD CONSTRAINT desk_fee_tier_pkey PRIMARY KEY (desk_id, up_to);
ALTER TABLE ONLY public.desk
    ADD CONSTRAINT desk_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.sign_in_failure
    ADD CONSTRAINT sign_in_failure_pkey PRIMARY KEY (email);
ALTER TABLE ONLY public.sign_in_lock
    ADD CONSTRAINT sign_in_lock_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.team
    ADD CONSTRAINT team_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.trade_case
    ADD CONSTRAINT trade_case_pkey PRIMARY KEY (id);
CREATE UNIQUE INDEX app_user_email_key ON public.app_user USING btree (email);
CREATE INDEX case_event_case_id_id_idx ON public.case_event USING btree (case_id, id);
CREATE UNIQUE INDEX case_event_one_approval_per_person ON public.case_event USING btree (case_id, by_id) WHERE (type = 'APPROVED'::public.case_event_type);
CREATE INDEX client_team_id_idx ON public.client USING btree (team_id);
CREATE INDEX session_signed_in_at_idx ON public.session USING btree (signed_in_at);
CREATE INDEX sign_in_lock_email_locked_at_idx ON public.sign_in_lock USING btree (email, locked_at);
CREATE INDEX trade_case_client_id_idx ON public.trade_case USING btree (client_id);
CREATE INDEX trade_case_created_at_number_idx ON public.trade_case USING btree (created_at DESC, number DESC);
CREATE UNIQUE INDEX trade_case_created_by_id_request_id_key ON public.trade_case USING btree (created_by_id, request_id);
CREATE INDEX trade_case_desk_id_currency_status_idx ON public.trade_case USING btree (desk_id, currency, status);
CREATE UNIQUE INDEX trade_case_number_key ON public.trade_case USING btree (number);
CREATE INDEX trade_case_team_id_created_at_number_idx ON public.trade_case USING btree (team_id, created_at DESC, number DESC);
ALTER TABLE ONLY public.app_user
    ADD CONSTRAINT app_user_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.team(id) ON UPDATE CASCADE ON DELETE SET NULL;
ALTER TABLE ONLY public.case_event
    ADD CONSTRAINT case_event_by_id_fkey FOREIGN KEY (by_id) REFERENCES public.app_user(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.case_event
    ADD CONSTRAINT case_event_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.trade_case(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.client
    ADD CONSTRAINT client_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.team(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.desk_fee_tier
    ADD CONSTRAINT desk_fee_tier_desk_id_fkey FOREIGN KEY (desk_id) REFERENCES public.desk(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.session
    ADD CONSTRAINT session_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.app_user(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.trade_case
    ADD CONSTRAINT trade_case_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.client(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.trade_case
    ADD CONSTRAINT trade_case_created_by_id_fkey FOREIGN KEY (created_by_id) REFERENCES public.app_user(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.trade_case
    ADD CONSTRAINT trade_case_desk_id_fkey FOREIGN KEY (desk_id) REFERENCES public.desk(id) ON UPDATE CASCADE ON DELETE RESTRICT;
ALTER TABLE ONLY public.trade_case
    ADD CONSTRAINT trade_case_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.team(id) ON UPDATE CASCADE ON DELETE RESTRICT;
