-- EasyGo Vervoer tek başlangıç migration'ı: bütün ilk sürüm veri modeli.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('OWNER', 'ADMIN', 'DRIVER', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "locale" AS ENUM ('NL', 'EN', 'TR');

-- CreateEnum
CREATE TYPE "theme" AS ENUM ('SYSTEM', 'LIGHT', 'DARK');

-- CreateEnum
CREATE TYPE "resource_type" AS ENUM ('VEHICLE', 'DRIVER');

-- CreateEnum
CREATE TYPE "vehicle_status" AS ENUM ('ACTIVE', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- CreateEnum
CREATE TYPE "block_type" AS ENUM ('HOLD', 'CONFIRMED', 'CLOSED');

-- CreateEnum
CREATE TYPE "day_exception_kind" AS ENUM ('CLOSED', 'OTHER_HOURS', 'HOLIDAY', 'VACATION');

-- CreateEnum
CREATE TYPE "version_status" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "route_direction" AS ENUM ('ONE_WAY', 'BOTH');

-- CreateEnum
CREATE TYPE "pricing_source" AS ENUM ('DISTANCE', 'FIXED', 'MANUAL');

-- CreateEnum
CREATE TYPE "quote_request_status" AS ENUM ('NEW', 'QUOTED', 'CONVERTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "booking_source" AS ENUM ('WEB', 'MANUAL');

-- CreateEnum
CREATE TYPE "acceptance_method" AS ENUM ('WEB', 'PHONE', 'EMAIL', 'IN_PERSON');

-- CreateEnum
CREATE TYPE "payment_choice" AS ENUM ('ONLINE', 'IN_VEHICLE');

-- CreateEnum
CREATE TYPE "in_vehicle_method" AS ENUM ('CASH', 'PIN');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('PENDING', 'ALTERNATIVE_PROPOSED', 'CONFIRMED', 'REJECTED', 'DECLINED', 'EXPIRED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "ride_status" AS ENUM ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NOT_ACCEPTED');

-- CreateEnum
CREATE TYPE "ride_incident_kind" AS ENUM ('NO_SHOW', 'TERMINATED_EARLY');

-- CreateEnum
CREATE TYPE "proposal_status" AS ENUM ('ACTIVE', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'SUPERSEDED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "token_purpose" AS ENUM ('BOOKING_VIEW', 'PROPOSAL_RESPONSE', 'RIDE_CANCEL', 'PAYMENT', 'DOCUMENT_VIEW');

-- CreateEnum
CREATE TYPE "provider_environment" AS ENUM ('FAKE', 'TEST', 'LIVE');

-- CreateEnum
CREATE TYPE "payment_attempt_status" AS ENUM ('CREATED', 'OPEN', 'PENDING', 'PAID', 'FAILED', 'CANCELED', 'EXPIRED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "settlement_method" AS ENUM ('ONLINE', 'CASH', 'POS');

-- CreateEnum
CREATE TYPE "cancellation_initiator" AS ENUM ('CUSTOMER', 'COMPANY');

-- CreateEnum
CREATE TYPE "cancellation_decision" AS ENUM ('FREE', 'REVIEW', 'WAIVED', 'CHARGED');

-- CreateEnum
CREATE TYPE "refund_status" AS ENUM ('REQUESTED', 'PENDING', 'SUCCEEDED', 'FAILED', 'REVIEW', 'CANCELED');

-- CreateEnum
CREATE TYPE "refund_channel" AS ENUM ('PROVIDER', 'CASH', 'POS', 'BANK');

-- CreateEnum
CREATE TYPE "payment_review_kind" AS ENUM ('LATE_PAYMENT', 'DUPLICATE_PAYMENT', 'AMOUNT_MISMATCH', 'CURRENCY_MISMATCH', 'PROFILE_MISMATCH', 'CHARGEBACK', 'REFUND_MISMATCH', 'OTHER');

-- CreateEnum
CREATE TYPE "review_status" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "dispute_status" AS ENUM ('OPEN', 'UPHELD', 'REJECTED');

-- CreateEnum
CREATE TYPE "document_type" AS ENUM ('INVOICE', 'CREDIT_NOTE', 'RIDE_RECEIPT');

-- CreateEnum
CREATE TYPE "document_source" AS ENUM ('SETTLEMENT', 'RIDE', 'REFUND');

-- CreateEnum
CREATE TYPE "contact_kind" AS ENUM ('QUESTION', 'COMPLAINT');

-- CreateEnum
CREATE TYPE "contact_status" AS ENUM ('NEW', 'IN_PROGRESS', 'ANSWERED', 'CLOSED');

-- CreateEnum
CREATE TYPE "privacy_request_kind" AS ENUM ('EXPORT', 'ERASURE');

-- CreateEnum
CREATE TYPE "privacy_request_status" AS ENUM ('RECEIVED', 'VERIFIED', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "outbox_status" AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "delivery_channel" AS ENUM ('EMAIL', 'IN_APP', 'PUSH');

-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('PENDING', 'SENDING', 'SENT', 'DELIVERED', 'SKIPPED', 'FAILED', 'UNKNOWN');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
    "role" "user_role" NOT NULL DEFAULT 'CUSTOMER',
    "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "theme" "theme" NOT NULL DEFAULT 'SYSTEM',
    "reminder_emails" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ(3),
    "disabled_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(3),
    "refresh_token_expires_at" TIMESTAMPTZ(3),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "two_factors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "secret" TEXT NOT NULL,
    "backup_codes" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "failed_verification_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),

    CONSTRAINT "two_factors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "last_request" BIGINT NOT NULL,

    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "token_digest" TEXT NOT NULL,
    "invited_by_id" UUID,
    "accepted_by_id" UUID,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "company_name" TEXT,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "internal_note" TEXT,
    "anonymized_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "type" "resource_type" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "resource_id" UUID NOT NULL,
    "resource_type" "resource_type" NOT NULL DEFAULT 'VEHICLE',
    "name" TEXT NOT NULL,
    "license_plate" TEXT,
    "vehicle_class" TEXT NOT NULL DEFAULT 'STANDARD',
    "passenger_capacity" INTEGER NOT NULL,
    "status" "vehicle_status" NOT NULL DEFAULT 'ACTIVE',
    "status_note" TEXT,
    "base_area_id" UUID,
    "base_label" TEXT,
    "base_latitude" DECIMAL(9,6),
    "base_longitude" DECIMAL(9,6),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "resource_id" UUID NOT NULL,
    "resource_type" "resource_type" NOT NULL DEFAULT 'DRIVER',
    "user_id" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_windows" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "resource_id" UUID,
    "weekday" INTEGER NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "end_minute" INTEGER NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_until" DATE,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_exceptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "resource_id" UUID,
    "kind" "day_exception_kind" NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "start_minute" INTEGER,
    "end_minute" INTEGER,
    "reason" TEXT,
    "created_by_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "resource_id" UUID NOT NULL,
    "ride_id" UUID,
    "proposal_id" UUID,
    "type" "block_type" NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "occupied_range" tstzrange GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)'::text)) STORED,
    "expires_at" TIMESTAMPTZ(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT,
    "created_by_id" UUID,
    "released_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ride_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "assigned_by_id" UUID,
    "reason" TEXT,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "ride_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_areas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_base" BOOLEAN NOT NULL DEFAULT false,
    "is_core" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "service_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_area_settlements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "service_area_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "settlement_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "service_area_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "popular_places" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "settlement_code" TEXT,
    "source" TEXT NOT NULL,
    "source_ref" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "verified_at" TIMESTAMPTZ(3),
    "active" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "popular_places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "popular_place_translations" (
    "popular_place_id" UUID NOT NULL,
    "locale" "locale" NOT NULL,
    "name" TEXT NOT NULL,
    "meeting_point" TEXT,

    CONSTRAINT "popular_place_translations_pkey" PRIMARY KEY ("popular_place_id","locale")
);

-- CreateTable
CREATE TABLE "pricing_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" INTEGER NOT NULL,
    "status" "version_status" NOT NULL DEFAULT 'DRAFT',
    "effective_from" TIMESTAMPTZ(3),
    "per_km_cents" INTEGER NOT NULL,
    "minimum_cents" INTEGER NOT NULL,
    "vat_bps" INTEGER NOT NULL,
    "start_enabled" BOOLEAN NOT NULL DEFAULT false,
    "start_cents" INTEGER NOT NULL DEFAULT 0,
    "per_minute_enabled" BOOLEAN NOT NULL DEFAULT false,
    "per_minute_cents" INTEGER NOT NULL DEFAULT 0,
    "per_stop_enabled" BOOLEAN NOT NULL DEFAULT false,
    "per_stop_cents" INTEGER NOT NULL DEFAULT 0,
    "waiting_enabled" BOOLEAN NOT NULL DEFAULT false,
    "waiting_per_minute_cents" INTEGER NOT NULL DEFAULT 0,
    "night_enabled" BOOLEAN NOT NULL DEFAULT false,
    "night_multiplier_bps" INTEGER NOT NULL DEFAULT 10000,
    "night_start_minute" INTEGER NOT NULL DEFAULT 1320,
    "night_end_minute" INTEGER NOT NULL DEFAULT 360,
    "weekend_enabled" BOOLEAN NOT NULL DEFAULT false,
    "weekend_multiplier_bps" INTEGER NOT NULL DEFAULT 10000,
    "holiday_enabled" BOOLEAN NOT NULL DEFAULT false,
    "holiday_multiplier_bps" INTEGER NOT NULL DEFAULT 10000,
    "out_of_region_enabled" BOOLEAN NOT NULL DEFAULT false,
    "out_of_region_cents" INTEGER NOT NULL DEFAULT 0,
    "empty_drive_enabled" BOOLEAN NOT NULL DEFAULT false,
    "empty_drive_per_km_cents" INTEGER NOT NULL DEFAULT 0,
    "return_discount_enabled" BOOLEAN NOT NULL DEFAULT false,
    "return_discount_bps" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "created_by_id" UUID,
    "published_by_id" UUID,
    "published_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixed_routes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pricing_version_id" UUID NOT NULL,
    "origin_area_id" UUID NOT NULL,
    "destination_area_id" UUID NOT NULL,
    "direction" "route_direction" NOT NULL DEFAULT 'ONE_WAY',
    "vehicle_class" TEXT NOT NULL DEFAULT 'STANDARD',
    "price_cents" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "valid_from" TIMESTAMPTZ(3),
    "valid_until" TIMESTAMPTZ(3),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tariff_holidays" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "pricing_version_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "tariff_holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" INTEGER NOT NULL,
    "status" "version_status" NOT NULL DEFAULT 'DRAFT',
    "free_minutes" INTEGER NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "published_by_id" UUID,
    "published_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "policy_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "policy_tiers" (
    "policy_version_id" UUID NOT NULL,
    "tier_index" INTEGER NOT NULL,
    "lower_cents" INTEGER NOT NULL,
    "cap_cents" INTEGER NOT NULL,

    CONSTRAINT "policy_tiers_pkey" PRIMARY KEY ("policy_version_id","tier_index")
);

-- CreateTable
CREATE TABLE "cost_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "version" INTEGER NOT NULL,
    "per_km_cents" INTEGER,
    "per_hour_cents" INTEGER,
    "extra_per_ride_cents" INTEGER,
    "effective_from" TIMESTAMPTZ(3) NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cost_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operation_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "version" INTEGER NOT NULL,
    "slot_minutes" INTEGER NOT NULL,
    "buffer_minutes" INTEGER NOT NULL,
    "minimum_notice_minutes" INTEGER NOT NULL,
    "maximum_advance_days" INTEGER NOT NULL,
    "quote_validity_minutes" INTEGER NOT NULL,
    "proposal_reply_minutes" INTEGER NOT NULL,
    "show_availability" BOOLEAN NOT NULL,
    "airport_margin_minutes" INTEGER NOT NULL,
    "review_out_of_region" BOOLEAN NOT NULL,
    "ride_reminder_minutes" INTEGER,
    "admin_email_enabled" BOOLEAN NOT NULL,
    "admin_push_enabled" BOOLEAN NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operation_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "currency" CHAR(3) NOT NULL DEFAULT 'EUR',
    "total_cents" INTEGER NOT NULL,
    "input_digest" TEXT NOT NULL,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_rides" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "pickup_at" TIMESTAMPTZ(3) NOT NULL,
    "target_arrival_at" TIMESTAMPTZ(3),
    "passengers" INTEGER NOT NULL,
    "vehicle_class" TEXT NOT NULL DEFAULT 'STANDARD',
    "metres" INTEGER NOT NULL,
    "seconds" INTEGER NOT NULL,
    "waiting_minutes" INTEGER NOT NULL DEFAULT 0,
    "traffic_margin_minutes" INTEGER NOT NULL DEFAULT 0,
    "pricing_source" "pricing_source" NOT NULL,
    "pricing_version_id" UUID NOT NULL,
    "fixed_route_id" UUID,
    "breakdown" JSONB NOT NULL,
    "vat_bps" INTEGER NOT NULL,
    "gross_cents" INTEGER NOT NULL,
    "standard_cents" INTEGER,
    "manual_reason" TEXT,
    "manual_approved_by_id" UUID,
    "policy_version_id" UUID NOT NULL,
    "tier_index" INTEGER NOT NULL,
    "policy_enabled" BOOLEAN NOT NULL,
    "free_minutes" INTEGER NOT NULL,
    "rate_bps" INTEGER NOT NULL,
    "cap_cents" INTEGER NOT NULL,
    "free_until" TIMESTAMPTZ(3) NOT NULL,
    "visible_limit_cents" INTEGER NOT NULL,

    CONSTRAINT "quote_rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_ride_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "source_ref" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "settlement_code" TEXT,
    "settlement_name" TEXT,
    "meeting_point" TEXT,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "popular_place_id" UUID,

    CONSTRAINT "stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ref" TEXT NOT NULL,
    "status" "quote_request_status" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "message" TEXT,
    "reason_code" TEXT NOT NULL,
    "quote_id" UUID,
    "handled_by_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_request_rides" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_request_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "pickup_at" TIMESTAMPTZ(3),
    "target_arrival_at" TIMESTAMPTZ(3),
    "passengers" INTEGER NOT NULL,

    CONSTRAINT "quote_request_rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_request_stops" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_request_ride_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "source_ref" TEXT,
    "address" TEXT NOT NULL,

    CONSTRAINT "quote_request_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ref" TEXT NOT NULL,
    "source" "booking_source" NOT NULL DEFAULT 'WEB',
    "customer_id" UUID NOT NULL,
    "initial_quote_id" UUID NOT NULL,
    "accepted_quote_id" UUID,
    "contact_name" TEXT NOT NULL,
    "contact_email" TEXT NOT NULL,
    "contact_phone" TEXT NOT NULL,
    "customer_note" TEXT,
    "locale" "locale" NOT NULL,
    "terms_version" TEXT NOT NULL,
    "accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "acceptance_method" "acceptance_method" NOT NULL DEFAULT 'WEB',
    "acceptance_note" TEXT,
    "recorded_by_id" UUID,
    "payment_choice" "payment_choice" NOT NULL,
    "in_vehicle_method" "in_vehicle_method",
    "status" "booking_status" NOT NULL DEFAULT 'PENDING',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "customer_reason" TEXT,
    "internal_note" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rides" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "accepted_quote_ride_id" UUID NOT NULL,
    "status" "ride_status" NOT NULL DEFAULT 'PENDING',
    "pickup_at" TIMESTAMPTZ(3) NOT NULL,
    "arrived_at" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "approach_metres" INTEGER,
    "approach_seconds" INTEGER,
    "return_metres" INTEGER,
    "return_seconds" INTEGER,
    "estimated_cost_cents" INTEGER,
    "cost_setting_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ride_incidents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ride_id" UUID NOT NULL,
    "kind" "ride_incident_kind" NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "reported_by_id" UUID,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "resolution" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ride_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "quote_id" UUID NOT NULL,
    "status" "proposal_status" NOT NULL DEFAULT 'ACTIVE',
    "message" TEXT,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "proposal_id" UUID,
    "ride_id" UUID,
    "purpose" "token_purpose" NOT NULL,
    "digest" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "action_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "environment" "provider_environment" NOT NULL,
    "provider_payment_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "expected_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'EUR',
    "status" "payment_attempt_status" NOT NULL DEFAULT 'CREATED',
    "method" TEXT,
    "checkout_expires_at" TIMESTAMPTZ(3),
    "last_checked_at" TIMESTAMPTZ(3),
    "failure_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "payment_attempt_id" UUID,
    "method" "settlement_method" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'EUR',
    "terminal_ref" TEXT,
    "recorded_by_id" UUID,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "day_closing_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "settlement_id" UUID NOT NULL,
    "ride_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ride_id" UUID NOT NULL,
    "initiator" "cancellation_initiator" NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "customer_reason" TEXT,
    "recorded_by_id" UUID,
    "decision_status" "cancellation_decision" NOT NULL,
    "net_loss_cents" INTEGER,
    "allowed_cents" INTEGER,
    "fee_cents" INTEGER,
    "reason" TEXT,
    "reviewer_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cancellations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation_evidence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cancellation_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cancellation_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cancellation_disputes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cancellation_id" UUID NOT NULL,
    "status" "dispute_status" NOT NULL DEFAULT 'OPEN',
    "message" TEXT NOT NULL,
    "resolution" TEXT,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cancellation_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "allocation_id" UUID NOT NULL,
    "cancellation_id" UUID,
    "ride_id" UUID NOT NULL,
    "channel" "refund_channel" NOT NULL,
    "provider" TEXT,
    "provider_refund_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "status" "refund_status" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "evidence_note" TEXT,
    "requested_by_id" UUID,
    "failure_code" TEXT,
    "settled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID,
    "payment_attempt_id" UUID,
    "settlement_id" UUID,
    "kind" "payment_review_kind" NOT NULL,
    "status" "review_status" NOT NULL DEFAULT 'OPEN',
    "source_key" TEXT NOT NULL,
    "received_cents" INTEGER,
    "currency" CHAR(3),
    "detail" TEXT,
    "resolution" TEXT,
    "resolved_by_id" UUID,
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "day_closings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_date" DATE NOT NULL,
    "expected_cash_cents" INTEGER NOT NULL,
    "counted_cash_cents" INTEGER NOT NULL,
    "difference_cents" INTEGER NOT NULL,
    "pos_total_cents" INTEGER NOT NULL,
    "explanation" TEXT,
    "closed_by_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_closings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" TEXT NOT NULL,
    "environment" "provider_environment" NOT NULL,
    "period_start" TIMESTAMPTZ(3) NOT NULL,
    "period_end" TIMESTAMPTZ(3) NOT NULL,
    "expected_cents" INTEGER NOT NULL,
    "provider_cents" INTEGER NOT NULL,
    "difference_cents" INTEGER NOT NULL,
    "status" "review_status" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reconciliation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "storage_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "original_name" TEXT,
    "uploaded_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "type" "document_type" NOT NULL,
    "number" TEXT NOT NULL,
    "source_type" "document_source" NOT NULL,
    "source_id" UUID NOT NULL,
    "settlement_id" UUID,
    "ride_id" UUID,
    "refund_id" UUID,
    "previous_document_id" UUID,
    "locale" "locale" NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "vat_bps" INTEGER NOT NULL,
    "file_id" UUID,
    "issued_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "number_sequences" (
    "key" TEXT NOT NULL,
    "next_value" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "number_sequences_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "contact_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" "contact_kind" NOT NULL DEFAULT 'QUESTION',
    "status" "contact_status" NOT NULL DEFAULT 'NEW',
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "message" TEXT NOT NULL,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "booking_id" UUID,
    "handled_by_id" UUID,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_replies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "contact_request_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID,
    "email" TEXT NOT NULL,
    "kind" "privacy_request_kind" NOT NULL,
    "status" "privacy_request_status" NOT NULL DEFAULT 'RECEIVED',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "handled_by_id" UUID,
    "completed_at" TIMESTAMPTZ(3),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "privacy_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "locale" "locale" NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "version_status" NOT NULL DEFAULT 'DRAFT',
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by_id" UUID,
    "published_by_id" UUID,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "sealed_payload" BYTEA,
    "sealed_expires_at" TIMESTAMPTZ(3),
    "status" "outbox_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "locked_by" TEXT,
    "last_error_code" TEXT,
    "processed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "outbox_id" UUID NOT NULL,
    "channel" "delivery_channel" NOT NULL,
    "target" TEXT NOT NULL,
    "locale" "locale" NOT NULL DEFAULT 'NL',
    "template_id" UUID,
    "status" "delivery_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "provider_message_id" TEXT,
    "skip_reason" TEXT,
    "last_error_code" TEXT,
    "sent_at" TIMESTAMPTZ(3),
    "delivered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "delivery_id" UUID,
    "kind" TEXT NOT NULL,
    "booking_id" UUID,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "disabled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" TEXT NOT NULL,
    "event_key" TEXT NOT NULL,
    "resource_ref" TEXT,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "error_code" TEXT,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "request_digest" TEXT NOT NULL,
    "result_type" TEXT,
    "result_id" TEXT,
    "response_status" INTEGER,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "actor_label" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seed_runs" (
    "key" TEXT NOT NULL,
    "applied_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seed_runs_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_status_idx" ON "users"("role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_id_account_id_key" ON "accounts"("provider_id", "account_id");

-- CreateIndex
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

-- CreateIndex
CREATE INDEX "verifications_expires_at_idx" ON "verifications"("expires_at");

-- CreateIndex
CREATE INDEX "two_factors_user_id_idx" ON "two_factors"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limits_key_key" ON "rate_limits"("key");

-- CreateIndex
CREATE UNIQUE INDEX "staff_invitations_token_digest_key" ON "staff_invitations"("token_digest");

-- CreateIndex
CREATE INDEX "staff_invitations_invited_by_id_idx" ON "staff_invitations"("invited_by_id");

-- CreateIndex
CREATE INDEX "staff_invitations_accepted_by_id_idx" ON "staff_invitations"("accepted_by_id");

-- CreateIndex
CREATE INDEX "staff_invitations_email_idx" ON "staff_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_user_id_key" ON "customers"("user_id");

-- CreateIndex
CREATE INDEX "customers_email_idx" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "resources_id_type_key" ON "resources"("id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_resource_id_key" ON "vehicles"("resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_license_plate_key" ON "vehicles"("license_plate");

-- CreateIndex
CREATE INDEX "vehicles_base_area_id_idx" ON "vehicles"("base_area_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_resource_id_resource_type_key" ON "vehicles"("resource_id", "resource_type");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_resource_id_key" ON "drivers"("resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_user_id_key" ON "drivers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_resource_id_resource_type_key" ON "drivers"("resource_id", "resource_type");

-- CreateIndex
CREATE INDEX "work_windows_resource_id_idx" ON "work_windows"("resource_id");

-- CreateIndex
CREATE INDEX "day_exceptions_resource_id_idx" ON "day_exceptions"("resource_id");

-- CreateIndex
CREATE INDEX "day_exceptions_created_by_id_idx" ON "day_exceptions"("created_by_id");

-- CreateIndex
CREATE INDEX "day_exceptions_date_from_date_to_idx" ON "day_exceptions"("date_from", "date_to");

-- CreateIndex
CREATE INDEX "blocks_resource_id_idx" ON "blocks"("resource_id");

-- CreateIndex
CREATE INDEX "blocks_ride_id_idx" ON "blocks"("ride_id");

-- CreateIndex
CREATE INDEX "blocks_proposal_id_idx" ON "blocks"("proposal_id");

-- CreateIndex
CREATE INDEX "blocks_created_by_id_idx" ON "blocks"("created_by_id");

-- CreateIndex
CREATE INDEX "blocks_active_type_expires_at_idx" ON "blocks"("active", "type", "expires_at");

-- CreateIndex
CREATE INDEX "blocks_starts_at_ends_at_idx" ON "blocks"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "ride_assignments_ride_id_idx" ON "ride_assignments"("ride_id");

-- CreateIndex
CREATE INDEX "ride_assignments_vehicle_id_idx" ON "ride_assignments"("vehicle_id");

-- CreateIndex
CREATE INDEX "ride_assignments_driver_id_idx" ON "ride_assignments"("driver_id");

-- CreateIndex
CREATE INDEX "ride_assignments_assigned_by_id_idx" ON "ride_assignments"("assigned_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_areas_code_key" ON "service_areas"("code");

-- CreateIndex
CREATE INDEX "service_area_settlements_service_area_id_idx" ON "service_area_settlements"("service_area_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_area_settlements_source_settlement_code_service_are_key" ON "service_area_settlements"("source", "settlement_code", "service_area_id");

-- CreateIndex
CREATE UNIQUE INDEX "popular_places_code_key" ON "popular_places"("code");

-- CreateIndex
CREATE INDEX "popular_places_active_sort_order_idx" ON "popular_places"("active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "pricing_versions_number_key" ON "pricing_versions"("number");

-- CreateIndex
CREATE INDEX "pricing_versions_created_by_id_idx" ON "pricing_versions"("created_by_id");

-- CreateIndex
CREATE INDEX "pricing_versions_published_by_id_idx" ON "pricing_versions"("published_by_id");

-- CreateIndex
CREATE INDEX "pricing_versions_status_effective_from_idx" ON "pricing_versions"("status", "effective_from");

-- CreateIndex
CREATE INDEX "fixed_routes_origin_area_id_idx" ON "fixed_routes"("origin_area_id");

-- CreateIndex
CREATE INDEX "fixed_routes_destination_area_id_idx" ON "fixed_routes"("destination_area_id");

-- CreateIndex
CREATE INDEX "fixed_routes_pricing_version_id_active_idx" ON "fixed_routes"("pricing_version_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "tariff_holidays_pricing_version_id_date_key" ON "tariff_holidays"("pricing_version_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "policy_versions_number_key" ON "policy_versions"("number");

-- CreateIndex
CREATE INDEX "policy_versions_created_by_id_idx" ON "policy_versions"("created_by_id");

-- CreateIndex
CREATE INDEX "policy_versions_published_by_id_idx" ON "policy_versions"("published_by_id");

-- CreateIndex
CREATE INDEX "policy_versions_status_published_at_idx" ON "policy_versions"("status", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "cost_settings_version_key" ON "cost_settings"("version");

-- CreateIndex
CREATE INDEX "cost_settings_created_by_id_idx" ON "cost_settings"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "operation_settings_version_key" ON "operation_settings"("version");

-- CreateIndex
CREATE INDEX "operation_settings_created_by_id_idx" ON "operation_settings"("created_by_id");

-- CreateIndex
CREATE INDEX "quotes_created_by_id_idx" ON "quotes"("created_by_id");

-- CreateIndex
CREATE INDEX "quotes_expires_at_idx" ON "quotes"("expires_at");

-- CreateIndex
CREATE INDEX "quote_rides_pricing_version_id_idx" ON "quote_rides"("pricing_version_id");

-- CreateIndex
CREATE INDEX "quote_rides_fixed_route_id_idx" ON "quote_rides"("fixed_route_id");

-- CreateIndex
CREATE INDEX "quote_rides_manual_approved_by_id_idx" ON "quote_rides"("manual_approved_by_id");

-- CreateIndex
CREATE INDEX "quote_rides_policy_version_id_tier_index_idx" ON "quote_rides"("policy_version_id", "tier_index");

-- CreateIndex
CREATE UNIQUE INDEX "quote_rides_quote_id_seq_key" ON "quote_rides"("quote_id", "seq");

-- CreateIndex
CREATE INDEX "stops_popular_place_id_idx" ON "stops"("popular_place_id");

-- CreateIndex
CREATE UNIQUE INDEX "stops_quote_ride_id_seq_key" ON "stops"("quote_ride_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "quote_requests_ref_key" ON "quote_requests"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "quote_requests_quote_id_key" ON "quote_requests"("quote_id");

-- CreateIndex
CREATE INDEX "quote_requests_handled_by_id_idx" ON "quote_requests"("handled_by_id");

-- CreateIndex
CREATE INDEX "quote_requests_status_created_at_idx" ON "quote_requests"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "quote_request_rides_quote_request_id_seq_key" ON "quote_request_rides"("quote_request_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "quote_request_stops_quote_request_ride_id_seq_key" ON "quote_request_stops"("quote_request_ride_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_ref_key" ON "bookings"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_initial_quote_id_key" ON "bookings"("initial_quote_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_accepted_quote_id_key" ON "bookings"("accepted_quote_id");

-- CreateIndex
CREATE INDEX "bookings_customer_id_idx" ON "bookings"("customer_id");

-- CreateIndex
CREATE INDEX "bookings_recorded_by_id_idx" ON "bookings"("recorded_by_id");

-- CreateIndex
CREATE INDEX "bookings_decided_by_id_idx" ON "bookings"("decided_by_id");

-- CreateIndex
CREATE INDEX "bookings_status_created_at_idx" ON "bookings"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "rides_accepted_quote_ride_id_key" ON "rides"("accepted_quote_ride_id");

-- CreateIndex
CREATE INDEX "rides_cost_setting_id_idx" ON "rides"("cost_setting_id");

-- CreateIndex
CREATE INDEX "rides_status_pickup_at_idx" ON "rides"("status", "pickup_at");

-- CreateIndex
CREATE UNIQUE INDEX "rides_booking_id_seq_key" ON "rides"("booking_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "rides_id_booking_id_key" ON "rides"("id", "booking_id");

-- CreateIndex
CREATE INDEX "ride_incidents_ride_id_idx" ON "ride_incidents"("ride_id");

-- CreateIndex
CREATE INDEX "ride_incidents_reported_by_id_idx" ON "ride_incidents"("reported_by_id");

-- CreateIndex
CREATE INDEX "ride_incidents_resolved_by_id_idx" ON "ride_incidents"("resolved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "proposals_quote_id_key" ON "proposals"("quote_id");

-- CreateIndex
CREATE INDEX "proposals_booking_id_idx" ON "proposals"("booking_id");

-- CreateIndex
CREATE INDEX "proposals_created_by_id_idx" ON "proposals"("created_by_id");

-- CreateIndex
CREATE INDEX "proposals_status_expires_at_idx" ON "proposals"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "action_tokens_digest_key" ON "action_tokens"("digest");

-- CreateIndex
CREATE INDEX "action_tokens_booking_id_idx" ON "action_tokens"("booking_id");

-- CreateIndex
CREATE INDEX "action_tokens_proposal_id_idx" ON "action_tokens"("proposal_id");

-- CreateIndex
CREATE INDEX "action_tokens_ride_id_idx" ON "action_tokens"("ride_id");

-- CreateIndex
CREATE INDEX "action_tokens_expires_at_idx" ON "action_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_idempotency_key_key" ON "payment_attempts"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_attempts_booking_id_idx" ON "payment_attempts"("booking_id");

-- CreateIndex
CREATE INDEX "payment_attempts_status_last_checked_at_idx" ON "payment_attempts"("status", "last_checked_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_provider_environment_provider_payment_id_key" ON "payment_attempts"("provider", "environment", "provider_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_payment_attempt_id_key" ON "settlements"("payment_attempt_id");

-- CreateIndex
CREATE INDEX "settlements_booking_id_idx" ON "settlements"("booking_id");

-- CreateIndex
CREATE INDEX "settlements_recorded_by_id_idx" ON "settlements"("recorded_by_id");

-- CreateIndex
CREATE INDEX "settlements_day_closing_id_idx" ON "settlements"("day_closing_id");

-- CreateIndex
CREATE INDEX "settlements_method_received_at_idx" ON "settlements"("method", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "settlements_id_booking_id_key" ON "settlements"("id", "booking_id");

-- CreateIndex
CREATE INDEX "allocations_ride_id_idx" ON "allocations"("ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "allocations_settlement_id_ride_id_key" ON "allocations"("settlement_id", "ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "allocations_id_ride_id_key" ON "allocations"("id", "ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "cancellations_ride_id_key" ON "cancellations"("ride_id");

-- CreateIndex
CREATE INDEX "cancellations_recorded_by_id_idx" ON "cancellations"("recorded_by_id");

-- CreateIndex
CREATE INDEX "cancellations_reviewer_id_idx" ON "cancellations"("reviewer_id");

-- CreateIndex
CREATE INDEX "cancellations_decision_status_received_at_idx" ON "cancellations"("decision_status", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "cancellations_id_ride_id_key" ON "cancellations"("id", "ride_id");

-- CreateIndex
CREATE UNIQUE INDEX "cancellation_evidence_file_id_key" ON "cancellation_evidence"("file_id");

-- CreateIndex
CREATE INDEX "cancellation_evidence_cancellation_id_idx" ON "cancellation_evidence"("cancellation_id");

-- CreateIndex
CREATE INDEX "cancellation_disputes_cancellation_id_idx" ON "cancellation_disputes"("cancellation_id");

-- CreateIndex
CREATE INDEX "cancellation_disputes_resolved_by_id_idx" ON "cancellation_disputes"("resolved_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_idempotency_key_key" ON "refunds"("idempotency_key");

-- CreateIndex
CREATE INDEX "refunds_requested_by_id_idx" ON "refunds"("requested_by_id");

-- CreateIndex
CREATE INDEX "refunds_allocation_id_idx" ON "refunds"("allocation_id");

-- CreateIndex
CREATE INDEX "refunds_cancellation_id_idx" ON "refunds"("cancellation_id");

-- CreateIndex
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_provider_provider_refund_id_key" ON "refunds"("provider", "provider_refund_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reviews_source_key_key" ON "payment_reviews"("source_key");

-- CreateIndex
CREATE INDEX "payment_reviews_booking_id_idx" ON "payment_reviews"("booking_id");

-- CreateIndex
CREATE INDEX "payment_reviews_payment_attempt_id_idx" ON "payment_reviews"("payment_attempt_id");

-- CreateIndex
CREATE INDEX "payment_reviews_settlement_id_idx" ON "payment_reviews"("settlement_id");

-- CreateIndex
CREATE INDEX "payment_reviews_resolved_by_id_idx" ON "payment_reviews"("resolved_by_id");

-- CreateIndex
CREATE INDEX "payment_reviews_status_created_at_idx" ON "payment_reviews"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "day_closings_business_date_key" ON "day_closings"("business_date");

-- CreateIndex
CREATE INDEX "day_closings_closed_by_id_idx" ON "day_closings"("closed_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "reconciliation_runs_provider_environment_period_start_perio_key" ON "reconciliation_runs"("provider", "environment", "period_start", "period_end");

-- CreateIndex
CREATE UNIQUE INDEX "private_files_storage_key_key" ON "private_files"("storage_key");

-- CreateIndex
CREATE INDEX "private_files_uploaded_by_id_idx" ON "private_files"("uploaded_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_number_key" ON "documents"("number");

-- CreateIndex
CREATE UNIQUE INDEX "documents_file_id_key" ON "documents"("file_id");

-- CreateIndex
CREATE INDEX "documents_booking_id_idx" ON "documents"("booking_id");

-- CreateIndex
CREATE INDEX "documents_settlement_id_idx" ON "documents"("settlement_id");

-- CreateIndex
CREATE INDEX "documents_ride_id_idx" ON "documents"("ride_id");

-- CreateIndex
CREATE INDEX "documents_refund_id_idx" ON "documents"("refund_id");

-- CreateIndex
CREATE INDEX "documents_previous_document_id_idx" ON "documents"("previous_document_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_type_source_type_source_id_key" ON "documents"("type", "source_type", "source_id");

-- CreateIndex
CREATE INDEX "contact_requests_booking_id_idx" ON "contact_requests"("booking_id");

-- CreateIndex
CREATE INDEX "contact_requests_handled_by_id_idx" ON "contact_requests"("handled_by_id");

-- CreateIndex
CREATE INDEX "contact_requests_status_created_at_idx" ON "contact_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "contact_replies_contact_request_id_idx" ON "contact_replies"("contact_request_id");

-- CreateIndex
CREATE INDEX "contact_replies_author_id_idx" ON "contact_replies"("author_id");

-- CreateIndex
CREATE INDEX "privacy_requests_customer_id_idx" ON "privacy_requests"("customer_id");

-- CreateIndex
CREATE INDEX "privacy_requests_handled_by_id_idx" ON "privacy_requests"("handled_by_id");

-- CreateIndex
CREATE INDEX "privacy_requests_status_due_at_idx" ON "privacy_requests"("status", "due_at");

-- CreateIndex
CREATE INDEX "message_templates_created_by_id_idx" ON "message_templates"("created_by_id");

-- CreateIndex
CREATE INDEX "message_templates_published_by_id_idx" ON "message_templates"("published_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_key_locale_version_key" ON "message_templates"("key", "locale", "version");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_event_key_key" ON "outbox"("event_key");

-- CreateIndex
CREATE INDEX "outbox_status_next_attempt_at_idx" ON "outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "deliveries_template_id_idx" ON "deliveries"("template_id");

-- CreateIndex
CREATE INDEX "deliveries_provider_message_id_idx" ON "deliveries"("provider_message_id");

-- CreateIndex
CREATE INDEX "deliveries_status_updated_at_idx" ON "deliveries"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_outbox_id_channel_target_key" ON "deliveries"("outbox_id", "channel", "target");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_delivery_id_key" ON "notifications"("delivery_id");

-- CreateIndex
CREATE INDEX "notifications_booking_id_idx" ON "notifications"("booking_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_event_key_key" ON "webhook_events"("provider", "event_key");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_actor_action_key_key" ON "idempotency_keys"("actor", "action", "key");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_idx" ON "audit_log"("actor_id");

-- CreateIndex
CREATE INDEX "audit_log_target_type_target_id_created_at_idx" ON "audit_log"("target_type", "target_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "two_factors" ADD CONSTRAINT "two_factors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_resource_id_resource_type_fkey" FOREIGN KEY ("resource_id", "resource_type") REFERENCES "resources"("id", "type") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_base_area_id_fkey" FOREIGN KEY ("base_area_id") REFERENCES "service_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_resource_id_resource_type_fkey" FOREIGN KEY ("resource_id", "resource_type") REFERENCES "resources"("id", "type") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "work_windows" ADD CONSTRAINT "work_windows_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "day_exceptions" ADD CONSTRAINT "day_exceptions_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "day_exceptions" ADD CONSTRAINT "day_exceptions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_assignments" ADD CONSTRAINT "ride_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "service_area_settlements" ADD CONSTRAINT "service_area_settlements_service_area_id_fkey" FOREIGN KEY ("service_area_id") REFERENCES "service_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "popular_place_translations" ADD CONSTRAINT "popular_place_translations_popular_place_id_fkey" FOREIGN KEY ("popular_place_id") REFERENCES "popular_places"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pricing_versions" ADD CONSTRAINT "pricing_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pricing_versions" ADD CONSTRAINT "pricing_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_pricing_version_id_fkey" FOREIGN KEY ("pricing_version_id") REFERENCES "pricing_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_origin_area_id_fkey" FOREIGN KEY ("origin_area_id") REFERENCES "service_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fixed_routes" ADD CONSTRAINT "fixed_routes_destination_area_id_fkey" FOREIGN KEY ("destination_area_id") REFERENCES "service_areas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tariff_holidays" ADD CONSTRAINT "tariff_holidays_pricing_version_id_fkey" FOREIGN KEY ("pricing_version_id") REFERENCES "pricing_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "policy_versions" ADD CONSTRAINT "policy_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "policy_tiers" ADD CONSTRAINT "policy_tiers_policy_version_id_fkey" FOREIGN KEY ("policy_version_id") REFERENCES "policy_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cost_settings" ADD CONSTRAINT "cost_settings_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "operation_settings" ADD CONSTRAINT "operation_settings_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_rides" ADD CONSTRAINT "quote_rides_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_rides" ADD CONSTRAINT "quote_rides_pricing_version_id_fkey" FOREIGN KEY ("pricing_version_id") REFERENCES "pricing_versions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_rides" ADD CONSTRAINT "quote_rides_fixed_route_id_fkey" FOREIGN KEY ("fixed_route_id") REFERENCES "fixed_routes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_rides" ADD CONSTRAINT "quote_rides_manual_approved_by_id_fkey" FOREIGN KEY ("manual_approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_rides" ADD CONSTRAINT "quote_rides_policy_version_id_tier_index_fkey" FOREIGN KEY ("policy_version_id", "tier_index") REFERENCES "policy_tiers"("policy_version_id", "tier_index") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stops" ADD CONSTRAINT "stops_quote_ride_id_fkey" FOREIGN KEY ("quote_ride_id") REFERENCES "quote_rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "stops" ADD CONSTRAINT "stops_popular_place_id_fkey" FOREIGN KEY ("popular_place_id") REFERENCES "popular_places"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_request_rides" ADD CONSTRAINT "quote_request_rides_quote_request_id_fkey" FOREIGN KEY ("quote_request_id") REFERENCES "quote_requests"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "quote_request_stops" ADD CONSTRAINT "quote_request_stops_quote_request_ride_id_fkey" FOREIGN KEY ("quote_request_ride_id") REFERENCES "quote_request_rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_initial_quote_id_fkey" FOREIGN KEY ("initial_quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_accepted_quote_id_fkey" FOREIGN KEY ("accepted_quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_accepted_quote_ride_id_fkey" FOREIGN KEY ("accepted_quote_ride_id") REFERENCES "quote_rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "rides" ADD CONSTRAINT "rides_cost_setting_id_fkey" FOREIGN KEY ("cost_setting_id") REFERENCES "cost_settings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_incidents" ADD CONSTRAINT "ride_incidents_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_incidents" ADD CONSTRAINT "ride_incidents_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ride_incidents" ADD CONSTRAINT "ride_incidents_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "action_tokens" ADD CONSTRAINT "action_tokens_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "action_tokens" ADD CONSTRAINT "action_tokens_proposal_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "action_tokens" ADD CONSTRAINT "action_tokens_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_payment_attempt_id_fkey" FOREIGN KEY ("payment_attempt_id") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_day_closing_id_fkey" FOREIGN KEY ("day_closing_id") REFERENCES "day_closings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_settlement_id_booking_id_fkey" FOREIGN KEY ("settlement_id", "booking_id") REFERENCES "settlements"("id", "booking_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_ride_id_booking_id_fkey" FOREIGN KEY ("ride_id", "booking_id") REFERENCES "rides"("id", "booking_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellations" ADD CONSTRAINT "cancellations_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellations" ADD CONSTRAINT "cancellations_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellations" ADD CONSTRAINT "cancellations_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellation_evidence" ADD CONSTRAINT "cancellation_evidence_cancellation_id_fkey" FOREIGN KEY ("cancellation_id") REFERENCES "cancellations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellation_evidence" ADD CONSTRAINT "cancellation_evidence_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "private_files"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellation_disputes" ADD CONSTRAINT "cancellation_disputes_cancellation_id_fkey" FOREIGN KEY ("cancellation_id") REFERENCES "cancellations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cancellation_disputes" ADD CONSTRAINT "cancellation_disputes_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_allocation_id_ride_id_fkey" FOREIGN KEY ("allocation_id", "ride_id") REFERENCES "allocations"("id", "ride_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_cancellation_id_ride_id_fkey" FOREIGN KEY ("cancellation_id", "ride_id") REFERENCES "cancellations"("id", "ride_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_payment_attempt_id_fkey" FOREIGN KEY ("payment_attempt_id") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "day_closings" ADD CONSTRAINT "day_closings_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_files" ADD CONSTRAINT "private_files_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_ride_id_fkey" FOREIGN KEY ("ride_id") REFERENCES "rides"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_previous_document_id_fkey" FOREIGN KEY ("previous_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "private_files"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contact_requests" ADD CONSTRAINT "contact_requests_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contact_replies" ADD CONSTRAINT "contact_replies_contact_request_id_fkey" FOREIGN KEY ("contact_request_id") REFERENCES "contact_requests"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "contact_replies" ADD CONSTRAINT "contact_replies_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "privacy_requests" ADD CONSTRAINT "privacy_requests_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_outbox_id_fkey" FOREIGN KEY ("outbox_id") REFERENCES "outbox"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "message_templates"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- ═════════════════════════════════════════════════════════════════════════════
-- PostgreSQL'e özel kurallar. Prisma modelleriyle ifade edilemez; şema yeniden
-- üretilirse bu bölüm ve blocks.occupied_range tanımı elle korunmalıdır.
-- ═════════════════════════════════════════════════════════════════════════════

-- Takvim: aynı kaynakta aktif iki aralık çakışamaz. Aralık [başlangıç, bitiş).
ALTER TABLE "blocks"
  ADD CONSTRAINT "blocks_range_not_empty" CHECK ("ends_at" > "starts_at"),
  ADD CONSTRAINT "blocks_type_links" CHECK (
    ("type" = 'HOLD' AND "ride_id" IS NOT NULL AND "proposal_id" IS NOT NULL AND "expires_at" IS NOT NULL)
    OR ("type" = 'CONFIRMED' AND "ride_id" IS NOT NULL AND "expires_at" IS NULL)
    OR ("type" = 'CLOSED' AND "ride_id" IS NULL AND "proposal_id" IS NULL AND "expires_at" IS NULL)
  ),
  ADD CONSTRAINT "blocks_release" CHECK ("active" = ("released_at" IS NULL)),
  ADD CONSTRAINT "active_resource_overlap"
    EXCLUDE USING gist ("resource_id" WITH =, "occupied_range" WITH &&) WHERE ("active");

-- Koşullu tekillikler. EXCLUDE ile kurulur, böylece Prisma şema karşılaştırmasında sapma üretmez.
ALTER TABLE "proposals"
  ADD CONSTRAINT "one_active_proposal_per_booking" EXCLUDE USING btree ("booking_id" WITH =) WHERE ("status" = 'ACTIVE'),
  ADD CONSTRAINT "proposals_decision" CHECK (("status" = 'ACTIVE') = ("decided_at" IS NULL));
ALTER TABLE "ride_assignments"
  ADD CONSTRAINT "one_active_assignment_per_ride" EXCLUDE USING btree ("ride_id" WITH =) WHERE ("ended_at" IS NULL),
  ADD CONSTRAINT "ride_assignments_period" CHECK ("ended_at" IS NULL OR "ended_at" >= "assigned_at");
ALTER TABLE "pricing_versions"
  ADD CONSTRAINT "one_published_pricing_per_moment" EXCLUDE USING btree ("effective_from" WITH =) WHERE ("status" = 'PUBLISHED');
ALTER TABLE "staff_invitations"
  ADD CONSTRAINT "one_open_invitation_per_email" EXCLUDE USING btree ("email" WITH =) WHERE ("accepted_at" IS NULL AND "revoked_at" IS NULL),
  ADD CONSTRAINT "staff_invitations_role" CHECK ("role" <> 'CUSTOMER'),
  ADD CONSTRAINT "staff_invitations_email" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "staff_invitations_state" CHECK ("accepted_at" IS NULL OR "revoked_at" IS NULL),
  ADD CONSTRAINT "staff_invitations_expiry" CHECK ("expires_at" > "created_at");

-- Kimlik
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "users_disabled" CHECK (("status" = 'DISABLED') = ("disabled_at" IS NOT NULL));

-- Kaynaklar. Tür sabiti ve bileşik anahtar, kaynağın tam bir araç veya şoför olmasını sağlar.
ALTER TABLE "vehicles"
  ADD CONSTRAINT "vehicles_resource_type" CHECK ("resource_type" = 'VEHICLE'),
  ADD CONSTRAINT "vehicles_capacity" CHECK ("passenger_capacity" BETWEEN 1 AND 60),
  ADD CONSTRAINT "vehicles_base_position" CHECK (("base_latitude" IS NULL) = ("base_longitude" IS NULL));
ALTER TABLE "drivers"
  ADD CONSTRAINT "drivers_resource_type" CHECK ("resource_type" = 'DRIVER');
ALTER TABLE "work_windows"
  ADD CONSTRAINT "work_windows_weekday" CHECK ("weekday" BETWEEN 1 AND 7),
  ADD CONSTRAINT "work_windows_minutes" CHECK ("start_minute" >= 0 AND "end_minute" > "start_minute" AND "end_minute" <= 1440),
  ADD CONSTRAINT "work_windows_validity" CHECK ("valid_until" IS NULL OR "valid_until" >= "valid_from");
ALTER TABLE "day_exceptions"
  ADD CONSTRAINT "day_exceptions_dates" CHECK ("date_to" >= "date_from"),
  ADD CONSTRAINT "day_exceptions_minutes" CHECK (
    ("kind" = 'OTHER_HOURS' AND "start_minute" IS NOT NULL AND "end_minute" IS NOT NULL
      AND "start_minute" >= 0 AND "end_minute" > "start_minute" AND "end_minute" <= 1440)
    OR ("kind" <> 'OTHER_HOURS' AND "start_minute" IS NULL AND "end_minute" IS NULL)
  );
ALTER TABLE "popular_places"
  ADD CONSTRAINT "popular_places_position" CHECK (("latitude" IS NULL) = ("longitude" IS NULL)),
  ADD CONSTRAINT "popular_places_verified" CHECK (NOT "active" OR ("verified_at" IS NOT NULL AND "latitude" IS NOT NULL));

-- Tarife ve politika
ALTER TABLE "pricing_versions"
  ADD CONSTRAINT "pricing_versions_amounts" CHECK (
    "per_km_cents" >= 0 AND "minimum_cents" >= 0 AND "start_cents" >= 0 AND "per_minute_cents" >= 0
    AND "per_stop_cents" >= 0 AND "waiting_per_minute_cents" >= 0 AND "out_of_region_cents" >= 0
    AND "empty_drive_per_km_cents" >= 0
  ),
  ADD CONSTRAINT "pricing_versions_rates" CHECK (
    "vat_bps" BETWEEN 0 AND 10000 AND "return_discount_bps" BETWEEN 0 AND 10000
    AND "night_multiplier_bps" >= 10000 AND "weekend_multiplier_bps" >= 10000 AND "holiday_multiplier_bps" >= 10000
  ),
  ADD CONSTRAINT "pricing_versions_night" CHECK (
    "night_start_minute" BETWEEN 0 AND 1439 AND "night_end_minute" BETWEEN 0 AND 1439 AND "night_start_minute" <> "night_end_minute"
  ),
  ADD CONSTRAINT "pricing_versions_published" CHECK (
    "status" = 'DRAFT' OR ("published_at" IS NOT NULL AND "effective_from" IS NOT NULL)
  );
ALTER TABLE "fixed_routes"
  ADD CONSTRAINT "fixed_routes_price" CHECK ("price_cents" > 0),
  ADD CONSTRAINT "fixed_routes_active_price" CHECK (NOT "active" OR "price_cents" IS NOT NULL),
  ADD CONSTRAINT "fixed_routes_validity" CHECK ("valid_until" IS NULL OR "valid_from" IS NULL OR "valid_until" > "valid_from");
ALTER TABLE "policy_versions"
  ADD CONSTRAINT "policy_versions_values" CHECK ("free_minutes" >= 0 AND "rate_bps" BETWEEN 0 AND 10000),
  ADD CONSTRAINT "policy_versions_published" CHECK ("status" = 'DRAFT' OR "published_at" IS NOT NULL);
ALTER TABLE "policy_tiers"
  ADD CONSTRAINT "policy_tiers_bounds" CHECK (
    ("tier_index", "lower_cents") IN ((1, 0), (2, 10000), (3, 20000), (4, 50000))
  ),
  ADD CONSTRAINT "policy_tiers_cap" CHECK ("cap_cents" >= 0);
ALTER TABLE "cost_settings"
  ADD CONSTRAINT "cost_settings_amounts" CHECK ("per_km_cents" >= 0 AND "per_hour_cents" >= 0 AND "extra_per_ride_cents" >= 0);
ALTER TABLE "operation_settings"
  ADD CONSTRAINT "operation_settings_values" CHECK (
    "slot_minutes" BETWEEN 1 AND 240 AND "buffer_minutes" >= 0 AND "minimum_notice_minutes" >= 0
    AND "maximum_advance_days" > 0 AND "quote_validity_minutes" > 0 AND "proposal_reply_minutes" > 0
    AND "airport_margin_minutes" >= 0 AND "ride_reminder_minutes" > 0
  );

-- Teklif ve yolculuk
ALTER TABLE "quotes"
  ADD CONSTRAINT "quotes_total" CHECK ("total_cents" > 0),
  ADD CONSTRAINT "quotes_currency" CHECK ("currency" = 'EUR'),
  ADD CONSTRAINT "quotes_period" CHECK ("expires_at" > "created_at" AND ("consumed_at" IS NULL OR "consumed_at" < "expires_at"));
ALTER TABLE "quote_rides"
  ADD CONSTRAINT "quote_rides_values" CHECK (
    "seq" > 0 AND "passengers" > 0 AND "metres" >= 0 AND "seconds" >= 0 AND "waiting_minutes" >= 0
    AND "traffic_margin_minutes" >= 0 AND "gross_cents" > 0 AND "vat_bps" BETWEEN 0 AND 10000
  ),
  ADD CONSTRAINT "quote_rides_arrival" CHECK ("target_arrival_at" IS NULL OR "target_arrival_at" > "pickup_at"),
  ADD CONSTRAINT "quote_rides_source" CHECK (
    (("pricing_source" = 'MANUAL') = ("manual_reason" IS NOT NULL))
    AND (("pricing_source" = 'FIXED') = ("fixed_route_id" IS NOT NULL))
  ),
  ADD CONSTRAINT "quote_rides_policy" CHECK (
    "free_minutes" >= 0 AND "rate_bps" BETWEEN 0 AND 10000 AND "cap_cents" >= 0
    AND "visible_limit_cents" >= 0 AND "visible_limit_cents" <= "cap_cents"
    AND "visible_limit_cents" <= "gross_cents"::bigint * "rate_bps" / 10000
    AND ("policy_enabled" OR "visible_limit_cents" = 0)
  ),
  ADD CONSTRAINT "quote_rides_tier" CHECK (
    "tier_index" = CASE WHEN "gross_cents" < 10000 THEN 1 WHEN "gross_cents" < 20000 THEN 2 WHEN "gross_cents" < 50000 THEN 3 ELSE 4 END
  );
ALTER TABLE "stops"
  ADD CONSTRAINT "stops_seq" CHECK ("seq" > 0),
  ADD CONSTRAINT "stops_position" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
ALTER TABLE "quote_request_rides"
  ADD CONSTRAINT "quote_request_rides_values" CHECK ("seq" > 0 AND "passengers" > 0);
ALTER TABLE "quote_request_stops" ADD CONSTRAINT "quote_request_stops_seq" CHECK ("seq" > 0);
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_in_vehicle_method" CHECK ("payment_choice" = 'IN_VEHICLE' OR "in_vehicle_method" IS NULL),
  ADD CONSTRAINT "bookings_manual_acceptance" CHECK ("source" = 'WEB' OR ("acceptance_method" <> 'WEB' AND "recorded_by_id" IS NOT NULL)),
  ADD CONSTRAINT "bookings_accepted_quote" CHECK ("status" NOT IN ('CONFIRMED', 'COMPLETED') OR "accepted_quote_id" IS NOT NULL);
ALTER TABLE "rides"
  ADD CONSTRAINT "rides_values" CHECK (
    "seq" > 0 AND "approach_metres" >= 0 AND "approach_seconds" >= 0 AND "return_metres" >= 0
    AND "return_seconds" >= 0 AND "estimated_cost_cents" >= 0
  ),
  ADD CONSTRAINT "rides_times" CHECK (
    ("status" <> 'IN_PROGRESS' OR "started_at" IS NOT NULL)
    AND ("status" <> 'COMPLETED' OR ("started_at" IS NOT NULL AND "completed_at" IS NOT NULL))
    AND ("completed_at" IS NULL OR "completed_at" >= "started_at")
  );

-- Mali kayıtlar
ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_amount" CHECK ("expected_cents" > 0 AND "currency" = 'EUR');
ALTER TABLE "settlements"
  ADD CONSTRAINT "settlements_amount" CHECK ("amount_cents" > 0 AND "currency" = 'EUR'),
  ADD CONSTRAINT "settlements_source" CHECK (
    ("method" = 'ONLINE' AND "payment_attempt_id" IS NOT NULL)
    OR ("method" <> 'ONLINE' AND "payment_attempt_id" IS NULL AND "recorded_by_id" IS NOT NULL)
  ),
  ADD CONSTRAINT "settlements_terminal" CHECK ("method" <> 'POS' OR "terminal_ref" IS NOT NULL);
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_amount" CHECK ("amount_cents" > 0);
-- CHECK içindeki boş değer "bilinmiyor" sayıldığından zorunlu alanlar açıkça denetlenir.
ALTER TABLE "cancellations"
  ADD CONSTRAINT "cancellations_amounts" CHECK (
    "net_loss_cents" >= 0 AND "allowed_cents" >= 0 AND "fee_cents" >= 0
    AND "fee_cents" <= "allowed_cents" AND "allowed_cents" <= "net_loss_cents"
  ),
  ADD CONSTRAINT "cancellations_decision" CHECK (
    ("decision_status" = 'REVIEW' AND "decided_at" IS NULL AND "fee_cents" IS NULL)
    OR ("decision_status" IN ('FREE', 'WAIVED') AND "decided_at" IS NOT NULL AND coalesce("fee_cents", -1) = 0)
    OR ("decision_status" = 'CHARGED' AND "decided_at" IS NOT NULL AND "reviewer_id" IS NOT NULL AND "reason" IS NOT NULL
      AND "net_loss_cents" IS NOT NULL AND "allowed_cents" IS NOT NULL AND coalesce("fee_cents", 0) > 0)
  ),
  ADD CONSTRAINT "cancellations_company_free" CHECK ("initiator" <> 'COMPANY' OR "decision_status" = 'FREE');
ALTER TABLE "refunds"
  ADD CONSTRAINT "refunds_amount" CHECK ("amount_cents" > 0),
  ADD CONSTRAINT "refunds_channel" CHECK ("channel" = 'PROVIDER' OR "evidence_note" IS NOT NULL),
  ADD CONSTRAINT "refunds_settled" CHECK (("status" = 'SUCCEEDED') = ("settled_at" IS NOT NULL));
ALTER TABLE "day_closings"
  ADD CONSTRAINT "day_closings_amounts" CHECK (
    "counted_cash_cents" >= 0 AND "pos_total_cents" >= 0 AND "difference_cents" = "counted_cash_cents" - "expected_cash_cents"
  ),
  ADD CONSTRAINT "day_closings_explanation" CHECK ("difference_cents" = 0 OR "explanation" IS NOT NULL);
ALTER TABLE "reconciliation_runs"
  ADD CONSTRAINT "reconciliation_runs_values" CHECK (
    "period_end" > "period_start" AND "difference_cents" = "provider_cents" - "expected_cents"
  );
ALTER TABLE "private_files" ADD CONSTRAINT "private_files_size" CHECK ("byte_size" > 0);
ALTER TABLE "documents"
  ADD CONSTRAINT "documents_amount" CHECK ("total_cents" >= 0 AND "vat_bps" BETWEEN 0 AND 10000),
  ADD CONSTRAINT "documents_source" CHECK (
    num_nonnulls("settlement_id", "ride_id", "refund_id") = 1
    AND (
      ("type" = 'INVOICE' AND "source_type" = 'SETTLEMENT' AND "settlement_id" IS NOT NULL AND "source_id" = "settlement_id")
      OR ("type" = 'RIDE_RECEIPT' AND "source_type" = 'RIDE' AND "ride_id" IS NOT NULL AND "source_id" = "ride_id")
      OR ("type" = 'CREDIT_NOTE' AND "source_type" = 'REFUND' AND "refund_id" IS NOT NULL AND "source_id" = "refund_id"
        AND "previous_document_id" IS NOT NULL)
    )
  );
ALTER TABLE "number_sequences" ADD CONSTRAINT "number_sequences_value" CHECK ("next_value" > 0);

-- Gönderim
ALTER TABLE "outbox"
  ADD CONSTRAINT "outbox_attempts" CHECK ("attempts" >= 0),
  ADD CONSTRAINT "outbox_sealed" CHECK (("sealed_payload" IS NULL) = ("sealed_expires_at" IS NULL));
ALTER TABLE "deliveries"
  ADD CONSTRAINT "deliveries_skip_reason" CHECK (("status" = 'SKIPPED') = ("skip_reason" IS NOT NULL));

-- Değiştirilemez kayıtlar: kabul edilen fiyat, durak ve mali hareket sonradan yazılamaz.
CREATE FUNCTION "reject_change"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Kişisel veri silme ve saklama süresi işi yalnız bu iki tabloda, kendi işleminde
  -- SET LOCAL easygo.privacy_erasure = 'on' ile istisna açar. Mali kayıtlar kapsam dışıdır.
  IF TG_TABLE_NAME IN ('stops', 'audit_log') AND current_setting('easygo.privacy_erasure', true) = 'on' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  RAISE EXCEPTION '% kaydı değiştirilemez (%)', TG_TABLE_NAME, TG_OP USING ERRCODE = 'EG001';
END;
$$;
CREATE TRIGGER "quote_rides_immutable" BEFORE UPDATE ON "quote_rides" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "stops_immutable" BEFORE UPDATE ON "stops" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "audit_log_immutable" BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "settlements_no_delete" BEFORE DELETE ON "settlements" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "allocations_immutable" BEFORE UPDATE OR DELETE ON "allocations" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "refunds_no_delete" BEFORE DELETE ON "refunds" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
CREATE TRIGGER "documents_no_delete" BEFORE DELETE ON "documents" FOR EACH ROW EXECUTE FUNCTION "reject_change"();
