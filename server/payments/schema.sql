-- JavaQuest: схема PostgreSQL для будущего сайта. Деньги хранятся в копейках.
CREATE TABLE users (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text NOT NULL,
    password_hash text NOT NULL,
    name          text NOT NULL DEFAULT '',
    role          text NOT NULL DEFAULT 'student' CHECK (role IN ('student','mentor','admin')),
    utm_source    text,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE consents (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('personal_data','offer','marketing')),
    version     text NOT NULL,
    accepted_at timestamptz NOT NULL DEFAULT now(),
    revoked_at  timestamptz
);

CREATE TABLE plans (
    code          text PRIMARY KEY,
    title         text NOT NULL,
    price_kopecks int  NOT NULL CHECK (price_kopecks > 0),
    days          int  CHECK (days > 0)          -- NULL: бессрочно
);

CREATE TABLE payments (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         bigint NOT NULL REFERENCES users,
    plan_code       text   NOT NULL REFERENCES plans,
    amount_kopecks  int    NOT NULL CHECK (amount_kopecks > 0),
    status          text   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','canceled','refunded')),
    provider_id     text   UNIQUE,
    idempotence_key uuid   NOT NULL UNIQUE,
    created_at      timestamptz NOT NULL DEFAULT now(),
    paid_at         timestamptz
);
CREATE INDEX payments_user_idx ON payments (user_id);

CREATE TABLE payment_events (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    provider_id text  NOT NULL,
    event       text  NOT NULL,
    body        jsonb NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (provider_id, event)
);

CREATE TABLE subscriptions (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    plan_code  text   NOT NULL REFERENCES plans,
    payment_id bigint NOT NULL UNIQUE REFERENCES payments,
    starts_at  timestamptz NOT NULL DEFAULT now(),
    ends_at    timestamptz CHECK (ends_at > starts_at)
);
CREATE INDEX subscriptions_user_idx ON subscriptions (user_id);

CREATE TABLE progress (
    user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    kind       text   NOT NULL CHECK (kind IN ('lesson','task','sql','card','ticket')),
    item_id    text   NOT NULL,
    status     text   NOT NULL,
    xp         int    NOT NULL DEFAULT 0 CHECK (xp >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, kind, item_id)
);

CREATE TABLE reviews (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
    mentor_id   bigint REFERENCES users,
    project_id  text   NOT NULL,
    ticket_no   int    NOT NULL,
    pr_url      text   NOT NULL,
    status      text   NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','changes','accepted')),
    comment     text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz
);
CREATE INDEX reviews_queue_idx ON reviews (status, created_at);

INSERT INTO plans (code, title, price_kopecks, days) VALUES
    ('month', 'Pro на месяц', 29900, 30),
    ('year',  'Pro на год',  199000, 365),
    ('review','Ревью проекта ментором', 150000, NULL);
