import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Extensions ────────────────────────────────────────────────────────────
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // ── Enums ─────────────────────────────────────────────────────────────────
    await queryRunner.query(
      `CREATE TYPE visibility_status_enum AS ENUM ('visible', 'hidden', 'ghost')`,
    );
    await queryRunner.query(
      `CREATE TYPE chat_status_enum AS ENUM ('active', 'expired', 'saved')`,
    );
    await queryRunner.query(
      `CREATE TYPE message_status_enum AS ENUM ('sent', 'delivered', 'read')`,
    );

    // ── users ─────────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id"           UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        "username"     VARCHAR(50) NOT NULL UNIQUE,
        "avatar_url"   TEXT,
        "is_anonymous" BOOLEAN     NOT NULL DEFAULT TRUE,
        "created_at"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updated_at"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(`CREATE INDEX idx_users_username ON "users" ("username")`);

    // ── ghost_profiles ────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "ghost_profiles" (
        "id"                UUID                   PRIMARY KEY DEFAULT uuid_generate_v4(),
        "user_id"           UUID                   NOT NULL UNIQUE,
        "display_name"      VARCHAR(50),
        "avatar_url"        TEXT,
        "visibility_status" visibility_status_enum NOT NULL DEFAULT 'visible',
        "latitude"          DECIMAL(9,6),
        "longitude"         DECIMAL(9,6),
        "last_seen_at"      TIMESTAMPTZ,
        "created_at"        TIMESTAMPTZ            NOT NULL DEFAULT NOW(),
        "updated_at"        TIMESTAMPTZ            NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_ghost_user
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_ghost_user_id   ON "ghost_profiles" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_ghost_visibility ON "ghost_profiles" ("visibility_status")`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_ghost_location   ON "ghost_profiles" ("latitude", "longitude")`,
    );

    // ── chats ─────────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "chats" (
        "id"              UUID             PRIMARY KEY DEFAULT uuid_generate_v4(),
        "user1_id"        UUID             NOT NULL,
        "user2_id"        UUID             NOT NULL,
        "status"          chat_status_enum NOT NULL DEFAULT 'active',
        "trust_score"     INT              NOT NULL DEFAULT 0,
        "expires_at"      TIMESTAMPTZ,
        "last_message_at" TIMESTAMPTZ,
        "created_at"      TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
        "updated_at"      TIMESTAMPTZ      NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_chat_user1  FOREIGN KEY ("user1_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT fk_chat_user2  FOREIGN KEY ("user2_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT chk_chat_users CHECK ("user1_id" <> "user2_id"),
        CONSTRAINT uq_chat_pair   UNIQUE ("user1_id", "user2_id")
      )
    `);
    await queryRunner.query(`CREATE INDEX idx_chats_user1     ON "chats" ("user1_id")`);
    await queryRunner.query(`CREATE INDEX idx_chats_user2     ON "chats" ("user2_id")`);
    await queryRunner.query(`CREATE INDEX idx_chats_status    ON "chats" ("status")`);
    await queryRunner.query(`CREATE INDEX idx_chats_expires   ON "chats" ("expires_at")`);

    // ── messages ──────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id"         UUID                 PRIMARY KEY DEFAULT uuid_generate_v4(),
        "chat_id"    UUID                 NOT NULL,
        "sender_id"  UUID                 NOT NULL,
        "content"    TEXT                 NOT NULL,
        "status"     message_status_enum  NOT NULL DEFAULT 'sent',
        "created_at" TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_message_chat   FOREIGN KEY ("chat_id")   REFERENCES "chats" ("id") ON DELETE CASCADE,
        CONSTRAINT fk_message_sender FOREIGN KEY ("sender_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX idx_messages_chat_id   ON "messages" ("chat_id")`);
    await queryRunner.query(`CREATE INDEX idx_messages_sender_id ON "messages" ("sender_id")`);
    await queryRunner.query(
      `CREATE INDEX idx_messages_chat_created ON "messages" ("chat_id", "created_at")`,
    );

    // ── saved_contacts ────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE "saved_contacts" (
        "id"            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
        "saver_id"      UUID        NOT NULL,
        "saved_user_id" UUID        NOT NULL,
        "chat_id"       UUID        NOT NULL,
        "nickname"      VARCHAR(50),
        "created_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT fk_sc_saver      FOREIGN KEY ("saver_id")      REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT fk_sc_saved_user FOREIGN KEY ("saved_user_id") REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT fk_sc_chat       FOREIGN KEY ("chat_id")       REFERENCES "chats" ("id") ON DELETE CASCADE,
        CONSTRAINT uq_sc_pair       UNIQUE ("saver_id", "saved_user_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_sc_saver_id      ON "saved_contacts" ("saver_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_sc_saved_user_id ON "saved_contacts" ("saved_user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "saved_contacts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "chats"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ghost_profiles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
    await queryRunner.query(`DROP TYPE IF EXISTS message_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS chat_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS visibility_status_enum`);
  }
}
