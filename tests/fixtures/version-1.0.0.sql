-- The database of version 1.0.0 with cases in every state, made by using that version and pg_dump. Do not edit.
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
    note text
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
    CONSTRAINT trade_case_amount_positive CHECK ((amount > (0)::numeric)),
    CONSTRAINT trade_case_currency_is_code CHECK ((currency ~ '^[A-Z]{3}$'::text))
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
INSERT INTO public._prisma_migrations VALUES ('bf1d0a6e-c865-4092-b531-c4e243390f2c', '0b4fa61b89cbd596eee037f5102845189a4ebcebf20f72435270964056b278b7', '2026-12-30 14:47:25.570479+00', '20261230000000_init', NULL, NULL, '2026-12-30 14:47:25.469824+00', 1);
INSERT INTO public.app_user VALUES ('user-nora', 'Nora Lind', 'nora.lind@otc.example', 'TRADER', 'team-north', '8edc530b2f5dc385eed4dd9aed14b097:7bab056524d8d0864d6c8102209338abb8c164da24333f30fdae58987075aa60');
INSERT INTO public.app_user VALUES ('user-niels', 'Niels Aro', 'niels.aro@otc.example', 'TRADER', 'team-north', '9ff6024a3b008ead4a9c11b23f283b4d:90b0bb6a5ad54850e293525062f2be5356517904151948c5522fd8a73800572d');
INSERT INTO public.app_user VALUES ('user-nadia', 'Nadia Berg', 'nadia.berg@otc.example', 'APPROVER', 'team-north', '720eae70e5c44f317f88b70d74725851:edb789f33e70451f2f829d392909afb8b0cbfeeafaadafd6daced73d20002c98');
INSERT INTO public.app_user VALUES ('user-noah', 'Noah Vance', 'noah.vance@otc.example', 'APPROVER', 'team-north', 'f6839374aec22625a745fbf05ff7e0bb:b48c64f85480e3ead4befef1a8361a25a5faf53a86a1449fe69d346f2b34287b');
INSERT INTO public.app_user VALUES ('user-sami', 'Sami Okoye', 'sami.okoye@otc.example', 'TRADER', 'team-south', '6e852c5ccdc3aa94fd2b46ca948a7885:5a97ba889aa6f7fa9f6c1d628bb71b087b50f8bdebe7822fc79f0eca28f27d13');
INSERT INTO public.app_user VALUES ('user-selma', 'Selma Ruiz', 'selma.ruiz@otc.example', 'TRADER', 'team-south', '8c95d5558d77f7bfd50807c3e7a027cb:ecf5c0a18abf36402baeab918ab085c1757857d1fecd9f8710b47d9178b61018');
INSERT INTO public.app_user VALUES ('user-sofia', 'Sofia Marsh', 'sofia.marsh@otc.example', 'APPROVER', 'team-south', '1d0b834de70ea85442a130eec15db073:fd46a3ce99fe1339b81c54e1b6e4673c7f45bf614b0083a1a7f80b7536b4603f');
INSERT INTO public.app_user VALUES ('user-silas', 'Silas Thorn', 'silas.thorn@otc.example', 'APPROVER', 'team-south', '84c6ce99729a3a10ea5d00f27fed9282:da07d133422012829a7a5b8fc2a44ac1e6c2c32454b2ede0099a3e1c4506dc66');
INSERT INTO public.app_user VALUES ('user-adam', 'Adam Frost', 'adam.frost@otc.example', 'ADMIN', NULL, '22e22ced5f20a972cbc11e8f202d7bfe:d3db86a172570125a38a2af51552261af78166239fcca1a1a3adbdc7a85442f7');
INSERT INTO public.case_event VALUES (1, 'case-0001', 'CREATED', '2027-03-10 09:08:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (2, 'case-0002', 'CREATED', '2027-03-10 09:09:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (3, 'case-0003', 'CREATED', '2027-03-10 09:10:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (4, 'case-0003', 'APPROVED', '2027-03-10 09:11:00+00', 'user-nadia', NULL);
INSERT INTO public.case_event VALUES (5, 'case-0004', 'CREATED', '2027-03-10 09:12:00+00', 'user-niels', NULL);
INSERT INTO public.case_event VALUES (6, 'case-0005', 'CREATED', '2027-03-10 09:13:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (7, 'case-0005', 'APPROVED', '2027-03-10 09:14:00+00', 'user-noah', NULL);
INSERT INTO public.case_event VALUES (8, 'case-0005', 'SETTLED', '2027-03-10 09:15:00+00', 'user-niels', 'SWIFT ''ü'' "4711"
line 2');
INSERT INTO public.case_event VALUES (9, 'case-0006', 'CREATED', '2027-03-10 09:16:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (10, 'case-0006', 'SETTLED', '2027-03-10 09:17:00+00', 'user-nora', '=1+1');
INSERT INTO public.case_event VALUES (11, 'case-0007', 'CREATED', '2027-03-10 09:18:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (12, 'case-0007', 'REJECTED', '2027-03-10 09:19:00+00', 'user-nadia', 'Too large');
INSERT INTO public.case_event VALUES (13, 'case-0008', 'CREATED', '2027-03-10 09:20:00+00', 'user-niels', NULL);
INSERT INTO public.case_event VALUES (14, 'case-0008', 'CANCELLED', '2027-03-10 09:21:00+00', 'user-niels', NULL);
INSERT INTO public.case_event VALUES (15, 'case-0009', 'CREATED', '2027-03-10 09:22:00+00', 'user-nora', NULL);
INSERT INTO public.case_event VALUES (16, 'case-0009', 'APPROVED', '2027-03-10 09:23:00+00', 'user-nadia', NULL);
INSERT INTO public.case_event VALUES (17, 'case-0009', 'CANCELLED', '2027-03-10 09:24:00+00', 'user-noah', 'Client left');
INSERT INTO public.case_event VALUES (18, 'case-0010', 'CREATED', '2027-03-10 09:25:00+00', 'user-nadia', NULL);
INSERT INTO public.case_event VALUES (19, 'case-0011', 'CREATED', '2027-03-10 09:26:00+00', 'user-sami', NULL);
INSERT INTO public.case_event VALUES (20, 'case-0012', 'CREATED', '2027-03-10 09:27:00+00', 'user-sami', NULL);
INSERT INTO public.case_event VALUES (21, 'case-0012', 'APPROVED', '2027-03-10 09:28:00+00', 'user-sofia', NULL);
INSERT INTO public.case_event VALUES (22, 'case-0012', 'SETTLED', '2027-03-10 09:29:00+00', 'user-sofia', 'S-1');
INSERT INTO public.case_event VALUES (23, 'case-0013', 'CREATED', '2027-03-10 09:30:00+00', 'user-sofia', NULL);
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
INSERT INTO public.client VALUES ('x-1', 'Übersee, Reed & Co', 'DE', '2030-01-01', 'team-north');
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
INSERT INTO public.session VALUES ('3714e85c4268e9e11416f0aa6c05a3ec8a95dfd2ff49c123d6c1fb6d028665a5', 'user-nora', '2027-03-10 09:00:00+00');
INSERT INTO public.session VALUES ('e0b87dfd9f29f01e4898a458d16f96d2eb1cf451e66cce91ca87429907c3a97e', 'user-niels', '2027-03-10 09:01:00+00');
INSERT INTO public.session VALUES ('4d878d2b3e683411c3988ca2f6a2eb65bdd1fc884edaee5144a8a9eb3b2d04f4', 'user-nadia', '2027-03-10 09:02:00+00');
INSERT INTO public.session VALUES ('2822bffce8ebe195c0046ac9f59375f2a81fd579716c1e7f65d6efa3a68aa3ca', 'user-noah', '2027-03-10 09:03:00+00');
INSERT INTO public.session VALUES ('40bc8d1213de6dc10bc5e1041f8088d6b98d9e774b474045d3cb5a9aa504ab1d', 'user-sami', '2027-03-10 09:04:00+00');
INSERT INTO public.session VALUES ('3f8c305559555617df7c207f147e190603179a2c3d8c4d8cf65d94008082e81a', 'user-sofia', '2027-03-10 09:05:00+00');
INSERT INTO public.session VALUES ('caeaf49cb91c9bae31b1e5c3e18b167d164c096d5c4b7c340cd3ac7baeec0fad', 'user-adam', '2027-03-10 09:06:00+00');
INSERT INTO public.team VALUES ('team-north', 'North');
INSERT INTO public.team VALUES ('team-south', 'South');
INSERT INTO public.trade_case VALUES ('case-0001', 1, 'dc11d6e9-5140-48ff-a2e2-f35a89a1a6cb', 'PENDING', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 600000.00, 0.40, 2400.00, '2027-03-10 09:08:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0002', 2, 'f8d4610f-63f8-4951-9fd4-fdb31d1c36b4', 'PENDING', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 2000000.00, 0.40, 8000.00, '2027-03-10 09:09:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0003', 3, '9bd4c745-2062-4918-ae3d-22c5c61863bf', 'APPROVED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 2000000.01, 0.40, 8000.00, '2027-03-10 09:10:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0004', 4, '9fff08e0-a9be-48cd-879c-6b403aea377a', 'APPROVED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 100000.00, 0.50, 500.00, '2027-03-10 09:12:00+00', 'user-niels');
INSERT INTO public.trade_case VALUES ('case-0005', 5, '9dab63b6-abc3-4067-a42f-cc8bb78f2b16', 'SETTLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 3000000.00, 0.40, 12000.00, '2027-03-10 09:13:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0006', 6, 'db903b46-382e-4e6d-849f-6be3d80ad8e8', 'SETTLED', 'team-north', 'client-03', 'desk-quarry', 'SELL', 'ETH', 'EUR', 120000.55, 0.50, 600.00, '2027-03-10 09:16:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0007', 7, 'c911b117-ab57-480e-b173-b619e20f83c8', 'REJECTED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 2500000.00, 0.40, 10000.00, '2027-03-10 09:18:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0008', 8, '43070b97-b34e-4439-945c-ab9a57ad4cc7', 'CANCELLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 700000.00, 0.40, 2800.00, '2027-03-10 09:20:00+00', 'user-niels');
INSERT INTO public.trade_case VALUES ('case-0009', 9, 'bc5563a9-d631-4599-8d0d-cb06f34c789c', 'CANCELLED', 'team-north', 'client-03', 'desk-quarry', 'BUY', 'BTC', 'EUR', 1600000.00, 0.40, 6400.00, '2027-03-10 09:22:00+00', 'user-nora');
INSERT INTO public.trade_case VALUES ('case-0010', 10, '9cdea37b-5bed-446f-aeeb-4bcfdb85b7dc', 'PENDING', 'team-north', 'x-1', 'desk-quarry', 'BUY', 'BTC', 'EUR', 1700000.00, 0.40, 6800.00, '2027-03-10 09:25:00+00', 'user-nadia');
INSERT INTO public.trade_case VALUES ('case-0011', 11, '102d8d73-2714-4b1d-b801-8ff77993dce5', 'PENDING', 'team-south', 'client-11', 'desk-tidewater', 'BUY', 'BTC', 'EUR', 1000000.00, 0.45, 4500.00, '2027-03-10 09:26:00+00', 'user-sami');
INSERT INTO public.trade_case VALUES ('case-0012', 12, 'f4605e2c-8ff0-4361-bcaf-d585b93953ad', 'SETTLED', 'team-south', 'client-11', 'desk-ironwood', 'BUY', 'BTC', 'USD', 2900000.00, 0.30, 8700.00, '2027-03-10 09:27:00+00', 'user-sami');
INSERT INTO public.trade_case VALUES ('case-0013', 13, '13d92f80-54e9-4957-a444-f8783ceb1690', 'PENDING', 'team-south', 'client-11', 'desk-ironwood', 'BUY', 'BTC', 'USD', 1500000.00, 0.30, 4500.00, '2027-03-10 09:30:00+00', 'user-sofia');
SELECT pg_catalog.setval('public.case_event_id_seq', 23, true);
SELECT pg_catalog.setval('public.sign_in_lock_id_seq', 1, false);
SELECT pg_catalog.setval('public.trade_case_number_seq', 13, true);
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
