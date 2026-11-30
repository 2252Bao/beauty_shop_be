--
-- PostgreSQL database dump
--

\restrict SiWoedMkoBJOzTMbNHYeEbZ9WjJB78vSZhwqNs2jQ465JIkjfJ6Mde0bFBQLzHO

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

ALTER TABLE IF EXISTS ONLY public."USER_ROLES" DROP CONSTRAINT IF EXISTS "USER_ROLES_user_id_fkey";
ALTER TABLE IF EXISTS ONLY public."USER_ROLES" DROP CONSTRAINT IF EXISTS "USER_ROLES_role_id_fkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTE_ITEMS" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTE_ITEMS_transfer_note_id_fkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTE_ITEMS" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTE_ITEMS_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTE_ITEMS" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTE_ITEMS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTES" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTES_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."SYSTEM_SETTINGS" DROP CONSTRAINT IF EXISTS "SYSTEM_SETTINGS_updated_by_fkey";
ALTER TABLE IF EXISTS ONLY public."STOCK_MOVEMENTS" DROP CONSTRAINT IF EXISTS "STOCK_MOVEMENTS_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."STOCK_MOVEMENTS" DROP CONSTRAINT IF EXISTS "STOCK_MOVEMENTS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ROLE_PERMISSIONS" DROP CONSTRAINT IF EXISTS "ROLE_PERMISSIONS_role_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ROLE_PERMISSIONS" DROP CONSTRAINT IF EXISTS "ROLE_PERMISSIONS_permission_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_POLICY_RULES" DROP CONSTRAINT IF EXISTS "RETURN_POLICY_RULES_policy_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "RETURN_ORDER_DETAILS_return_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "RETURN_ORDER_DETAILS_order_detail_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "RETURN_ORDER_DETAILS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_shift_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_processed_by_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_policy_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_original_order_id_fkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_approved_by_fkey";
ALTER TABLE IF EXISTS ONLY public."REFRESH_TOKENS" DROP CONSTRAINT IF EXISTS "REFRESH_TOKENS_user_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDER_DETAILS_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDER_DETAILS_po_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDER_DETAILS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDERS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDERS_supplier_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDERS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDERS_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_STEPS" DROP CONSTRAINT IF EXISTS "PROMOTION_STEPS_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_ITEMS" DROP CONSTRAINT IF EXISTS "PROMOTION_ITEMS_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_ITEMS" DROP CONSTRAINT IF EXISTS "PROMOTION_ITEMS_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_CATEGORIES" DROP CONSTRAINT IF EXISTS "PROMOTION_CATEGORIES_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_CATEGORIES" DROP CONSTRAINT IF EXISTS "PROMOTION_CATEGORIES_category_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_BRANDS" DROP CONSTRAINT IF EXISTS "PROMOTION_BRANDS_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_BRANDS" DROP CONSTRAINT IF EXISTS "PROMOTION_BRANDS_brand_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTIONS" DROP CONSTRAINT IF EXISTS "PROMOTIONS_min_tier_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTIONS" DROP CONSTRAINT IF EXISTS "PROMOTIONS_customer_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTIONS" DROP CONSTRAINT IF EXISTS "PROMOTIONS_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."PRODUCT_IMAGES" DROP CONSTRAINT IF EXISTS "PRODUCT_IMAGES_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PRODUCTS" DROP CONSTRAINT IF EXISTS "PRODUCTS_category_id_fkey";
ALTER TABLE IF EXISTS ONLY public."PRODUCTS" DROP CONSTRAINT IF EXISTS "PRODUCTS_brand_id_fkey";
ALTER TABLE IF EXISTS ONLY public."POINT_HISTORIES" DROP CONSTRAINT IF EXISTS "POINT_HISTORIES_return_id_fkey";
ALTER TABLE IF EXISTS ONLY public."POINT_HISTORIES" DROP CONSTRAINT IF EXISTS "POINT_HISTORIES_order_id_fkey";
ALTER TABLE IF EXISTS ONLY public."POINT_HISTORIES" DROP CONSTRAINT IF EXISTS "POINT_HISTORIES_customer_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "ORDER_DETAILS_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "ORDER_DETAILS_order_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "ORDER_DETAILS_line_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "ORDER_DETAILS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_shift_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_policy_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_order_promotion_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_exchange_return_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_customer_id_fkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_cashier_id_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECK_DETAILS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECK_DETAILS_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECK_DETAILS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECK_DETAILS_check_id_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECK_DETAILS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECK_DETAILS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECKS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECKS_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECKS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECKS_assigned_to_id_fkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECKS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECKS_approved_by_fkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_REQUESTS" DROP CONSTRAINT IF EXISTS "DISPOSAL_REQUESTS_requested_by_fkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_REQUESTS" DROP CONSTRAINT IF EXISTS "DISPOSAL_REQUESTS_approved_by_fkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_DETAILS" DROP CONSTRAINT IF EXISTS "DISPOSAL_DETAILS_disposal_id_fkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_DETAILS" DROP CONSTRAINT IF EXISTS "DISPOSAL_DETAILS_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."DISPLAY_STOCK" DROP CONSTRAINT IF EXISTS "DISPLAY_STOCK_batch_id_fkey";
ALTER TABLE IF EXISTS ONLY public."CUSTOMERS" DROP CONSTRAINT IF EXISTS "CUSTOMERS_tier_id_fkey";
ALTER TABLE IF EXISTS ONLY public."CASH_MOVEMENTS" DROP CONSTRAINT IF EXISTS "CASH_MOVEMENTS_shift_id_fkey";
ALTER TABLE IF EXISTS ONLY public."CASH_MOVEMENTS" DROP CONSTRAINT IF EXISTS "CASH_MOVEMENTS_return_id_fkey";
ALTER TABLE IF EXISTS ONLY public."CASH_MOVEMENTS" DROP CONSTRAINT IF EXISTS "CASH_MOVEMENTS_created_by_fkey";
ALTER TABLE IF EXISTS ONLY public."CASHIER_SHIFTS" DROP CONSTRAINT IF EXISTS "CASHIER_SHIFTS_handover_confirmed_by_fkey";
ALTER TABLE IF EXISTS ONLY public."CASHIER_SHIFTS" DROP CONSTRAINT IF EXISTS "CASHIER_SHIFTS_closed_by_fkey";
ALTER TABLE IF EXISTS ONLY public."CASHIER_SHIFTS" DROP CONSTRAINT IF EXISTS "CASHIER_SHIFTS_cashier_id_fkey";
ALTER TABLE IF EXISTS ONLY public."BATCHES" DROP CONSTRAINT IF EXISTS "BATCHES_product_id_fkey";
ALTER TABLE IF EXISTS ONLY public."BATCHES" DROP CONSTRAINT IF EXISTS "BATCHES_locked_by_check_id_fkey";
ALTER TABLE IF EXISTS ONLY public."AUDIT_LOGS" DROP CONSTRAINT IF EXISTS "AUDIT_LOGS_user_id_fkey";
DROP INDEX IF EXISTS public."USERS_username_key";
DROP INDEX IF EXISTS public."USERS_employee_code_key";
DROP INDEX IF EXISTS public."USERS_email_key";
DROP INDEX IF EXISTS public."TRANSFER_NOTE_ITEMS_transfer_note_id_idx";
DROP INDEX IF EXISTS public."TRANSFER_NOTES_transfer_code_key";
DROP INDEX IF EXISTS public."SUPPLIERS_tax_code_key";
DROP INDEX IF EXISTS public."SUPPLIERS_supplier_code_key";
DROP INDEX IF EXISTS public."SUPPLIERS_phone_number_key";
DROP INDEX IF EXISTS public."SUPPLIERS_email_key";
DROP INDEX IF EXISTS public."STOCK_MOVEMENTS_reference_type_reference_id_idx";
DROP INDEX IF EXISTS public."STOCK_MOVEMENTS_batch_id_created_at_idx";
DROP INDEX IF EXISTS public."ROLES_role_code_key";
DROP INDEX IF EXISTS public."RETURN_POLICY_RULES_policy_id_case_code_key";
DROP INDEX IF EXISTS public."RETURN_ORDERS_return_code_key";
DROP INDEX IF EXISTS public."RETURN_ORDERS_created_at_idx";
DROP INDEX IF EXISTS public."REFRESH_TOKENS_token_hash_key";
DROP INDEX IF EXISTS public."REFRESH_TOKENS_session_id_idx";
DROP INDEX IF EXISTS public."PURCHASE_ORDERS_po_code_key";
DROP INDEX IF EXISTS public."PROMOTION_STEPS_promotion_id_min_order_value_key";
DROP INDEX IF EXISTS public."PROMOTIONS_voucher_code_key";
DROP INDEX IF EXISTS public."PRODUCT_IMAGES_product_id_idx";
DROP INDEX IF EXISTS public."PRODUCTS_sku_key";
DROP INDEX IF EXISTS public."PRODUCTS_barcode_key";
DROP INDEX IF EXISTS public."POINT_HISTORIES_customer_id_created_at_idx";
DROP INDEX IF EXISTS public."PERMISSIONS_permission_code_key";
DROP INDEX IF EXISTS public."ORDER_DETAILS_line_promotion_id_idx";
DROP INDEX IF EXISTS public."ORDERS_status_completed_at_idx";
DROP INDEX IF EXISTS public."ORDERS_shift_id_status_idx";
DROP INDEX IF EXISTS public."ORDERS_order_promotion_id_customer_id_idx";
DROP INDEX IF EXISTS public."ORDERS_order_code_key";
DROP INDEX IF EXISTS public."INVENTORY_CHECK_DETAILS_check_id_batch_id_key";
DROP INDEX IF EXISTS public."INVENTORY_CHECKS_check_code_key";
DROP INDEX IF EXISTS public."DISPOSAL_REQUESTS_disposal_code_key";
DROP INDEX IF EXISTS public."DISPLAY_STOCK_batch_id_key";
DROP INDEX IF EXISTS public."CUSTOMER_TIERS_tier_name_key";
DROP INDEX IF EXISTS public."CUSTOMER_TIERS_tier_code_key";
DROP INDEX IF EXISTS public."CUSTOMER_TIERS_min_spend_key";
DROP INDEX IF EXISTS public."CUSTOMERS_phone_number_key";
DROP INDEX IF EXISTS public."CUSTOMERS_customer_code_key";
DROP INDEX IF EXISTS public."CATEGORIES_category_code_key";
DROP INDEX IF EXISTS public."CASH_MOVEMENTS_shift_id_created_at_idx";
DROP INDEX IF EXISTS public."CASH_MOVEMENTS_return_id_key";
DROP INDEX IF EXISTS public."CASHIER_SHIFTS_shift_code_key";
DROP INDEX IF EXISTS public."BRANDS_brand_code_key";
DROP INDEX IF EXISTS public."BATCHES_product_id_lot_code_key";
DROP INDEX IF EXISTS public."BATCHES_product_id_exp_date_idx";
DROP INDEX IF EXISTS public."AUDIT_LOGS_entity_type_entity_id_idx";
DROP INDEX IF EXISTS public."AUDIT_LOGS_created_at_idx";
ALTER TABLE IF EXISTS ONLY public."USER_ROLES" DROP CONSTRAINT IF EXISTS "USER_ROLES_pkey";
ALTER TABLE IF EXISTS ONLY public."USERS" DROP CONSTRAINT IF EXISTS "USERS_pkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTE_ITEMS" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTE_ITEMS_pkey";
ALTER TABLE IF EXISTS ONLY public."TRANSFER_NOTES" DROP CONSTRAINT IF EXISTS "TRANSFER_NOTES_pkey";
ALTER TABLE IF EXISTS ONLY public."SYSTEM_SETTINGS" DROP CONSTRAINT IF EXISTS "SYSTEM_SETTINGS_pkey";
ALTER TABLE IF EXISTS ONLY public."SUPPLIERS" DROP CONSTRAINT IF EXISTS "SUPPLIERS_pkey";
ALTER TABLE IF EXISTS ONLY public."STOCK_MOVEMENTS" DROP CONSTRAINT IF EXISTS "STOCK_MOVEMENTS_pkey";
ALTER TABLE IF EXISTS ONLY public."ROLE_PERMISSIONS" DROP CONSTRAINT IF EXISTS "ROLE_PERMISSIONS_pkey";
ALTER TABLE IF EXISTS ONLY public."ROLES" DROP CONSTRAINT IF EXISTS "ROLES_pkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_POLICY_RULES" DROP CONSTRAINT IF EXISTS "RETURN_POLICY_RULES_pkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_POLICIES" DROP CONSTRAINT IF EXISTS "RETURN_POLICIES_pkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "RETURN_ORDER_DETAILS_pkey";
ALTER TABLE IF EXISTS ONLY public."RETURN_ORDERS" DROP CONSTRAINT IF EXISTS "RETURN_ORDERS_pkey";
ALTER TABLE IF EXISTS ONLY public."REFRESH_TOKENS" DROP CONSTRAINT IF EXISTS "REFRESH_TOKENS_pkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDER_DETAILS_pkey";
ALTER TABLE IF EXISTS ONLY public."PURCHASE_ORDERS" DROP CONSTRAINT IF EXISTS "PURCHASE_ORDERS_pkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_STEPS" DROP CONSTRAINT IF EXISTS "PROMOTION_STEPS_pkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_ITEMS" DROP CONSTRAINT IF EXISTS "PROMOTION_ITEMS_pkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_CATEGORIES" DROP CONSTRAINT IF EXISTS "PROMOTION_CATEGORIES_pkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTION_BRANDS" DROP CONSTRAINT IF EXISTS "PROMOTION_BRANDS_pkey";
ALTER TABLE IF EXISTS ONLY public."PROMOTIONS" DROP CONSTRAINT IF EXISTS "PROMOTIONS_pkey";
ALTER TABLE IF EXISTS ONLY public."PRODUCT_IMAGES" DROP CONSTRAINT IF EXISTS "PRODUCT_IMAGES_pkey";
ALTER TABLE IF EXISTS ONLY public."PRODUCTS" DROP CONSTRAINT IF EXISTS "PRODUCTS_pkey";
ALTER TABLE IF EXISTS ONLY public."POINT_HISTORIES" DROP CONSTRAINT IF EXISTS "POINT_HISTORIES_pkey";
ALTER TABLE IF EXISTS ONLY public."PERMISSIONS" DROP CONSTRAINT IF EXISTS "PERMISSIONS_pkey";
ALTER TABLE IF EXISTS ONLY public."ORDER_DETAILS" DROP CONSTRAINT IF EXISTS "ORDER_DETAILS_pkey";
ALTER TABLE IF EXISTS ONLY public."ORDERS" DROP CONSTRAINT IF EXISTS "ORDERS_pkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECK_DETAILS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECK_DETAILS_pkey";
ALTER TABLE IF EXISTS ONLY public."INVENTORY_CHECKS" DROP CONSTRAINT IF EXISTS "INVENTORY_CHECKS_pkey";
ALTER TABLE IF EXISTS ONLY public."IDEMPOTENCY_KEYS" DROP CONSTRAINT IF EXISTS "IDEMPOTENCY_KEYS_pkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_REQUESTS" DROP CONSTRAINT IF EXISTS "DISPOSAL_REQUESTS_pkey";
ALTER TABLE IF EXISTS ONLY public."DISPOSAL_DETAILS" DROP CONSTRAINT IF EXISTS "DISPOSAL_DETAILS_pkey";
ALTER TABLE IF EXISTS ONLY public."DISPLAY_STOCK" DROP CONSTRAINT IF EXISTS "DISPLAY_STOCK_pkey";
ALTER TABLE IF EXISTS ONLY public."CUSTOMER_TIERS" DROP CONSTRAINT IF EXISTS "CUSTOMER_TIERS_pkey";
ALTER TABLE IF EXISTS ONLY public."CUSTOMERS" DROP CONSTRAINT IF EXISTS "CUSTOMERS_pkey";
ALTER TABLE IF EXISTS ONLY public."CATEGORIES" DROP CONSTRAINT IF EXISTS "CATEGORIES_pkey";
ALTER TABLE IF EXISTS ONLY public."CASH_MOVEMENTS" DROP CONSTRAINT IF EXISTS "CASH_MOVEMENTS_pkey";
ALTER TABLE IF EXISTS ONLY public."CASHIER_SHIFTS" DROP CONSTRAINT IF EXISTS "CASHIER_SHIFTS_pkey";
ALTER TABLE IF EXISTS ONLY public."BRANDS" DROP CONSTRAINT IF EXISTS "BRANDS_pkey";
ALTER TABLE IF EXISTS ONLY public."BATCHES" DROP CONSTRAINT IF EXISTS "BATCHES_pkey";
ALTER TABLE IF EXISTS ONLY public."AUDIT_LOGS" DROP CONSTRAINT IF EXISTS "AUDIT_LOGS_pkey";
ALTER TABLE IF EXISTS public."USERS" ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."TRANSFER_NOTE_ITEMS" ALTER COLUMN transfer_note_item_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."TRANSFER_NOTES" ALTER COLUMN transfer_note_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."SUPPLIERS" ALTER COLUMN supplier_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."STOCK_MOVEMENTS" ALTER COLUMN movement_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."ROLES" ALTER COLUMN role_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."RETURN_POLICY_RULES" ALTER COLUMN rule_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."RETURN_POLICIES" ALTER COLUMN policy_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."RETURN_ORDER_DETAILS" ALTER COLUMN return_detail_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."RETURN_ORDERS" ALTER COLUMN return_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."REFRESH_TOKENS" ALTER COLUMN token_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PURCHASE_ORDER_DETAILS" ALTER COLUMN po_detail_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PURCHASE_ORDERS" ALTER COLUMN po_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PROMOTION_STEPS" ALTER COLUMN step_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PROMOTIONS" ALTER COLUMN promotion_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PRODUCT_IMAGES" ALTER COLUMN image_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PRODUCTS" ALTER COLUMN product_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."POINT_HISTORIES" ALTER COLUMN point_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."PERMISSIONS" ALTER COLUMN permission_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."ORDER_DETAILS" ALTER COLUMN order_detail_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."ORDERS" ALTER COLUMN order_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."INVENTORY_CHECK_DETAILS" ALTER COLUMN check_detail_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."INVENTORY_CHECKS" ALTER COLUMN check_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."DISPOSAL_REQUESTS" ALTER COLUMN disposal_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."DISPOSAL_DETAILS" ALTER COLUMN disposal_detail_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."DISPLAY_STOCK" ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public."CUSTOMER_TIERS" ALTER COLUMN tier_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."CUSTOMERS" ALTER COLUMN customer_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."CATEGORIES" ALTER COLUMN category_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."CASH_MOVEMENTS" ALTER COLUMN cash_movement_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."CASHIER_SHIFTS" ALTER COLUMN shift_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."BRANDS" ALTER COLUMN brand_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."BATCHES" ALTER COLUMN batch_id DROP DEFAULT;
ALTER TABLE IF EXISTS public."AUDIT_LOGS" ALTER COLUMN log_id DROP DEFAULT;
DROP TABLE IF EXISTS public."USER_ROLES";
DROP SEQUENCE IF EXISTS public."USERS_user_id_seq";
DROP TABLE IF EXISTS public."USERS";
DROP SEQUENCE IF EXISTS public."TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq";
DROP TABLE IF EXISTS public."TRANSFER_NOTE_ITEMS";
DROP SEQUENCE IF EXISTS public."TRANSFER_NOTES_transfer_note_id_seq";
DROP TABLE IF EXISTS public."TRANSFER_NOTES";
DROP TABLE IF EXISTS public."SYSTEM_SETTINGS";
DROP SEQUENCE IF EXISTS public."SUPPLIERS_supplier_id_seq";
DROP TABLE IF EXISTS public."SUPPLIERS";
DROP SEQUENCE IF EXISTS public."STOCK_MOVEMENTS_movement_id_seq";
DROP TABLE IF EXISTS public."STOCK_MOVEMENTS";
DROP TABLE IF EXISTS public."ROLE_PERMISSIONS";
DROP SEQUENCE IF EXISTS public."ROLES_role_id_seq";
DROP TABLE IF EXISTS public."ROLES";
DROP SEQUENCE IF EXISTS public."RETURN_POLICY_RULES_rule_id_seq";
DROP TABLE IF EXISTS public."RETURN_POLICY_RULES";
DROP SEQUENCE IF EXISTS public."RETURN_POLICIES_policy_id_seq";
DROP TABLE IF EXISTS public."RETURN_POLICIES";
DROP SEQUENCE IF EXISTS public."RETURN_ORDER_DETAILS_return_detail_id_seq";
DROP TABLE IF EXISTS public."RETURN_ORDER_DETAILS";
DROP SEQUENCE IF EXISTS public."RETURN_ORDERS_return_id_seq";
DROP TABLE IF EXISTS public."RETURN_ORDERS";
DROP SEQUENCE IF EXISTS public."REFRESH_TOKENS_token_id_seq";
DROP TABLE IF EXISTS public."REFRESH_TOKENS";
DROP SEQUENCE IF EXISTS public."PURCHASE_ORDER_DETAILS_po_detail_id_seq";
DROP TABLE IF EXISTS public."PURCHASE_ORDER_DETAILS";
DROP SEQUENCE IF EXISTS public."PURCHASE_ORDERS_po_id_seq";
DROP TABLE IF EXISTS public."PURCHASE_ORDERS";
DROP SEQUENCE IF EXISTS public."PROMOTION_STEPS_step_id_seq";
DROP TABLE IF EXISTS public."PROMOTION_STEPS";
DROP TABLE IF EXISTS public."PROMOTION_ITEMS";
DROP TABLE IF EXISTS public."PROMOTION_CATEGORIES";
DROP TABLE IF EXISTS public."PROMOTION_BRANDS";
DROP SEQUENCE IF EXISTS public."PROMOTIONS_promotion_id_seq";
DROP TABLE IF EXISTS public."PROMOTIONS";
DROP SEQUENCE IF EXISTS public."PRODUCT_IMAGES_image_id_seq";
DROP TABLE IF EXISTS public."PRODUCT_IMAGES";
DROP SEQUENCE IF EXISTS public."PRODUCTS_product_id_seq";
DROP TABLE IF EXISTS public."PRODUCTS";
DROP SEQUENCE IF EXISTS public."POINT_HISTORIES_point_id_seq";
DROP TABLE IF EXISTS public."POINT_HISTORIES";
DROP SEQUENCE IF EXISTS public."PERMISSIONS_permission_id_seq";
DROP TABLE IF EXISTS public."PERMISSIONS";
DROP SEQUENCE IF EXISTS public."ORDER_DETAILS_order_detail_id_seq";
DROP TABLE IF EXISTS public."ORDER_DETAILS";
DROP SEQUENCE IF EXISTS public."ORDERS_order_id_seq";
DROP TABLE IF EXISTS public."ORDERS";
DROP SEQUENCE IF EXISTS public."INVENTORY_CHECK_DETAILS_check_detail_id_seq";
DROP TABLE IF EXISTS public."INVENTORY_CHECK_DETAILS";
DROP SEQUENCE IF EXISTS public."INVENTORY_CHECKS_check_id_seq";
DROP TABLE IF EXISTS public."INVENTORY_CHECKS";
DROP TABLE IF EXISTS public."IDEMPOTENCY_KEYS";
DROP SEQUENCE IF EXISTS public."DISPOSAL_REQUESTS_disposal_id_seq";
DROP TABLE IF EXISTS public."DISPOSAL_REQUESTS";
DROP SEQUENCE IF EXISTS public."DISPOSAL_DETAILS_disposal_detail_id_seq";
DROP TABLE IF EXISTS public."DISPOSAL_DETAILS";
DROP SEQUENCE IF EXISTS public."DISPLAY_STOCK_id_seq";
DROP TABLE IF EXISTS public."DISPLAY_STOCK";
DROP SEQUENCE IF EXISTS public."CUSTOMER_TIERS_tier_id_seq";
DROP TABLE IF EXISTS public."CUSTOMER_TIERS";
DROP SEQUENCE IF EXISTS public."CUSTOMERS_customer_id_seq";
DROP TABLE IF EXISTS public."CUSTOMERS";
DROP SEQUENCE IF EXISTS public."CATEGORIES_category_id_seq";
DROP TABLE IF EXISTS public."CATEGORIES";
DROP SEQUENCE IF EXISTS public."CASH_MOVEMENTS_cash_movement_id_seq";
DROP TABLE IF EXISTS public."CASH_MOVEMENTS";
DROP SEQUENCE IF EXISTS public."CASHIER_SHIFTS_shift_id_seq";
DROP TABLE IF EXISTS public."CASHIER_SHIFTS";
DROP SEQUENCE IF EXISTS public."BRANDS_brand_id_seq";
DROP TABLE IF EXISTS public."BRANDS";
DROP SEQUENCE IF EXISTS public."BATCHES_batch_id_seq";
DROP TABLE IF EXISTS public."BATCHES";
DROP SEQUENCE IF EXISTS public."AUDIT_LOGS_log_id_seq";
DROP TABLE IF EXISTS public."AUDIT_LOGS";
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: AUDIT_LOGS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AUDIT_LOGS" (
    log_id bigint NOT NULL,
    user_id integer,
    action character varying(100) NOT NULL,
    module character varying(50) NOT NULL,
    entity_type character varying(50),
    entity_id bigint,
    ip_address character varying(45),
    details text,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: AUDIT_LOGS_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."AUDIT_LOGS_log_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: AUDIT_LOGS_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."AUDIT_LOGS_log_id_seq" OWNED BY public."AUDIT_LOGS".log_id;


--
-- Name: BATCHES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."BATCHES" (
    batch_id integer NOT NULL,
    product_id integer NOT NULL,
    lot_code character varying(50) NOT NULL,
    mfg_date date,
    exp_date date NOT NULL,
    cost_price numeric(12,2) NOT NULL,
    on_hand_qty integer DEFAULT 0 NOT NULL,
    warehouse_quantity integer DEFAULT 0 NOT NULL,
    blocked_qty integer DEFAULT 0 NOT NULL,
    locked_by_check_id integer,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: BATCHES_batch_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."BATCHES_batch_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: BATCHES_batch_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."BATCHES_batch_id_seq" OWNED BY public."BATCHES".batch_id;


--
-- Name: BRANDS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."BRANDS" (
    brand_id integer NOT NULL,
    brand_code character varying(50) NOT NULL,
    brand_name character varying(100) NOT NULL,
    description character varying(255),
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL
);


--
-- Name: BRANDS_brand_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."BRANDS_brand_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: BRANDS_brand_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."BRANDS_brand_id_seq" OWNED BY public."BRANDS".brand_id;


--
-- Name: CASHIER_SHIFTS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CASHIER_SHIFTS" (
    shift_id integer NOT NULL,
    shift_code character varying(30) NOT NULL,
    cashier_id integer NOT NULL,
    opened_at timestamp(3) without time zone NOT NULL,
    opening_cash numeric(12,2) DEFAULT 0 NOT NULL,
    closed_at timestamp(3) without time zone,
    expected_cash numeric(12,2),
    actual_cash numeric(12,2),
    difference_amount numeric(12,2),
    note text,
    status character varying(20) DEFAULT 'OPEN'::character varying NOT NULL,
    handover_confirmed_by integer,
    closed_by integer
);


--
-- Name: CASHIER_SHIFTS_shift_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CASHIER_SHIFTS_shift_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CASHIER_SHIFTS_shift_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CASHIER_SHIFTS_shift_id_seq" OWNED BY public."CASHIER_SHIFTS".shift_id;


--
-- Name: CASH_MOVEMENTS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CASH_MOVEMENTS" (
    cash_movement_id bigint NOT NULL,
    shift_id integer NOT NULL,
    created_by integer NOT NULL,
    return_id integer,
    type character varying(20) NOT NULL,
    amount numeric(12,2) NOT NULL,
    reason character varying(255) NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: CASH_MOVEMENTS_cash_movement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CASH_MOVEMENTS_cash_movement_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CASH_MOVEMENTS_cash_movement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CASH_MOVEMENTS_cash_movement_id_seq" OWNED BY public."CASH_MOVEMENTS".cash_movement_id;


--
-- Name: CATEGORIES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CATEGORIES" (
    category_id integer NOT NULL,
    category_code character varying(50) NOT NULL,
    category_name character varying(100) NOT NULL,
    description character varying(255),
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL
);


--
-- Name: CATEGORIES_category_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CATEGORIES_category_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CATEGORIES_category_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CATEGORIES_category_id_seq" OWNED BY public."CATEGORIES".category_id;


--
-- Name: CUSTOMERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CUSTOMERS" (
    customer_id integer NOT NULL,
    customer_code character varying(50) NOT NULL,
    phone_number character varying(15) NOT NULL,
    full_name character varying(100) NOT NULL,
    email character varying(100),
    date_of_birth date,
    gender character varying(10),
    address character varying(255),
    skin_type character varying(50),
    note text,
    tier_id integer NOT NULL,
    reward_points integer DEFAULT 0 NOT NULL,
    total_spent numeric(14,2) DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone
);


--
-- Name: CUSTOMERS_customer_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CUSTOMERS_customer_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CUSTOMERS_customer_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CUSTOMERS_customer_id_seq" OWNED BY public."CUSTOMERS".customer_id;


--
-- Name: CUSTOMER_TIERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CUSTOMER_TIERS" (
    tier_id integer NOT NULL,
    tier_code character varying(20) NOT NULL,
    tier_name character varying(50) NOT NULL,
    min_spend numeric(14,2) NOT NULL,
    discount_rate numeric(4,2) DEFAULT 0 NOT NULL,
    return_window_days integer DEFAULT 3 NOT NULL
);


--
-- Name: CUSTOMER_TIERS_tier_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CUSTOMER_TIERS_tier_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CUSTOMER_TIERS_tier_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CUSTOMER_TIERS_tier_id_seq" OWNED BY public."CUSTOMER_TIERS".tier_id;


--
-- Name: DISPLAY_STOCK; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."DISPLAY_STOCK" (
    id integer NOT NULL,
    batch_id integer NOT NULL,
    quantity integer DEFAULT 0 NOT NULL,
    updated_at timestamp(3) without time zone NOT NULL
);


--
-- Name: DISPLAY_STOCK_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."DISPLAY_STOCK_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: DISPLAY_STOCK_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."DISPLAY_STOCK_id_seq" OWNED BY public."DISPLAY_STOCK".id;


--
-- Name: DISPOSAL_DETAILS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."DISPOSAL_DETAILS" (
    disposal_detail_id integer NOT NULL,
    disposal_id integer NOT NULL,
    batch_id integer NOT NULL,
    quantity integer NOT NULL,
    blocked_added_qty integer DEFAULT 0 NOT NULL,
    unit_cost numeric(12,2),
    item_reason character varying(255)
);


--
-- Name: DISPOSAL_DETAILS_disposal_detail_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."DISPOSAL_DETAILS_disposal_detail_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: DISPOSAL_DETAILS_disposal_detail_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."DISPOSAL_DETAILS_disposal_detail_id_seq" OWNED BY public."DISPOSAL_DETAILS".disposal_detail_id;


--
-- Name: DISPOSAL_REQUESTS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."DISPOSAL_REQUESTS" (
    disposal_id integer NOT NULL,
    disposal_code character varying(50) NOT NULL,
    issue_type character varying(30) DEFAULT 'DESTROY'::character varying NOT NULL,
    reason_code character varying(30) NOT NULL,
    status character varying(30) DEFAULT 'WAITING_APPROVAL'::character varying NOT NULL,
    reason text NOT NULL,
    requested_by integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    approved_by integer,
    approved_at timestamp(3) without time zone,
    reject_reason text,
    discontinue_product_ids character varying(255)
);


--
-- Name: DISPOSAL_REQUESTS_disposal_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."DISPOSAL_REQUESTS_disposal_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: DISPOSAL_REQUESTS_disposal_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."DISPOSAL_REQUESTS_disposal_id_seq" OWNED BY public."DISPOSAL_REQUESTS".disposal_id;


--
-- Name: IDEMPOTENCY_KEYS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."IDEMPOTENCY_KEYS" (
    key character varying(100) NOT NULL,
    scope character varying(50) NOT NULL,
    resource_id integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: INVENTORY_CHECKS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."INVENTORY_CHECKS" (
    check_id integer NOT NULL,
    check_code character varying(50) NOT NULL,
    check_type character varying(20) DEFAULT 'WAREHOUSE'::character varying NOT NULL,
    scope_note character varying(255),
    scheduled_at timestamp(3) without time zone,
    assigned_to_id integer,
    status character varying(30) DEFAULT 'IN_PROGRESS'::character varying NOT NULL,
    snapshot_at timestamp(3) without time zone NOT NULL,
    created_by integer NOT NULL,
    submitted_at timestamp(3) without time zone,
    approved_by integer,
    approved_at timestamp(3) without time zone,
    reject_reason text
);


--
-- Name: INVENTORY_CHECKS_check_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."INVENTORY_CHECKS_check_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: INVENTORY_CHECKS_check_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."INVENTORY_CHECKS_check_id_seq" OWNED BY public."INVENTORY_CHECKS".check_id;


--
-- Name: INVENTORY_CHECK_DETAILS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."INVENTORY_CHECK_DETAILS" (
    check_detail_id integer NOT NULL,
    check_id integer NOT NULL,
    batch_id integer,
    product_id integer,
    snapshot_qty integer NOT NULL,
    counted_qty integer,
    difference_qty integer,
    note character varying(255)
);


--
-- Name: INVENTORY_CHECK_DETAILS_check_detail_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."INVENTORY_CHECK_DETAILS_check_detail_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: INVENTORY_CHECK_DETAILS_check_detail_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."INVENTORY_CHECK_DETAILS_check_detail_id_seq" OWNED BY public."INVENTORY_CHECK_DETAILS".check_detail_id;


--
-- Name: ORDERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ORDERS" (
    order_id integer NOT NULL,
    order_code character varying(50) NOT NULL,
    shift_id integer NOT NULL,
    cashier_id integer NOT NULL,
    customer_id integer,
    policy_id integer NOT NULL,
    order_promotion_id integer,
    subtotal_amount numeric(12,2) NOT NULL,
    line_discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    tier_discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    order_discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    points_used integer DEFAULT 0 NOT NULL,
    points_discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    discount_amount numeric(12,2) DEFAULT 0 NOT NULL,
    tax_amount numeric(12,2) DEFAULT 0 NOT NULL,
    total_amount numeric(12,2) NOT NULL,
    exchange_return_id integer,
    exchange_credit_amount numeric(12,2) DEFAULT 0 NOT NULL,
    tier_return_window_days integer,
    payment_method character varying(20),
    amount_received numeric(12,2),
    change_due numeric(12,2),
    status character varying(30) DEFAULT 'DRAFT'::character varying NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    completed_at timestamp(3) without time zone,
    draft_cart jsonb
);


--
-- Name: ORDERS_order_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."ORDERS_order_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ORDERS_order_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."ORDERS_order_id_seq" OWNED BY public."ORDERS".order_id;


--
-- Name: ORDER_DETAILS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ORDER_DETAILS" (
    order_detail_id bigint NOT NULL,
    order_id integer NOT NULL,
    product_id integer NOT NULL,
    batch_id integer NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    cost_price numeric(12,2) NOT NULL,
    tax_rate numeric(4,2) NOT NULL,
    tax_amount numeric(12,2) DEFAULT 0 NOT NULL,
    line_type character varying(10) DEFAULT 'NORMAL'::character varying NOT NULL,
    line_promotion_id integer,
    promo_group_no integer,
    line_discount numeric(12,2) DEFAULT 0 NOT NULL,
    tier_discount numeric(12,2) DEFAULT 0 NOT NULL,
    order_discount numeric(12,2) DEFAULT 0 NOT NULL,
    points_discount numeric(12,2) DEFAULT 0 NOT NULL,
    line_total numeric(12,2) NOT NULL,
    source_location character varying(20) DEFAULT 'DISPLAY'::character varying NOT NULL
);


--
-- Name: ORDER_DETAILS_order_detail_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."ORDER_DETAILS_order_detail_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ORDER_DETAILS_order_detail_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."ORDER_DETAILS_order_detail_id_seq" OWNED BY public."ORDER_DETAILS".order_detail_id;


--
-- Name: PERMISSIONS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PERMISSIONS" (
    permission_id integer NOT NULL,
    permission_code character varying(100) NOT NULL,
    permission_name character varying(100) NOT NULL,
    module character varying(50) NOT NULL,
    description character varying(255)
);


--
-- Name: PERMISSIONS_permission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PERMISSIONS_permission_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PERMISSIONS_permission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PERMISSIONS_permission_id_seq" OWNED BY public."PERMISSIONS".permission_id;


--
-- Name: POINT_HISTORIES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."POINT_HISTORIES" (
    point_id bigint NOT NULL,
    customer_id integer NOT NULL,
    order_id integer,
    return_id integer,
    action_type character varying(30) NOT NULL,
    points_changed integer NOT NULL,
    balance_after integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: POINT_HISTORIES_point_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."POINT_HISTORIES_point_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: POINT_HISTORIES_point_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."POINT_HISTORIES_point_id_seq" OWNED BY public."POINT_HISTORIES".point_id;


--
-- Name: PRODUCTS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PRODUCTS" (
    product_id integer NOT NULL,
    sku character varying(50) NOT NULL,
    barcode character varying(50),
    product_name character varying(255) NOT NULL,
    category_id integer NOT NULL,
    brand_id integer NOT NULL,
    unit character varying(20) DEFAULT 'Chai'::character varying NOT NULL,
    volume character varying(30),
    skin_type character varying(50),
    retail_price numeric(12,2) NOT NULL,
    tax_rate numeric(4,2) DEFAULT 0.10 NOT NULL,
    min_stock_alert integer DEFAULT 5 NOT NULL,
    description text,
    image_url character varying(255),
    packaging_detail character varying(255),
    shelf_life_months integer,
    expiry_warning_days integer,
    shelf_life_value integer,
    shelf_life_unit character varying(10),
    expiry_warning_value integer,
    expiry_warning_unit character varying(10),
    is_sellable boolean DEFAULT true NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone
);


--
-- Name: PRODUCTS_product_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PRODUCTS_product_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PRODUCTS_product_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PRODUCTS_product_id_seq" OWNED BY public."PRODUCTS".product_id;


--
-- Name: PRODUCT_IMAGES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PRODUCT_IMAGES" (
    image_id integer NOT NULL,
    product_id integer NOT NULL,
    url text NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: PRODUCT_IMAGES_image_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PRODUCT_IMAGES_image_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PRODUCT_IMAGES_image_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PRODUCT_IMAGES_image_id_seq" OWNED BY public."PRODUCT_IMAGES".image_id;


--
-- Name: PROMOTIONS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PROMOTIONS" (
    promotion_id integer NOT NULL,
    promotion_name character varying(255) NOT NULL,
    description text,
    promotion_type character varying(30) NOT NULL,
    status character varying(20) DEFAULT 'DRAFT'::character varying NOT NULL,
    voucher_code character varying(50),
    customer_id integer,
    apply_scope character varying(20),
    discount_type character varying(20),
    discount_value numeric(12,2),
    max_discount_amount numeric(12,2),
    fixed_price numeric(12,2),
    combo_price numeric(12,2),
    buy_quantity integer,
    is_repeatable boolean DEFAULT false NOT NULL,
    min_order_value numeric(12,2) DEFAULT 0 NOT NULL,
    min_tier_id integer,
    start_at timestamp(3) without time zone NOT NULL,
    end_at timestamp(3) without time zone NOT NULL,
    daily_start_time time without time zone,
    daily_end_time time without time zone,
    weekdays character varying(20),
    max_quantity integer,
    usage_limit integer,
    limit_per_customer integer,
    created_by integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone
);


--
-- Name: PROMOTIONS_promotion_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PROMOTIONS_promotion_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PROMOTIONS_promotion_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PROMOTIONS_promotion_id_seq" OWNED BY public."PROMOTIONS".promotion_id;


--
-- Name: PROMOTION_BRANDS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PROMOTION_BRANDS" (
    promotion_id integer NOT NULL,
    brand_id integer NOT NULL
);


--
-- Name: PROMOTION_CATEGORIES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PROMOTION_CATEGORIES" (
    promotion_id integer NOT NULL,
    category_id integer NOT NULL
);


--
-- Name: PROMOTION_ITEMS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PROMOTION_ITEMS" (
    promotion_id integer NOT NULL,
    product_id integer NOT NULL,
    role character varying(20) NOT NULL,
    quantity integer DEFAULT 1 NOT NULL
);


--
-- Name: PROMOTION_STEPS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PROMOTION_STEPS" (
    step_id integer NOT NULL,
    promotion_id integer NOT NULL,
    min_order_value numeric(12,2) NOT NULL,
    discount_type character varying(20) NOT NULL,
    discount_value numeric(12,2) NOT NULL,
    max_discount_amount numeric(12,2)
);


--
-- Name: PROMOTION_STEPS_step_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PROMOTION_STEPS_step_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PROMOTION_STEPS_step_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PROMOTION_STEPS_step_id_seq" OWNED BY public."PROMOTION_STEPS".step_id;


--
-- Name: PURCHASE_ORDERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PURCHASE_ORDERS" (
    po_id integer NOT NULL,
    po_code character varying(50) NOT NULL,
    supplier_id integer NOT NULL,
    supplier_invoice_no character varying(50),
    total_amount numeric(14,2) DEFAULT 0 NOT NULL,
    status character varying(30) DEFAULT 'DRAFT'::character varying NOT NULL,
    note text,
    created_by integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    confirmed_at timestamp(3) without time zone
);


--
-- Name: PURCHASE_ORDERS_po_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PURCHASE_ORDERS_po_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PURCHASE_ORDERS_po_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PURCHASE_ORDERS_po_id_seq" OWNED BY public."PURCHASE_ORDERS".po_id;


--
-- Name: PURCHASE_ORDER_DETAILS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."PURCHASE_ORDER_DETAILS" (
    po_detail_id integer NOT NULL,
    po_id integer NOT NULL,
    product_id integer NOT NULL,
    lot_code character varying(50) NOT NULL,
    mfg_date date,
    exp_date date NOT NULL,
    quantity integer NOT NULL,
    unit_cost numeric(12,2) NOT NULL,
    line_total numeric(14,2) NOT NULL,
    batch_id integer
);


--
-- Name: PURCHASE_ORDER_DETAILS_po_detail_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."PURCHASE_ORDER_DETAILS_po_detail_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: PURCHASE_ORDER_DETAILS_po_detail_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."PURCHASE_ORDER_DETAILS_po_detail_id_seq" OWNED BY public."PURCHASE_ORDER_DETAILS".po_detail_id;


--
-- Name: REFRESH_TOKENS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."REFRESH_TOKENS" (
    token_id bigint NOT NULL,
    user_id integer NOT NULL,
    token_hash character varying(255) NOT NULL,
    session_id character varying(64) DEFAULT ''::character varying NOT NULL,
    expires_at timestamp(3) without time zone NOT NULL,
    revoked_at timestamp(3) without time zone
);


--
-- Name: REFRESH_TOKENS_token_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."REFRESH_TOKENS_token_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: REFRESH_TOKENS_token_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."REFRESH_TOKENS_token_id_seq" OWNED BY public."REFRESH_TOKENS".token_id;


--
-- Name: RETURN_ORDERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."RETURN_ORDERS" (
    return_id integer NOT NULL,
    return_code character varying(50) NOT NULL,
    original_order_id integer NOT NULL,
    shift_id integer NOT NULL,
    processed_by integer NOT NULL,
    policy_id integer,
    return_reason character varying(30) NOT NULL,
    return_note text,
    total_refund_amount numeric(12,2) NOT NULL,
    refund_method character varying(20),
    points_revoked integer DEFAULT 0 NOT NULL,
    status character varying(30) DEFAULT 'COMPLETED'::character varying NOT NULL,
    approved_by integer,
    approved_at timestamp(3) without time zone,
    reject_reason text,
    refund_otp_hash character varying(64),
    refund_otp_expires_at timestamp(3) without time zone,
    refund_otp_attempts integer DEFAULT 0 NOT NULL,
    exchange_credit_amount numeric(12,2) DEFAULT 0 NOT NULL,
    inventory_restocked_at timestamp(3) without time zone,
    customer_spend_reversed_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: RETURN_ORDERS_return_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."RETURN_ORDERS_return_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: RETURN_ORDERS_return_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."RETURN_ORDERS_return_id_seq" OWNED BY public."RETURN_ORDERS".return_id;


--
-- Name: RETURN_ORDER_DETAILS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."RETURN_ORDER_DETAILS" (
    return_detail_id integer NOT NULL,
    return_id integer NOT NULL,
    order_detail_id bigint NOT NULL,
    batch_id integer NOT NULL,
    quantity integer NOT NULL,
    line_kind character varying(20) DEFAULT 'RETURN'::character varying NOT NULL,
    refund_amount numeric(12,2) NOT NULL,
    unit_cost numeric(12,2) NOT NULL,
    item_condition character varying(30) NOT NULL
);


--
-- Name: RETURN_ORDER_DETAILS_return_detail_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."RETURN_ORDER_DETAILS_return_detail_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: RETURN_ORDER_DETAILS_return_detail_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."RETURN_ORDER_DETAILS_return_detail_id_seq" OWNED BY public."RETURN_ORDER_DETAILS".return_detail_id;


--
-- Name: RETURN_POLICIES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."RETURN_POLICIES" (
    policy_id integer NOT NULL,
    policy_name character varying(100) NOT NULL,
    max_return_days integer DEFAULT 7 NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    refund_otp_threshold numeric(12,2) DEFAULT 500000 NOT NULL
);


--
-- Name: RETURN_POLICIES_policy_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."RETURN_POLICIES_policy_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: RETURN_POLICIES_policy_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."RETURN_POLICIES_policy_id_seq" OWNED BY public."RETURN_POLICIES".policy_id;


--
-- Name: RETURN_POLICY_RULES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."RETURN_POLICY_RULES" (
    rule_id integer NOT NULL,
    policy_id integer NOT NULL,
    case_code character varying(40) NOT NULL,
    case_name character varying(100) NOT NULL,
    return_window_days integer,
    use_tier_window boolean DEFAULT false NOT NULL,
    require_sealed boolean DEFAULT false NOT NULL,
    approver_role character varying(50),
    refund_method character varying(30) NOT NULL
);


--
-- Name: RETURN_POLICY_RULES_rule_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."RETURN_POLICY_RULES_rule_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: RETURN_POLICY_RULES_rule_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."RETURN_POLICY_RULES_rule_id_seq" OWNED BY public."RETURN_POLICY_RULES".rule_id;


--
-- Name: ROLES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ROLES" (
    role_id integer NOT NULL,
    role_code character varying(50) NOT NULL,
    role_name character varying(100) NOT NULL,
    description character varying(255),
    is_system boolean DEFAULT false NOT NULL,
    short_code character varying(10),
    badge_note character varying(100)
);


--
-- Name: ROLES_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."ROLES_role_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ROLES_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."ROLES_role_id_seq" OWNED BY public."ROLES".role_id;


--
-- Name: ROLE_PERMISSIONS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ROLE_PERMISSIONS" (
    role_id integer NOT NULL,
    permission_id integer NOT NULL
);


--
-- Name: STOCK_MOVEMENTS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."STOCK_MOVEMENTS" (
    movement_id bigint NOT NULL,
    batch_id integer NOT NULL,
    reference_type character varying(30) NOT NULL,
    reference_id bigint NOT NULL,
    quantity_change integer NOT NULL,
    balance_after integer NOT NULL,
    reason character varying(255),
    created_by integer,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: STOCK_MOVEMENTS_movement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."STOCK_MOVEMENTS_movement_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: STOCK_MOVEMENTS_movement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."STOCK_MOVEMENTS_movement_id_seq" OWNED BY public."STOCK_MOVEMENTS".movement_id;


--
-- Name: SUPPLIERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SUPPLIERS" (
    supplier_id integer NOT NULL,
    supplier_code character varying(50) NOT NULL,
    supplier_name character varying(255) NOT NULL,
    tax_code character varying(50),
    phone_number character varying(15) NOT NULL,
    email character varying(100),
    address character varying(255) NOT NULL,
    contact_person character varying(100),
    note text,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone
);


--
-- Name: SUPPLIERS_supplier_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."SUPPLIERS_supplier_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: SUPPLIERS_supplier_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."SUPPLIERS_supplier_id_seq" OWNED BY public."SUPPLIERS".supplier_id;


--
-- Name: SYSTEM_SETTINGS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."SYSTEM_SETTINGS" (
    setting_key character varying(50) NOT NULL,
    setting_value character varying(255) NOT NULL,
    description character varying(255),
    updated_by integer,
    updated_at timestamp(3) without time zone
);


--
-- Name: TRANSFER_NOTES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TRANSFER_NOTES" (
    transfer_note_id integer NOT NULL,
    transfer_code character varying(50) NOT NULL,
    direction character varying(30) NOT NULL,
    status character varying(30) DEFAULT 'COMPLETED'::character varying NOT NULL,
    note character varying(255),
    created_by integer NOT NULL,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: TRANSFER_NOTES_transfer_note_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."TRANSFER_NOTES_transfer_note_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: TRANSFER_NOTES_transfer_note_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."TRANSFER_NOTES_transfer_note_id_seq" OWNED BY public."TRANSFER_NOTES".transfer_note_id;


--
-- Name: TRANSFER_NOTE_ITEMS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."TRANSFER_NOTE_ITEMS" (
    transfer_note_item_id integer NOT NULL,
    transfer_note_id integer NOT NULL,
    product_id integer NOT NULL,
    batch_id integer NOT NULL,
    quantity integer NOT NULL
);


--
-- Name: TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq" OWNED BY public."TRANSFER_NOTE_ITEMS".transfer_note_item_id;


--
-- Name: USERS; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."USERS" (
    user_id integer NOT NULL,
    employee_code character varying(20) NOT NULL,
    username character varying(50) NOT NULL,
    email character varying(100) NOT NULL,
    password_hash character varying(255) NOT NULL,
    full_name character varying(100) NOT NULL,
    phone_number character varying(15) NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    failed_login_count integer DEFAULT 0 NOT NULL,
    locked_until timestamp(3) without time zone,
    must_change_password boolean DEFAULT true NOT NULL,
    last_login_at timestamp(3) without time zone,
    job_title character varying(100),
    lock_reason character varying(255),
    locked_at timestamp(3) without time zone,
    created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp(3) without time zone
);


--
-- Name: USERS_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."USERS_user_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: USERS_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."USERS_user_id_seq" OWNED BY public."USERS".user_id;


--
-- Name: USER_ROLES; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."USER_ROLES" (
    user_id integer NOT NULL,
    role_id integer NOT NULL
);


--
-- Name: AUDIT_LOGS log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AUDIT_LOGS" ALTER COLUMN log_id SET DEFAULT nextval('public."AUDIT_LOGS_log_id_seq"'::regclass);


--
-- Name: BATCHES batch_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BATCHES" ALTER COLUMN batch_id SET DEFAULT nextval('public."BATCHES_batch_id_seq"'::regclass);


--
-- Name: BRANDS brand_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BRANDS" ALTER COLUMN brand_id SET DEFAULT nextval('public."BRANDS_brand_id_seq"'::regclass);


--
-- Name: CASHIER_SHIFTS shift_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASHIER_SHIFTS" ALTER COLUMN shift_id SET DEFAULT nextval('public."CASHIER_SHIFTS_shift_id_seq"'::regclass);


--
-- Name: CASH_MOVEMENTS cash_movement_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASH_MOVEMENTS" ALTER COLUMN cash_movement_id SET DEFAULT nextval('public."CASH_MOVEMENTS_cash_movement_id_seq"'::regclass);


--
-- Name: CATEGORIES category_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CATEGORIES" ALTER COLUMN category_id SET DEFAULT nextval('public."CATEGORIES_category_id_seq"'::regclass);


--
-- Name: CUSTOMERS customer_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CUSTOMERS" ALTER COLUMN customer_id SET DEFAULT nextval('public."CUSTOMERS_customer_id_seq"'::regclass);


--
-- Name: CUSTOMER_TIERS tier_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CUSTOMER_TIERS" ALTER COLUMN tier_id SET DEFAULT nextval('public."CUSTOMER_TIERS_tier_id_seq"'::regclass);


--
-- Name: DISPLAY_STOCK id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPLAY_STOCK" ALTER COLUMN id SET DEFAULT nextval('public."DISPLAY_STOCK_id_seq"'::regclass);


--
-- Name: DISPOSAL_DETAILS disposal_detail_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_DETAILS" ALTER COLUMN disposal_detail_id SET DEFAULT nextval('public."DISPOSAL_DETAILS_disposal_detail_id_seq"'::regclass);


--
-- Name: DISPOSAL_REQUESTS disposal_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_REQUESTS" ALTER COLUMN disposal_id SET DEFAULT nextval('public."DISPOSAL_REQUESTS_disposal_id_seq"'::regclass);


--
-- Name: INVENTORY_CHECKS check_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECKS" ALTER COLUMN check_id SET DEFAULT nextval('public."INVENTORY_CHECKS_check_id_seq"'::regclass);


--
-- Name: INVENTORY_CHECK_DETAILS check_detail_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECK_DETAILS" ALTER COLUMN check_detail_id SET DEFAULT nextval('public."INVENTORY_CHECK_DETAILS_check_detail_id_seq"'::regclass);


--
-- Name: ORDERS order_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS" ALTER COLUMN order_id SET DEFAULT nextval('public."ORDERS_order_id_seq"'::regclass);


--
-- Name: ORDER_DETAILS order_detail_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS" ALTER COLUMN order_detail_id SET DEFAULT nextval('public."ORDER_DETAILS_order_detail_id_seq"'::regclass);


--
-- Name: PERMISSIONS permission_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PERMISSIONS" ALTER COLUMN permission_id SET DEFAULT nextval('public."PERMISSIONS_permission_id_seq"'::regclass);


--
-- Name: POINT_HISTORIES point_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."POINT_HISTORIES" ALTER COLUMN point_id SET DEFAULT nextval('public."POINT_HISTORIES_point_id_seq"'::regclass);


--
-- Name: PRODUCTS product_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCTS" ALTER COLUMN product_id SET DEFAULT nextval('public."PRODUCTS_product_id_seq"'::regclass);


--
-- Name: PRODUCT_IMAGES image_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCT_IMAGES" ALTER COLUMN image_id SET DEFAULT nextval('public."PRODUCT_IMAGES_image_id_seq"'::regclass);


--
-- Name: PROMOTIONS promotion_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTIONS" ALTER COLUMN promotion_id SET DEFAULT nextval('public."PROMOTIONS_promotion_id_seq"'::regclass);


--
-- Name: PROMOTION_STEPS step_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_STEPS" ALTER COLUMN step_id SET DEFAULT nextval('public."PROMOTION_STEPS_step_id_seq"'::regclass);


--
-- Name: PURCHASE_ORDERS po_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDERS" ALTER COLUMN po_id SET DEFAULT nextval('public."PURCHASE_ORDERS_po_id_seq"'::regclass);


--
-- Name: PURCHASE_ORDER_DETAILS po_detail_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDER_DETAILS" ALTER COLUMN po_detail_id SET DEFAULT nextval('public."PURCHASE_ORDER_DETAILS_po_detail_id_seq"'::regclass);


--
-- Name: REFRESH_TOKENS token_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."REFRESH_TOKENS" ALTER COLUMN token_id SET DEFAULT nextval('public."REFRESH_TOKENS_token_id_seq"'::regclass);


--
-- Name: RETURN_ORDERS return_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS" ALTER COLUMN return_id SET DEFAULT nextval('public."RETURN_ORDERS_return_id_seq"'::regclass);


--
-- Name: RETURN_ORDER_DETAILS return_detail_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDER_DETAILS" ALTER COLUMN return_detail_id SET DEFAULT nextval('public."RETURN_ORDER_DETAILS_return_detail_id_seq"'::regclass);


--
-- Name: RETURN_POLICIES policy_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_POLICIES" ALTER COLUMN policy_id SET DEFAULT nextval('public."RETURN_POLICIES_policy_id_seq"'::regclass);


--
-- Name: RETURN_POLICY_RULES rule_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_POLICY_RULES" ALTER COLUMN rule_id SET DEFAULT nextval('public."RETURN_POLICY_RULES_rule_id_seq"'::regclass);


--
-- Name: ROLES role_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ROLES" ALTER COLUMN role_id SET DEFAULT nextval('public."ROLES_role_id_seq"'::regclass);


--
-- Name: STOCK_MOVEMENTS movement_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."STOCK_MOVEMENTS" ALTER COLUMN movement_id SET DEFAULT nextval('public."STOCK_MOVEMENTS_movement_id_seq"'::regclass);


--
-- Name: SUPPLIERS supplier_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SUPPLIERS" ALTER COLUMN supplier_id SET DEFAULT nextval('public."SUPPLIERS_supplier_id_seq"'::regclass);


--
-- Name: TRANSFER_NOTES transfer_note_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTES" ALTER COLUMN transfer_note_id SET DEFAULT nextval('public."TRANSFER_NOTES_transfer_note_id_seq"'::regclass);


--
-- Name: TRANSFER_NOTE_ITEMS transfer_note_item_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTE_ITEMS" ALTER COLUMN transfer_note_item_id SET DEFAULT nextval('public."TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq"'::regclass);


--
-- Name: USERS user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."USERS" ALTER COLUMN user_id SET DEFAULT nextval('public."USERS_user_id_seq"'::regclass);


--
-- Data for Name: AUDIT_LOGS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."AUDIT_LOGS" (log_id, user_id, action, module, entity_type, entity_id, ip_address, details, created_at) FROM stdin;
1	1	LOGIN	AUTH	USER	1	127.0.0.1	\N	2026-11-17 01:05:00
2	1	UPDATE_SETTING	SETTING	SYSTEM_SETTINGS	\N	127.0.0.1	{"before":{"POINT_EARN_AMOUNT":"9000"},"after":{"POINT_EARN_AMOUNT":"10000"}}	2026-11-17 01:20:00
3	1	CREATE_USER	USER	USER	5	127.0.0.1	{"after":{"employeeCode":"NV0005","fullName":"Nhân viên mới"}}	2026-11-18 02:10:00
4	2	APPROVE_CHECK	STOCK	INVENTORY_CHECK	1	127.0.0.1	{"note":"Duyệt phiếu kiểm kho, điều chỉnh thiếu 1 chai"}	2026-11-19 09:00:00
5	4	CREATE_PRODUCT	PRODUCT	PRODUCT	8	127.0.0.1	{"after":{"sku":"SKU-ROM-JLT06","productName":"Son Tint Bóng Rom&nd Juicy #06 Figfig"}}	2026-11-20 02:30:00
6	4	CONFIRM_PURCHASE_ORDER	STOCK	PURCHASE_ORDER	5	127.0.0.1	{"note":"Xác nhận phiếu nhập, cộng tồn theo lô"}	2026-11-21 03:15:00
7	2	CREATE_PROMOTION	PROMOTION	PROMOTION	10	127.0.0.1	{"after":{"promotionName":"Flash sale cuối tuần","promotionType":"FLASH_PRICE"}}	2026-11-22 07:00:00
8	3	LOGIN	AUTH	USER	3	127.0.0.1	\N	2026-11-23 01:45:00
9	1	UPDATE_ROLE_PERMISSIONS	ROLE	ROLE	2	127.0.0.1	{"before":{"role":"STORE_MANAGER","totalPermissions":24},"after":{"role":"STORE_MANAGER","totalPermissions":25,"added":"REPORT_STOCK","removed":""}}	2026-11-24 04:30:00
10	2	APPROVE_DISPOSAL	STOCK	DISPOSAL	1	127.0.0.1	{"note":"Duyệt xuất tester, trừ tồn đã cách ly"}	2026-11-25 08:20:00
11	3	OPEN_SHIFT	POS	SHIFT	1	127.0.0.1	{"after":{"openingCash":1000000}}	2026-11-26 02:00:00
12	3	CLOSE_SHIFT	POS	SHIFT	1	127.0.0.1	{"after":{"differenceAmount":0}}	2026-11-26 10:30:00
13	3	OPEN_SHIFT	POS	SHIFT	2	127.0.0.1	{"after":{"openingCash":1000000}}	2026-11-27 02:05:00
14	2	LOGIN	AUTH	USER	2	127.0.0.1	\N	2026-11-28 01:55:00
15	2	LOGOUT	AUTH	USER	2	127.0.0.1	\N	2026-11-28 11:00:00
16	\N	TIER_UPGRADE	CUSTOMER	CUSTOMER	6	127.0.0.1	{"note":"KH0006 lên hạng nhờ đơn HD20261126-0004","before":{"tier":"SILVER"},"after":{"tier":"GOLD","totalSpent":10113500}}	2026-11-26 07:50:00
17	2	CONFIRM_HANDOVER	POS	SHIFT	\N	127.0.0.1	{"note":"CA20261126-01: chênh lệch 0 đ, thu ngân Nguyễn Thu Hà","ref":"CA20261126-01"}	2026-11-26 09:00:00
18	1	LOGIN	AUTH	USER	1	::1	{"after":{"username":"admin"}}	2026-11-29 05:48:53.867
19	1	LOGIN	AUTH	USER	1	::1	{"after":{"username":"admin"}}	2026-11-29 05:49:41.97
20	2	LOGIN	AUTH	USER	2	::1	{"after":{"username":"manager01"}}	2026-11-29 05:49:42.165
21	3	LOGIN	AUTH	USER	3	::1	{"after":{"username":"cashier01"}}	2026-11-29 05:49:42.354
22	4	LOGIN	AUTH	USER	4	::1	{"after":{"username":"inventory01"}}	2026-11-29 05:49:42.602
23	5	LOGIN	AUTH	USER	5	::1	{"after":{"username":"newstaff"}}	2026-11-29 05:49:42.822
24	1	LOGIN	AUTH	USER	1	::1	{"after":{"username":"admin"}}	2026-11-29 05:50:08.961
\.


--
-- Data for Name: BATCHES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."BATCHES" (batch_id, product_id, lot_code, mfg_date, exp_date, cost_price, on_hand_qty, warehouse_quantity, blocked_qty, locked_by_check_id, created_at) FROM stdin;
1	4	LOT-BIO-2301	2025-05-18	2026-11-19	250000.00	8	0	0	\N	2026-05-13 02:30:00
2	4	LOT-BIO-2482	2026-04-23	2028-02-22	255000.00	56	0	0	\N	2026-05-13 02:30:00
3	2	LOT-YSL-2390	2024-12-29	2026-12-11	600000.00	2	0	0	\N	2026-07-02 02:30:00
4	2	LOT-YSL-2481	2025-04-08	2027-02-10	620000.00	28	0	0	\N	2026-07-02 02:30:00
5	2	LOT-YSL-2482	2025-10-25	2027-09-25	640000.00	40	0	0	\N	2026-07-02 02:30:00
6	9	LOT-YSL-TST-9981	2026-05-13	2028-04-12	0.00	3	0	0	\N	2026-07-02 02:30:00
7	6	LOT-LRP-2288	2024-03-04	2026-10-30	310000.00	12	0	12	\N	2026-07-02 02:30:00
8	6	LOT-LRP-2504	2026-02-02	2027-12-14	320000.00	23	0	0	\N	2026-07-02 02:30:00
9	7	LOT-KIE-2502	2025-10-25	2027-08-06	690000.00	17	0	0	\N	2026-07-02 02:30:00
10	1	LOT-EL-2311	2024-12-29	2027-01-06	1850000.00	43	0	5	\N	2026-08-01 02:30:00
11	1	LOT-EL-2408	2026-05-13	2028-01-23	1880000.00	60	0	0	\N	2026-08-01 02:30:00
12	8	LOT-CLI-2503	2026-08-21	2028-07-21	420000.00	2	0	0	\N	2026-08-01 02:30:00
13	5	LOT-ROM-2410	2024-12-29	2026-12-24	85000.00	11	0	0	\N	2026-09-30 02:30:00
14	5	LOT-ROM-2503	2026-05-13	2028-01-03	88000.00	35	0	0	\N	2026-09-30 02:30:00
15	3	LOT-ANE-2501	2025-07-17	2027-06-17	380000.00	26	0	1	\N	2026-10-15 02:30:00
16	3	LOT-ANE-2502	2026-07-02	2028-04-12	390000.00	40	0	0	\N	2026-10-15 02:30:00
\.


--
-- Data for Name: BRANDS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."BRANDS" (brand_id, brand_code, brand_name, description, status) FROM stdin;
1	EL	Estée Lauder	Thương hiệu mỹ phẩm cao cấp Hoa Kỳ	ACTIVE
2	YSL	YSL Beauty	Mỹ phẩm trang điểm & nước hoa xa xỉ Pháp	ACTIVE
3	ANE	Anessa (Shiseido)	Thương hiệu chống nắng số 1 Nhật Bản	ACTIVE
4	BIO	Bioderma	Dược mỹ phẩm làm sạch và phục hồi da từ Pháp	ACTIVE
5	ROM	Rom&nd	Thương hiệu trang điểm xu hướng Hàn Quốc	ACTIVE
6	LRP	La Roche-Posay	Dược mỹ phẩm Pháp chuyên biệt cho da nhạy cảm	ACTIVE
7	KIE	Kiehl's	Mỹ phẩm dưỡng da thiên nhiên từ New York	ACTIVE
8	CLI	Clinique	Mỹ phẩm kiểm nghiệm dị ứng 100% không hương liệu	ACTIVE
\.


--
-- Data for Name: CASHIER_SHIFTS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CASHIER_SHIFTS" (shift_id, shift_code, cashier_id, opened_at, opening_cash, closed_at, expected_cash, actual_cash, difference_amount, note, status, handover_confirmed_by, closed_by) FROM stdin;
1	CA20261126-01	3	2026-11-26 01:00:00	2000000.00	2026-11-26 08:30:00	3297800.00	3297800.00	0.00	\N	CLOSED	2	3
2	CA20261127-01	3	2026-11-27 01:30:00	1500000.00	2026-11-27 10:30:00	2764972.00	2744972.00	-20000.00	Thiếu 20.000 đ, nghi trả nhầm tiền thừa cho khách ca chiều	CLOSED	\N	3
3	CA20261128-01	3	2026-11-28 01:00:00	1000000.00	2026-11-28 10:00:00	3120000.00	3120000.00	0.00	\N	CLOSED	\N	3
4	CA20261129-01	5	2026-11-29 03:10:00	1000000.00	\N	\N	\N	\N	\N	OPEN	\N	\N
\.


--
-- Data for Name: CASH_MOVEMENTS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CASH_MOVEMENTS" (cash_movement_id, shift_id, created_by, return_id, type, amount, reason, created_at) FROM stdin;
\.


--
-- Data for Name: CATEGORIES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CATEGORIES" (category_id, category_code, category_name, description, status) FROM stdin;
1	CAT_SKINCARE	Chăm sóc da (Serum)	Tinh chất phục hồi, chống lão hóa và cấp ẩm chuyên sâu	ACTIVE
2	CAT_MAKEUP	Trang điểm (Son môi)	Son thỏi lì, kem nền, phấn nước cao cấp	ACTIVE
3	CAT_SUNCARE	Chống nắng (Suncare)	Kem và sữa chống nắng phổ rộng bảo vệ da UV	ACTIVE
4	CAT_CLEANSER	Làm sạch da (Cleanser)	Nước tẩy trang, sữa rửa mặt dịu nhẹ chuẩn pH	ACTIVE
5	CAT_LIPGLOSS	Trang điểm (Son bóng)	Son tint bóng dưỡng ẩm trẻ trung MLBB	ACTIVE
6	PERFUME	Nước hoa	Nước hoa Eau de Parfum & Eau de Toilette chính hãng	ACTIVE
7	CAT_BODYCARE	Dưỡng thể (Bodycare)	Sữa dưỡng thể, tẩy tế bào chết toàn thân	ACTIVE
8	CAT_MASK	Mặt nạ dưỡng da	Mặt nạ ngủ và mặt nạ giấy cấp ẩm tức thì	ACTIVE
\.


--
-- Data for Name: CUSTOMERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CUSTOMERS" (customer_id, customer_code, phone_number, full_name, email, date_of_birth, gender, address, skin_type, note, tier_id, reward_points, total_spent, status, created_at, updated_at) FROM stdin;
1	KH0001	0918234567	Nguyễn Thị Thùy Dung	dung.nguyen@lumina-beauty.vn	1993-11-24	FEMALE	124/8 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM	COMBINATION	[Tình trạng da]: Chống lão hóa, Nhạy cảm nhẹ | [Dị ứng]: Không kích ứng cồn béo, tránh hương liệu tổng hợp nồng độ cao | [Brand chuộng]: Estée Lauder, YSL | [Ghi chú]: Khách VIP thường mua dòng serum phục hồi ban đêm và son dưỡng cao cấp.	4	2062	39626000.00	ACTIVE	2023-02-17 17:00:00	2026-11-29 05:22:48.292
2	KH0002	0983112989	Trần Minh Anh	minhanh.tran@gmail.com	1997-04-12	FEMALE	88 Phố Huế, Quận Hai Bà Trưng, Hà Nội	SENSITIVE	[Tình trạng da]: Mụn ẩn, Lỗ chân lông to | [Dị ứng]: Dị ứng BHA nồng độ > 2% và tinh dầu bạc hà | [Brand chuộng]: La Roche-Posay, SkinCeuticals | [Ghi chú]: Ưu tiên dược mỹ phẩm Pháp dịu nhẹ, phục hồi màng bảo vệ da.	3	1560	20001272.00	ACTIVE	2023-06-09 17:00:00	2026-11-29 05:22:48.299
3	KH0003	0905778334	Lê Hoàng Yến Nhi	yennhi.le@outlook.com	1999-08-20	FEMALE	215 Nguyễn Văn Linh, Quận Hải Châu, Đà Nẵng	DRY	[Tình trạng da]: Lão hóa, Thâm nám | [Dị ứng]: Không có tiền sử dị ứng | [Brand chuộng]: Kiehl’s, Laneige | [Ghi chú]: Thích mặt nạ ngủ cấp ẩm sâu và kem dưỡng ẩm chuyên sâu mùa hanh khô.	2	509	6297500.00	ACTIVE	2024-01-04 17:00:00	2026-11-29 05:22:48.303
4	KH0004	0932445661	Võ Phạm Quỳnh Như	quynhnhu.vp@gmail.com	2001-02-19	FEMALE	TP. Thủ Đức, TP. Hồ Chí Minh	NORMAL	Khách vãng lai chưa lưu chi tiết loại da chuyên sâu	1	94	1885000.00	ACTIVE	2026-11-25 17:00:00	2026-11-29 05:22:48.308
5	KH0005	0979882100	Đặng Thu Thảo	thuthao.dang@gmail.com	1995-07-09	FEMALE	Quận 3, TP. Hồ Chí Minh	OILY	Yêu cầu bảo mật thông tin cá nhân	2	0	4100000.00	INACTIVE	2026-11-18 17:00:00	2026-11-29 05:22:48.313
6	KH0006	0988776554	Lê Minh Tâm	minhtam.le@gmail.com	1996-05-15	FEMALE	Quận Bình Thạnh, TP. Hồ Chí Minh	COMBINATION	Khách hàng thân thiết mua định kỳ kem chống nắng mỗi 2 tháng	3	889	11995500.00	ACTIVE	2026-10-24 17:00:00	2026-11-29 05:22:48.318
\.


--
-- Data for Name: CUSTOMER_TIERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."CUSTOMER_TIERS" (tier_id, tier_code, tier_name, min_spend, discount_rate, return_window_days) FROM stdin;
1	BRONZE	Hạng Đồng	0.00	0.00	3
2	SILVER	Hạng Bạc	3000000.00	0.05	3
3	GOLD	Hạng Vàng	10000000.00	0.08	3
4	DIAMOND	Hạng Kim Cương	25000000.00	0.12	3
\.


--
-- Data for Name: DISPLAY_STOCK; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."DISPLAY_STOCK" (id, batch_id, quantity, updated_at) FROM stdin;
\.


--
-- Data for Name: DISPOSAL_DETAILS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."DISPOSAL_DETAILS" (disposal_detail_id, disposal_id, batch_id, quantity, blocked_added_qty, unit_cost, item_reason) FROM stdin;
1	1	13	2	2	85000.00	Lô cận hạn nhất
2	2	7	12	0	\N	Quá hạn dùng, đã cách ly
\.


--
-- Data for Name: DISPOSAL_REQUESTS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."DISPOSAL_REQUESTS" (disposal_id, disposal_code, issue_type, reason_code, status, reason, requested_by, created_at, approved_by, approved_at, reject_reason, discontinue_product_ids) FROM stdin;
1	DISP20261114-01	TESTER	TESTER_USE	APPROVED	Đưa 2 son tint ra quầy cho khách dùng thử	4	2026-11-14 03:00:00	2	2026-11-14 08:00:00	\N	\N
2	DISP20261127-01	DESTROY	EXPIRED	WAITING_APPROVAL	Lô kem chống nắng đã quá hạn dùng, đề nghị tiêu hủy	4	2026-11-27 07:00:00	\N	\N	\N	\N
\.


--
-- Data for Name: IDEMPOTENCY_KEYS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."IDEMPOTENCY_KEYS" (key, scope, resource_id, created_at) FROM stdin;
\.


--
-- Data for Name: INVENTORY_CHECKS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."INVENTORY_CHECKS" (check_id, check_code, check_type, scope_note, scheduled_at, assigned_to_id, status, snapshot_at, created_by, submitted_at, approved_by, approved_at, reject_reason) FROM stdin;
1	CHK20261118-01	WAREHOUSE	Kiểm kê nhóm chống nắng cuối tháng	2026-11-18 02:00:00	4	COMPLETED	2026-11-18 02:00:00	2	2026-11-19 09:00:00	4	2026-11-19 09:00:00	\N
2	CHK20261125-01	DISPLAY	Kiểm kê hàng trưng bày nhóm dưỡng da	2026-11-25 02:00:00	4	NO_DIFFERENCE	2026-11-25 02:00:00	2	2026-11-25 04:00:00	\N	\N	\N
3	CHK20261109-01	WAREHOUSE	Kiểm kê định kỳ lô Estée Lauder	2026-11-09 02:00:00	4	NO_DIFFERENCE	2026-11-09 02:00:00	2	2026-11-09 03:00:00	\N	\N	\N
4	CHK20261030-01	DISPLAY	Kiểm kê hàng ít tồn	2026-10-30 02:00:00	4	CANCELLED	2026-10-30 02:00:00	2	\N	\N	\N	\N
\.


--
-- Data for Name: INVENTORY_CHECK_DETAILS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."INVENTORY_CHECK_DETAILS" (check_detail_id, check_id, batch_id, product_id, snapshot_qty, counted_qty, difference_qty, note) FROM stdin;
1	1	15	3	30	29	-1	Thiếu 1 chai khi đối chiếu kệ
2	2	9	7	18	18	0	Khớp số lượng trưng bày tại quầy
3	3	11	1	60	60	0	\N
4	4	12	8	3	\N	\N	\N
\.


--
-- Data for Name: ORDERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."ORDERS" (order_id, order_code, shift_id, cashier_id, customer_id, policy_id, order_promotion_id, subtotal_amount, line_discount_amount, tier_discount_amount, order_discount_amount, points_used, points_discount_amount, discount_amount, tax_amount, total_amount, exchange_return_id, exchange_credit_amount, tier_return_window_days, payment_method, amount_received, change_due, status, created_at, completed_at, draft_cart) FROM stdin;
1	HD20261126-0001	1	3	2	1	6	1565000.00	100000.00	117200.00	50000.00	0	0.00	267200.00	96133.00	1297800.00	\N	0.00	\N	CASH	1300000.00	2200.00	COMPLETED	2026-11-26 03:15:00	2026-11-26 03:15:00	\N
2	HD20261126-0002	1	3	\N	1	6	1645000.00	200000.00	0.00	50000.00	0	0.00	250000.00	111378.00	1395000.00	\N	0.00	\N	BANK_TRANSFER	\N	\N	COMPLETED	2026-11-26 04:40:00	2026-11-26 04:40:00	\N
3	HD20261126-0003	1	3	1	1	8	1450000.00	0.00	174000.00	100000.00	500	50000.00	324000.00	102364.00	1126000.00	\N	0.00	\N	CARD	\N	\N	COMPLETED	2026-11-26 07:05:00	2026-11-26 07:05:00	\N
4	HD20261126-0004	1	3	6	1	6	4330000.00	0.00	216500.00	200000.00	0	0.00	416500.00	355772.00	3913500.00	\N	0.00	\N	BANK_TRANSFER	\N	\N	COMPLETED	2026-11-26 07:50:00	2026-11-26 07:50:00	\N
5	HD20261127-0001	2	3	\N	1	\N	930000.00	0.00	0.00	0.00	0	0.00	0.00	84545.00	930000.00	\N	0.00	\N	CASH	950000.00	20000.00	COMPLETED	2026-11-27 02:50:00	2026-11-27 02:50:00	\N
6	HD20261127-0002	2	3	3	1	7	1180000.00	130000.00	52500.00	100000.00	0	0.00	282500.00	72820.00	897500.00	\N	0.00	\N	CASH	900000.00	2000.00	COMPLETED	2026-11-27 06:20:00	2026-11-27 06:20:00	\N
7	HD20261127-0003	2	3	6	1	6	2300000.00	200000.00	168000.00	50000.00	0	0.00	418000.00	139407.00	1882000.00	\N	0.00	\N	CARD	\N	\N	COMPLETED	2026-11-27 09:00:00	2026-11-27 09:00:00	\N
8	HD20261128-0001	3	3	\N	1	6	1735000.00	200000.00	0.00	50000.00	0	0.00	250000.00	110000.00	1485000.00	\N	0.00	\N	CASH	1500000.00	15000.00	COMPLETED	2026-11-28 03:00:00	2026-11-28 03:00:00	\N
9	HD20261128-0002	3	3	4	1	\N	495000.00	0.00	0.00	0.00	0	0.00	0.00	45000.00	495000.00	\N	0.00	\N	CASH	500000.00	5000.00	COMPLETED	2026-11-28 04:30:00	2026-11-28 04:30:00	\N
11	HD20261128-0004	3	3	2	1	6	3550000.00	0.00	284000.00	200000.00	0	0.00	484000.00	278727.00	3066000.00	\N	0.00	\N	BANK_TRANSFER	\N	\N	COMPLETED	2026-11-28 08:10:00	2026-11-28 08:10:00	\N
12	HD20261129-0001	4	5	\N	1	6	1185000.00	0.00	0.00	50000.00	0	0.00	50000.00	100038.00	1135000.00	\N	0.00	\N	\N	\N	\N	DRAFT	2026-11-29 04:20:00	\N	{"items": [{"batchId": null, "quantity": 2, "productId": 4}, {"batchId": null, "quantity": 1, "productId": 5}], "customerId": null, "voucherCode": null, "amountReceived": null, "pointsRequested": 0, "exchangeReturnId": null}
10	HD20261128-0003	3	3	4	1	\N	685000.00	50000.00	0.00	0.00	0	0.00	50000.00	47037.00	635000.00	2	495000.00	\N	CASH	150000.00	10000.00	COMPLETED	2026-11-28 05:20:00	2026-11-28 05:20:00	\N
\.


--
-- Data for Name: ORDER_DETAILS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."ORDER_DETAILS" (order_detail_id, order_id, product_id, batch_id, quantity, unit_price, cost_price, tax_rate, tax_amount, line_type, line_promotion_id, promo_group_no, line_discount, tier_discount, order_discount, points_discount, line_total, source_location) FROM stdin;
1	1	3	15	2	685000.00	380000.00	0.08	83337.00	NORMAL	2	\N	100000.00	101600.00	43345.00	0.00	1125055.00	DISPLAY
2	1	5	13	1	195000.00	85000.00	0.08	12796.00	NORMAL	\N	\N	0.00	15600.00	6655.00	0.00	172745.00	DISPLAY
3	2	2	3	1	1150000.00	600000.00	0.08	67935.00	NORMAL	1	\N	200000.00	0.00	32872.00	0.00	917128.00	DISPLAY
4	2	4	2	1	495000.00	255000.00	0.10	43443.00	NORMAL	\N	\N	0.00	0.00	17128.00	0.00	477872.00	DISPLAY
5	3	7	9	1	1450000.00	690000.00	0.10	102364.00	NORMAL	\N	\N	0.00	174000.00	100000.00	50000.00	1126000.00	DISPLAY
6	4	1	10	1	3550000.00	1850000.00	0.10	291684.00	NORMAL	\N	\N	0.00	177500.00	163972.00	0.00	3208528.00	DISPLAY
7	4	8	12	1	780000.00	420000.00	0.10	64088.00	NORMAL	\N	\N	0.00	39000.00	36028.00	0.00	704972.00	DISPLAY
8	4	5	13	1	0.00	85000.00	0.08	0.00	GIFT	9	\N	0.00	0.00	0.00	0.00	0.00	DISPLAY
9	5	6	8	2	465000.00	320000.00	0.10	84545.00	NORMAL	4	1	0.00	0.00	0.00	0.00	930000.00	DISPLAY
10	5	5	13	1	0.00	85000.00	0.08	0.00	GIFT	4	1	0.00	0.00	0.00	0.00	0.00	DISPLAY
11	6	4	2	1	495000.00	255000.00	0.10	34227.00	NORMAL	5	1	54534.00	22023.00	41949.00	0.00	376494.00	DISPLAY
12	6	3	15	1	685000.00	380000.00	0.08	38593.00	NORMAL	5	1	75466.00	30477.00	58051.00	0.00	521006.00	DISPLAY
13	7	2	3	2	1150000.00	600000.00	0.08	139407.00	NORMAL	1	\N	200000.00	168000.00	50000.00	0.00	1882000.00	DISPLAY
14	8	2	3	1	1150000.00	600000.00	0.08	68078.00	NORMAL	1	\N	200000.00	0.00	30945.00	0.00	919055.00	DISPLAY
15	8	5	13	3	195000.00	85000.00	0.08	41922.00	NORMAL	\N	\N	0.00	0.00	19055.00	0.00	565945.00	DISPLAY
16	9	4	2	1	495000.00	255000.00	0.10	45000.00	NORMAL	\N	\N	0.00	0.00	0.00	0.00	495000.00	DISPLAY
17	10	3	15	1	685000.00	380000.00	0.08	47037.00	NORMAL	2	\N	50000.00	0.00	0.00	0.00	635000.00	DISPLAY
18	11	1	10	1	3550000.00	1850000.00	0.10	278727.00	NORMAL	\N	\N	0.00	284000.00	200000.00	0.00	3066000.00	DISPLAY
19	11	5	13	1	0.00	85000.00	0.08	0.00	GIFT	9	\N	0.00	0.00	0.00	0.00	0.00	DISPLAY
\.


--
-- Data for Name: PERMISSIONS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PERMISSIONS" (permission_id, permission_code, permission_name, module, description) FROM stdin;
1	PRODUCT_VIEW	Xem sản phẩm, danh mục, thương hiệu	PRODUCT	PROD-01..03
2	PRODUCT_MANAGE	Thêm/sửa/ngừng sản phẩm, danh mục, thương hiệu	PRODUCT	PROD-01..03
3	STOCK_IMPORT_VIEW	Xem phiếu nhập kho	INVENTORY	STK-01
4	STOCK_IMPORT_CREATE	Lập phiếu nhập kho theo lô	INVENTORY	STK-01
5	STOCK_VIEW	Tra cứu tồn kho đầy đủ (tồn, cách ly, giá vốn)	INVENTORY	STK-02
6	STOCK_VIEW_AVAILABLE	Tra cứu tồn khả dụng	INVENTORY	STK-02
7	STOCK_EXPIRY_VIEW	Theo dõi hàng cận hạn / hết hạn	INVENTORY	STK-03
8	STOCK_CHECK_VIEW	Xem phiếu kiểm kho	INVENTORY	STK-04
9	STOCK_CHECK_CREATE	Lập và nhập kết quả phiếu kiểm kho	INVENTORY	STK-04
10	STOCK_ADJUST_APPROVE	Duyệt điều chỉnh sau kiểm kho	INVENTORY	STK-05
11	STOCK_DISPOSAL_VIEW	Xem phiếu xuất hủy / tester / trả NCC	INVENTORY	STK-06
12	STOCK_DISPOSAL_CREATE	Lập phiếu xuất hủy / tester / trả NCC	INVENTORY	STK-06
13	STOCK_DISPOSAL_APPROVE	Duyệt phiếu xuất hủy / tester / trả NCC	INVENTORY	STK-07
14	SUPPLIER_VIEW	Tra cứu nhà cung cấp và lịch sử nhập	SUPPLIER	SUPP-02..03
15	SUPPLIER_MANAGE	Thêm/sửa/ngừng nhà cung cấp	SUPPLIER	SUPP-01
16	CUSTOMER_VIEW	Tra cứu và xem hồ sơ khách hàng	CUSTOMER	CUS-01
17	CUSTOMER_EDIT	Thêm/sửa hồ sơ khách hàng	CUSTOMER	CUS-02
18	CUSTOMER_LOCK	Ngừng/kích hoạt hồ sơ khách hàng	CUSTOMER	CUS-02
19	LOYALTY_REDEEM	Dùng điểm thưởng khi thanh toán	CUSTOMER	CUS-04
20	LOYALTY_CONFIG	Cấu hình tích điểm & hạng thẻ	CUSTOMER	CUS-05
21	PROMOTION_VIEW	Tra cứu chương trình khuyến mãi	PROMOTION	PROM-01
22	PROMOTION_MANAGE	Tạo/sửa/tạm dừng khuyến mãi	PROMOTION	PROM-02
23	PROMOTION_APPLY_VOUCHER	Áp dụng voucher khi bán hàng	PROMOTION	PROM-03
24	PROMOTION_REPORT	Xem hiệu quả khuyến mãi	PROMOTION	PROM-04
25	POS_VIEW	Xem ca, đơn hàng, phiếu trả	POS	POS-01..05
26	POS_SHIFT_OPEN	Mở ca làm việc	POS	POS-01
27	POS_CHECKOUT	Lập đơn và thanh toán tại quầy	POS	POS-02, POS-03
28	POS_RETURN	Đổi trả & hoàn tiền	POS	POS-04
29	POS_SHIFT_CLOSE	Kiểm đếm tiền & chốt ca	POS	POS-05
30	POS_SHIFT_HANDOVER_CONFIRM	Xác nhận bàn giao ca	POS	POS-05
31	REPORT_DASHBOARD	Xem dashboard tổng quan	REPORT	REP-01
32	REPORT_DASHBOARD_STOCK	Xem widget kho trên dashboard	REPORT	REP-01
33	REPORT_REVENUE	Báo cáo doanh thu	REPORT	REP-02
34	REPORT_PROFIT	Báo cáo lợi nhuận gộp, giá vốn	REPORT	REP-02
35	REPORT_SALES	Báo cáo bán hàng (mọi ca)	REPORT	REP-03
36	REPORT_SALES_OWN_SHIFT	Báo cáo bán hàng ca của mình	REPORT	REP-03
37	REPORT_STOCK	Báo cáo tồn kho & hạn dùng	REPORT	REP-04
38	REPORT_PURCHASE	Báo cáo nhập hàng	REPORT	REP-05
39	REPORT_CUSTOMER	Báo cáo khách hàng	REPORT	REP-06
40	USER_MANAGE	Quản lý tài khoản nhân viên	AUTH	AUTH-04
41	ROLE_MANAGE	Quản lý vai trò & phân quyền	AUTH	AUTH-05
42	AUDIT_LOG_VIEW	Xem nhật ký hệ thống	SYSTEM	AUTH-06
43	SYSTEM_SETTINGS_MANAGE	Cấu hình hệ thống	SYSTEM	AUTH-07
\.


--
-- Data for Name: POINT_HISTORIES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."POINT_HISTORIES" (point_id, customer_id, order_id, return_id, action_type, points_changed, balance_after, created_at) FROM stdin;
1	1	\N	\N	EARN	420	2401	2024-08-09 12:10:00
2	1	\N	\N	REDEEM	-500	1901	2024-08-09 12:10:00
3	1	\N	\N	EARN	89	1990	2026-11-29 05:22:48.928
4	1	\N	\N	EARN	115	2105	2026-11-29 05:22:48.932
5	1	\N	\N	EARN	345	2450	2026-11-29 05:22:48.936
6	1	3	\N	REDEEM	-500	1950	2026-11-26 07:05:00
7	1	3	\N	EARN	112	2062	2026-11-26 07:05:00
8	2	\N	\N	EARN	210	1180	2026-11-29 05:22:48.949
9	2	1	\N	EARN	129	1309	2026-11-26 03:15:00
10	2	1	1	REVOKE	-55	1254	2026-11-27 09:20:00
11	2	11	\N	EARN	306	1560	2026-11-28 08:10:00
12	3	6	\N	EARN	89	509	2026-11-27 06:20:00
13	4	9	\N	EARN	49	129	2026-11-28 04:30:00
14	4	9	2	REVOKE	-49	80	2026-11-28 05:10:00
15	4	10	\N	EARN	14	94	2026-11-28 05:20:00
16	6	4	\N	EARN	391	701	2026-11-26 07:50:00
17	6	7	\N	EARN	188	889	2026-11-27 09:00:00
\.


--
-- Data for Name: PRODUCTS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PRODUCTS" (product_id, sku, barcode, product_name, category_id, brand_id, unit, volume, skin_type, retail_price, tax_rate, min_stock_alert, description, image_url, packaging_detail, shelf_life_months, expiry_warning_days, shelf_life_value, shelf_life_unit, expiry_warning_value, expiry_warning_unit, is_sellable, status, created_at, updated_at) FROM stdin;
1	SKU-EL-ANR50	887167485488	Serum Phục Hồi Ban Đêm ANR 50ml	1	1	Chai	50ml	ALL_SKIN_TYPES	3550000.00	0.10	10	Chống lão hóa, phục hồi biểu bì chuyên sâu	\N	Vỏ thủy tinh hổ phách	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.203	2026-11-29 05:22:48.203
2	SKU-YSL-RPC196	3614273061245	Son Thỏi Lì YSL Rouge Pur Couture #196	2	2	Thỏi	2.2g	ALL_SKIN_TYPES	1150000.00	0.08	8	Màu Đỏ Cháy lì mịn bền màu 12h	\N	Vỏ vuông mạ vàng	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.217	2026-11-29 05:22:48.217
3	SKU-ANE-UV60	4909978130541	Sữa Chống Nắng Anessa Perfect UV 60ml	3	3	Chai	60ml	OILY	685000.00	0.08	15	Chống trôi nước, kiềm dầu SPF50+ PA++++	\N	Dạng sữa lắc đều	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.226	2026-11-29 05:22:48.226
4	SKU-BIO-H2O500	3401575645851	Nước Tẩy Trang Bioderma Pink 500ml	4	4	Chai	500ml	SENSITIVE	495000.00	0.10	20	Sensibio H2O dành cho da nhạy cảm	\N	Nắp bật hồng	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.235	2026-11-29 05:22:48.235
5	SKU-ROM-JLT06	8809625241032	Son Tint Bóng Rom&nd Juicy #06 Figfig	5	5	Thỏi	5.5g	ALL_SKIN_TYPES	195000.00	0.08	12	Màu quả sung chín mọng MLBB nhẹ nhàng	\N	Đầu cọ vát mềm	24	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.245	2026-11-29 05:22:48.245
6	SKU-LRP-ANT50	3337875797968	Kem Chống Nắng La Roche-Posay Anthelios UVMune 400 50ml	3	6	Tuýp	50ml	SENSITIVE	465000.00	0.10	10	Chống nắng phổ rộng, không gây bết dính	\N	\N	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.255	2026-11-29 05:22:48.255
7	SKU-KIE-MID30	3605971898113	Tinh Chất Kiehl's Midnight Recovery Concentrate 30ml	1	7	Chai	30ml	ALL_SKIN_TYPES	1450000.00	0.10	6	Dầu dưỡng phục hồi ban đêm	\N	\N	30	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.265	2026-11-29 05:22:48.265
8	SKU-CLI-DDML125	020714734205	Sữa Dưỡng Clinique Dramatically Different Moisturizing Lotion 125ml	1	8	Chai	125ml	DRY	780000.00	0.10	5	Dưỡng ẩm cho da khô và da hỗn hợp	\N	\N	36	60	\N	\N	\N	\N	t	ACTIVE	2026-11-29 05:22:48.274	2026-11-29 05:22:48.274
9	SKU-YSL-RPC196-TST	3614273061245T	Son YSL Rouge Pur Couture #196 (Tester hãng)	2	2	Thỏi	2.2g	ALL_SKIN_TYPES	0.00	0.08	0	Hàng tester của hãng để khách dùng thử, không bán	\N	\N	36	60	\N	\N	\N	\N	f	ACTIVE	2026-11-29 05:22:48.283	2026-11-29 05:22:48.283
\.


--
-- Data for Name: PRODUCT_IMAGES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PRODUCT_IMAGES" (image_id, product_id, url, sort_order, created_at) FROM stdin;
\.


--
-- Data for Name: PROMOTIONS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PROMOTIONS" (promotion_id, promotion_name, description, promotion_type, status, voucher_code, customer_id, apply_scope, discount_type, discount_value, max_discount_amount, fixed_price, combo_price, buy_quantity, is_repeatable, min_order_value, min_tier_id, start_at, end_at, daily_start_time, daily_end_time, weekdays, max_quantity, usage_limit, limit_per_customer, created_by, created_at, updated_at) FROM stdin;
1	Son YSL giảm 20%	Giảm 20% son YSL Rouge Pur Couture, tối đa 200.000 đ mỗi dòng.	PRODUCT_DISCOUNT	ACTIVE	\N	\N	PRODUCT	PERCENT	20.00	200000.00	\N	\N	\N	f	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.598
2	Chống nắng giảm 50.000 đ	Mọi sản phẩm danh mục Chống nắng giảm 50.000 đ mỗi sản phẩm.	PRODUCT_DISCOUNT	ACTIVE	\N	\N	CATEGORY	FIXED_AMOUNT	50000.00	\N	\N	\N	\N	f	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.611
3	Giờ vàng đồng giá Bioderma	Đồng giá 399.000 đ trong khung 09:00-21:00 các ngày thứ Hai, Tư, Sáu.	FLASH_PRICE	ACTIVE	\N	\N	\N	\N	\N	\N	399000.00	\N	\N	f	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	09:00:00	21:00:00	1,3,5	100	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.621
4	Mua 2 chống nắng LRP tặng son bóng Romand	\N	BUY_X_GET_Y	ACTIVE	\N	\N	\N	\N	\N	\N	\N	\N	2	t	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.63
5	Combo làm sạch và chống nắng	Bioderma 500ml + Anessa UV 60ml chỉ 1.050.000 đ.	COMBO	ACTIVE	\N	\N	\N	\N	\N	\N	\N	1050000.00	\N	f	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.642
6	Hóa đơn càng lớn giảm càng nhiều	\N	ORDER_TIERED	ACTIVE	\N	\N	\N	\N	\N	\N	\N	\N	\N	f	0.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.654
7	Chào bạn mới WELCOME10	Giảm 10% đơn từ 300.000 đ, tối đa 100.000 đ. Mỗi khách dùng 1 lần, từ hạng Bạc.	VOUCHER	ACTIVE	WELCOME10	\N	\N	PERCENT	10.00	100000.00	\N	\N	\N	f	300000.00	2	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	500	1	2	2026-10-29 02:00:00	2026-11-29 05:22:48.668
8	Voucher giảm 100.000 đ	\N	VOUCHER	ACTIVE	GIAM100	\N	\N	FIXED_AMOUNT	100000.00	\N	\N	\N	\N	f	800000.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	200	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.676
9	Đơn từ 2.000.000 đ tặng son bóng	\N	ORDER_GIFT	ACTIVE	\N	\N	\N	\N	\N	\N	\N	\N	\N	f	2000000.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.683
10	Tạm dừng NEWPROMO01	\N	VOUCHER	PAUSED	NEWPROMO01	\N	\N	FIXED_AMOUNT	50000.00	\N	\N	\N	\N	f	500000.00	\N	2026-10-29 17:00:00	2027-01-28 16:59:00	\N	\N	\N	\N	200	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.691
11	Mừng Black Friday (sắp diễn ra)	\N	PRODUCT_DISCOUNT	ACTIVE	\N	\N	BRAND	PERCENT	30.00	\N	\N	\N	\N	f	0.00	\N	2026-12-12 17:00:00	2026-12-20 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.699
12	Ưu đãi Thu Đông (đã kết thúc)	\N	PRODUCT_DISCOUNT	ACTIVE	\N	\N	ALL	PERCENT	5.00	\N	\N	\N	\N	f	0.00	\N	2026-09-29 17:00:00	2026-11-24 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.713
13	Flash sale tuần sau (nháp)	\N	FLASH_PRICE	DRAFT	\N	\N	\N	\N	\N	\N	169000.00	\N	\N	f	0.00	\N	2026-12-05 17:00:00	2026-12-07 16:59:00	\N	\N	\N	\N	\N	\N	2	2026-10-29 02:00:00	2026-11-29 05:22:48.722
\.


--
-- Data for Name: PROMOTION_BRANDS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PROMOTION_BRANDS" (promotion_id, brand_id) FROM stdin;
11	1
11	7
\.


--
-- Data for Name: PROMOTION_CATEGORIES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PROMOTION_CATEGORIES" (promotion_id, category_id) FROM stdin;
2	3
\.


--
-- Data for Name: PROMOTION_ITEMS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PROMOTION_ITEMS" (promotion_id, product_id, role, quantity) FROM stdin;
1	2	TARGET	1
3	4	TARGET	1
4	6	BUY	1
4	5	GIFT	1
5	4	COMBO_ITEM	1
5	3	COMBO_ITEM	1
9	5	GIFT	1
13	5	TARGET	1
\.


--
-- Data for Name: PROMOTION_STEPS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PROMOTION_STEPS" (step_id, promotion_id, min_order_value, discount_type, discount_value, max_discount_amount) FROM stdin;
1	6	1000000.00	FIXED_AMOUNT	50000.00	\N
2	6	3000000.00	FIXED_AMOUNT	200000.00	\N
3	6	6000000.00	PERCENT	8.00	600000.00
\.


--
-- Data for Name: PURCHASE_ORDERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PURCHASE_ORDERS" (po_id, po_code, supplier_id, supplier_invoice_no, total_amount, status, note, created_by, created_at, confirmed_at) FROM stdin;
1	PN20260513-01	4	HD-NAOS-0412	16790000.00	COMPLETED	\N	4	2026-05-13 02:30:00	2026-05-13 02:30:00
2	PN20260702-01	5	HD-LUXE-7781	70700000.00	COMPLETED	\N	4	2026-07-02 02:30:00	2026-07-02 02:30:00
3	PN20260801-01	1	HD-ELVN-883921	197310000.00	COMPLETED	\N	4	2026-08-01 02:30:00	2026-08-01 02:30:00
4	PN20260930-01	2	HD-AMORE-5521	4780000.00	COMPLETED	\N	4	2026-09-30 02:30:00	2026-09-30 02:30:00
5	PN20261015-01	3	HD-SHI-0098	27000000.00	COMPLETED	\N	4	2026-10-15 02:30:00	2026-10-15 02:30:00
6	PN20261128-01	1	HD-ELVN-884102	45600000.00	DRAFT	Bổ sung hàng cho mùa lễ hội, chờ đối chiếu hóa đơn.	4	2026-11-28 07:05:00	\N
\.


--
-- Data for Name: PURCHASE_ORDER_DETAILS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."PURCHASE_ORDER_DETAILS" (po_detail_id, po_id, product_id, lot_code, mfg_date, exp_date, quantity, unit_cost, line_total, batch_id) FROM stdin;
1	1	4	LOT-BIO-2301	2025-05-18	2026-11-19	8	250000.00	2000000.00	1
2	1	4	LOT-BIO-2482	2026-04-23	2028-02-22	58	255000.00	14790000.00	2
3	2	2	LOT-YSL-2390	2024-12-29	2026-12-11	6	600000.00	3600000.00	3
4	2	2	LOT-YSL-2481	2025-04-08	2027-02-10	28	620000.00	17360000.00	4
5	2	2	LOT-YSL-2482	2025-10-25	2027-09-25	40	640000.00	25600000.00	5
6	2	9	LOT-YSL-TST-9981	2026-05-13	2028-04-12	3	0.00	0.00	6
7	2	6	LOT-LRP-2288	2024-03-04	2026-10-30	12	310000.00	3720000.00	7
8	2	6	LOT-LRP-2504	2026-02-02	2027-12-14	25	320000.00	8000000.00	8
9	2	7	LOT-KIE-2502	2025-10-25	2027-08-06	18	690000.00	12420000.00	9
10	3	1	LOT-EL-2311	2024-12-29	2027-01-06	45	1850000.00	83250000.00	10
11	3	1	LOT-EL-2408	2026-05-13	2028-01-23	60	1880000.00	112800000.00	11
12	3	8	LOT-CLI-2503	2026-08-21	2028-07-21	3	420000.00	1260000.00	12
13	4	5	LOT-ROM-2410	2024-12-29	2026-12-24	20	85000.00	1700000.00	13
14	4	5	LOT-ROM-2503	2026-05-13	2028-01-03	35	88000.00	3080000.00	14
15	5	3	LOT-ANE-2501	2025-07-17	2027-06-17	30	380000.00	11400000.00	15
16	5	3	LOT-ANE-2502	2026-07-02	2028-04-12	40	390000.00	15600000.00	16
17	6	1	LOT-EL-2512	2026-10-30	2028-10-29	24	1900000.00	45600000.00	\N
\.


--
-- Data for Name: REFRESH_TOKENS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."REFRESH_TOKENS" (token_id, user_id, token_hash, session_id, expires_at, revoked_at) FROM stdin;
1	1	eff5a9986f7941608e48f14572f28b27fd917566bd281e69841140726777721c	197f6899-7a0f-4197-b898-1b440f73c18c	2026-12-06 05:48:53.851	\N
2	1	2ccb249a4c0f3577df0db188ff3594aac57c262c7966c7c7ff9c0e4ff3dccac0	23879d84-c425-445b-8541-43d611e50762	2026-12-06 05:49:41.947	\N
3	2	0dfd6eb23681bd5a307ff43700cf1ce0bb2b5b38cd1f82eea6a30e1d061d084a	189dba66-32cc-4a02-a0b9-e8389d85e168	2026-12-06 05:49:42.153	\N
4	3	470d10bef2e33c8966a72a86dfc04568836d3b9613884b8e9f390a7527fcaaa6	901e4afb-fe95-4c2e-a12a-f9ff0712e429	2026-12-06 05:49:42.322	\N
5	4	8dc15ea049ee1df0e9bae1fb8eda36b56572af07f48eeed20cf0d3edd2282fe8	20af6329-a4c7-4222-8194-3dbccd58f0f8	2026-12-06 05:49:42.584	\N
6	5	d73c547f63ed3a3740b6249740751f67f26fc190cb40fae92c540becd6f8d4a9	1eccdc86-0793-44f6-b98b-304e0d576173	2026-12-06 05:49:42.808	\N
7	1	e13a23a5215afcc7ae46262f7bb747c6bab4c159ec333c7f9e7d8f02741d9068	c891fb5e-f2a7-4a3a-a775-ff8a680bd49b	2026-12-06 05:50:08.951	\N
\.


--
-- Data for Name: RETURN_ORDERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."RETURN_ORDERS" (return_id, return_code, original_order_id, shift_id, processed_by, policy_id, return_reason, return_note, total_refund_amount, refund_method, points_revoked, status, approved_by, approved_at, reject_reason, refund_otp_hash, refund_otp_expires_at, refund_otp_attempts, exchange_credit_amount, inventory_restocked_at, customer_spend_reversed_at, created_at) FROM stdin;
1	RET20261127-0001	1	2	3	1	DEFECTIVE	Kem chống nắng bị tách lớp khi mở nắp	562528.00	CASH	55	COMPLETED	\N	\N	\N	\N	\N	0	0.00	\N	\N	2026-11-27 09:20:00
2	RET20261128-0001	9	3	3	1	CHANGE_OF_MIND	Khách đổi sang kem chống nắng	495000.00	EXCHANGE	49	COMPLETED	\N	\N	\N	\N	\N	0	495000.00	\N	\N	2026-11-28 05:10:00
\.


--
-- Data for Name: RETURN_ORDER_DETAILS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."RETURN_ORDER_DETAILS" (return_detail_id, return_id, order_detail_id, batch_id, quantity, line_kind, refund_amount, unit_cost, item_condition) FROM stdin;
1	1	1	15	1	RETURN	562528.00	380000.00	DAMAGED_OR_OPENED
2	2	16	2	1	RETURN	495000.00	255000.00	INTACT
\.


--
-- Data for Name: RETURN_POLICIES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."RETURN_POLICIES" (policy_id, policy_name, max_return_days, is_default, status, refund_otp_threshold) FROM stdin;
1	Tiêu chuẩn 7 ngày	7	t	ACTIVE	500000.00
\.


--
-- Data for Name: RETURN_POLICY_RULES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."RETURN_POLICY_RULES" (rule_id, policy_id, case_code, case_name, return_window_days, use_tier_window, require_sealed, approver_role, refund_method) FROM stdin;
\.


--
-- Data for Name: ROLES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."ROLES" (role_id, role_code, role_name, description, is_system, short_code, badge_note) FROM stdin;
1	ADMIN	Chủ cửa hàng	Toàn quyền quản trị hệ thống	t	AD	Cố định quyền quản trị
2	STORE_MANAGER	Quản lý	Duyệt kiểm kho, duyệt xuất hủy, quản lý khuyến mãi, khách hàng, nhà cung cấp; xác nhận bàn giao ca.	t	SM	Không xem lợi nhuận gộp
3	INVENTORY_STAFF	Nhân viên kho	Nhập kho theo lô, theo dõi cận hạn, lập phiếu kiểm kho và phiếu xuất hủy / tester / trả NCC.	t	IS	Kho & FEFO
4	CASHIER	Thu ngân	Mở/chốt ca, bán hàng, áp voucher, dùng điểm, đổi trả hàng.	t	CS	Bán hàng tại quầy
\.


--
-- Data for Name: ROLE_PERMISSIONS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."ROLE_PERMISSIONS" (role_id, permission_id) FROM stdin;
1	1
1	2
1	3
1	4
1	5
1	7
1	8
1	9
1	10
1	11
1	12
1	13
1	14
1	15
1	16
1	17
1	18
1	19
1	20
1	21
1	22
1	23
1	24
1	25
1	26
1	27
1	28
1	29
1	30
1	31
1	32
1	33
1	34
1	35
1	37
1	38
1	39
1	40
1	41
1	42
1	43
2	1
2	2
2	3
2	5
2	7
2	8
2	10
2	11
2	13
2	14
2	15
2	16
2	17
2	18
2	19
2	20
2	21
2	22
2	23
2	24
2	25
2	30
2	31
2	32
2	33
2	35
2	37
2	38
2	39
2	43
3	1
3	2
3	3
3	4
3	5
3	7
3	8
3	9
3	11
3	12
3	14
3	32
3	37
4	1
4	6
4	16
4	17
4	19
4	21
4	23
4	25
4	26
4	27
4	28
4	29
4	36
\.


--
-- Data for Name: STOCK_MOVEMENTS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."STOCK_MOVEMENTS" (movement_id, batch_id, reference_type, reference_id, quantity_change, balance_after, reason, created_by, created_at) FROM stdin;
1	1	PURCHASE	1	8	8	Nhập kho theo phiếu PN20260513-01	4	2026-05-13 02:30:00
2	2	PURCHASE	1	58	58	Nhập kho theo phiếu PN20260513-01	4	2026-05-13 02:30:00
3	3	PURCHASE	2	6	6	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
4	4	PURCHASE	2	28	28	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
5	5	PURCHASE	2	40	40	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
6	6	PURCHASE	2	3	3	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
7	7	PURCHASE	2	12	12	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
8	8	PURCHASE	2	25	25	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
9	9	PURCHASE	2	18	18	Nhập kho theo phiếu PN20260702-01	4	2026-07-02 02:30:00
10	10	PURCHASE	3	45	45	Nhập kho theo phiếu PN20260801-01	4	2026-08-01 02:30:00
11	11	PURCHASE	3	60	60	Nhập kho theo phiếu PN20260801-01	4	2026-08-01 02:30:00
12	12	PURCHASE	3	3	3	Nhập kho theo phiếu PN20260801-01	4	2026-08-01 02:30:00
13	13	PURCHASE	4	20	20	Nhập kho theo phiếu PN20260930-01	4	2026-09-30 02:30:00
14	14	PURCHASE	4	35	35	Nhập kho theo phiếu PN20260930-01	4	2026-09-30 02:30:00
15	15	PURCHASE	5	30	30	Nhập kho theo phiếu PN20261015-01	4	2026-10-15 02:30:00
16	16	PURCHASE	5	40	40	Nhập kho theo phiếu PN20261015-01	4	2026-10-15 02:30:00
17	15	CHECK_ADJUST	1	-1	29	Điều chỉnh theo phiếu kiểm kho: thiếu 1 chai	4	2026-11-19 09:00:00
18	13	TESTER	1	-2	18	DISP20261114-01: đưa ra quầy làm tester	2	2026-11-14 08:00:00
19	15	SALE	1	-2	27	Bán hàng HD20261126-0001	3	2026-11-26 03:15:00
20	13	SALE	1	-1	17	Bán hàng HD20261126-0001	3	2026-11-26 03:15:00
21	3	SALE	2	-1	5	Bán hàng HD20261126-0002	3	2026-11-26 04:40:00
22	2	SALE	2	-1	57	Bán hàng HD20261126-0002	3	2026-11-26 04:40:00
23	9	SALE	3	-1	17	Bán hàng HD20261126-0003	3	2026-11-26 07:05:00
24	10	SALE	4	-1	44	Bán hàng HD20261126-0004	3	2026-11-26 07:50:00
25	12	SALE	4	-1	2	Bán hàng HD20261126-0004	3	2026-11-26 07:50:00
26	13	SALE	4	-1	16	Bán hàng HD20261126-0004 (quà tặng)	3	2026-11-26 07:50:00
27	8	SALE	5	-2	23	Bán hàng HD20261127-0001	3	2026-11-27 02:50:00
28	13	SALE	5	-1	15	Bán hàng HD20261127-0001 (quà tặng)	3	2026-11-27 02:50:00
29	2	SALE	6	-1	56	Bán hàng HD20261127-0002	3	2026-11-27 06:20:00
30	15	SALE	6	-1	26	Bán hàng HD20261127-0002	3	2026-11-27 06:20:00
31	3	SALE	7	-2	3	Bán hàng HD20261127-0003	3	2026-11-27 09:00:00
32	15	RETURN	1	1	27	Nhận hàng trả RET20261127-0001	3	2026-11-27 09:20:00
33	3	SALE	8	-1	2	Bán hàng HD20261128-0001	3	2026-11-28 03:00:00
34	13	SALE	8	-3	12	Bán hàng HD20261128-0001	3	2026-11-28 03:00:00
35	2	SALE	9	-1	55	Bán hàng HD20261128-0002	3	2026-11-28 04:30:00
36	2	RETURN	2	1	56	Nhận hàng trả RET20261128-0001	3	2026-11-28 05:10:00
37	15	SALE	10	-1	26	Bán hàng HD20261128-0003	3	2026-11-28 05:20:00
38	10	SALE	11	-1	43	Bán hàng HD20261128-0004	3	2026-11-28 08:10:00
39	13	SALE	11	-1	11	Bán hàng HD20261128-0004 (quà tặng)	3	2026-11-28 08:10:00
\.


--
-- Data for Name: SUPPLIERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SUPPLIERS" (supplier_id, supplier_code, supplier_name, tax_code, phone_number, email, address, contact_person, note, status, created_at, updated_at) FROM stdin;
1	NCC001	Công ty TNHH Estée Lauder Việt Nam	0302839210	0908124556	dathang@esteelauder.vn	Tầng 12, Bitexco Financial Tower, 2 Hải Triều, Quận 1, TP. Hồ Chí Minh	Lê Hoàng Yến	Chiết khấu 5% cho đơn từ 100 triệu đồng, giao trong 3 ngày làm việc.	ACTIVE	2025-10-25 04:40:00	2026-11-29 05:22:48.322
2	NCC002	Amorepacific Vietnam Corporation	0309941235	0912876543	order@amorepacific.vn	25 Lê Duẩn, Quận 1, TP. Hồ Chí Minh	Phạm Quang Minh	Thanh toán khi nhận hàng, không áp chiết khấu.	ACTIVE	2025-11-14 04:40:00	2026-11-29 05:22:48.33
3	NCC003	Shiseido Cosmetics Vietnam LLC	0305112288	0934456789	sales@shiseido.vn	8 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh	Đỗ Thu Trang	\N	ACTIVE	2025-12-14 04:40:00	2026-11-29 05:22:48.335
4	NCC004	NAOS Vietnam (Bioderma & Institut Esthederm)	0313818844	0934998221	vn@naos.com	90 Pasteur, Quận 3, TP. Hồ Chí Minh	Vũ An An	Đổi hàng lỗi trong 30 ngày kể từ ngày nhận.	ACTIVE	2026-02-02 04:40:00	2026-11-29 05:22:48.34
5	NCC005	Công ty CP L'Oréal Vietnam Luxe Division	0384992118	0903881229	luxe@loreal.vn	14 Đồng Khởi, Quận 1, TP. Hồ Chí Minh	Trịnh Anh Tuấn	Tạm ngừng nhập từ quý này do thay đổi chính sách phân phối.	INACTIVE	2026-02-22 04:40:00	2026-11-29 05:22:48.345
\.


--
-- Data for Name: SYSTEM_SETTINGS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."SYSTEM_SETTINGS" (setting_key, setting_value, description, updated_by, updated_at) FROM stdin;
POINT_EARN_AMOUNT	10000	Số tiền (đ) khách trả để được 1 điểm	\N	2026-11-29 05:22:48.156
POINT_REDEEM_VALUE	100	Giá trị 1 điểm khi đổi (đ)	\N	2026-11-29 05:22:48.156
POINT_MAX_REDEEM_PERCENT	50	Tối đa % giá trị đơn được trừ bằng điểm	\N	2026-11-29 05:22:48.156
STORE_NAME	Lumina Beauty	Tên cửa hàng in trên hóa đơn	\N	2026-11-29 05:22:48.156
STORE_ADDRESS	124 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM	Địa chỉ in trên hóa đơn	\N	2026-11-29 05:22:48.156
STORE_PHONE	028 3822 0000	Số điện thoại in trên hóa đơn	\N	2026-11-29 05:22:48.156
\.


--
-- Data for Name: TRANSFER_NOTES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TRANSFER_NOTES" (transfer_note_id, transfer_code, direction, status, note, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: TRANSFER_NOTE_ITEMS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."TRANSFER_NOTE_ITEMS" (transfer_note_item_id, transfer_note_id, product_id, batch_id, quantity) FROM stdin;
\.


--
-- Data for Name: USERS; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."USERS" (user_id, employee_code, username, email, password_hash, full_name, phone_number, status, failed_login_count, locked_until, must_change_password, last_login_at, job_title, lock_reason, locked_at, created_at, updated_at) FROM stdin;
6	NV0006	trang.bui	trang.bui@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Bùi Thu Trang	0977112334	LOCKED	0	\N	f	\N	Thu ngân điểm bán	Tạm khóa (Nghỉ thai sản)	2026-11-29 05:22:48.145	2026-11-29 05:22:48.147	2026-11-29 05:22:48.147
2	NV0002	manager01	mai.tran@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Trần Lê Ngọc Mai	0908123456	ACTIVE	0	\N	f	2026-11-29 05:49:42.059	Quản lý cửa hàng Flagship	\N	\N	2026-11-29 05:22:48.111	2026-11-29 05:49:42.15
3	NV0003	cashier01	namy@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Nguyễn Thu Hà	0912345678	ACTIVE	0	\N	f	2026-11-29 05:49:42.206	Nhân sự vận hành điểm bán	\N	\N	2026-11-29 05:22:48.121	2026-11-29 05:49:42.314
4	NV0004	inventory01	an.levu@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Lê Vũ Hoàng An	0938776211	ACTIVE	0	\N	f	2026-11-29 05:49:42.475	Chuyên viên kiểm soát lô & FEFO	\N	\N	2026-11-29 05:22:48.13	2026-11-29 05:49:42.571
5	NV0005	newstaff	ngoc.pham@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Phạm Bảo Ngọc	0966554433	ACTIVE	0	\N	t	2026-11-29 05:49:42.705	Thu ngân mới (chưa đổi mật khẩu)	\N	\N	2026-11-29 05:22:48.139	2026-11-29 05:49:42.804
1	NV0001	admin	khang.dang@lumina.vn	$2b$10$379yd5MDXpu437aHcgnp4uQCMPau4omktZ6lXfzwYj7xfHm3gzo4u	Đặng Quốc Khang	0903999888	ACTIVE	0	\N	f	2026-11-29 05:50:08.83	Quản trị viên hệ thống cấp cao	\N	\N	2026-11-29 05:22:48.094	2026-11-29 05:50:08.948
\.


--
-- Data for Name: USER_ROLES; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."USER_ROLES" (user_id, role_id) FROM stdin;
1	1
2	2
3	4
4	3
5	4
6	4
\.


--
-- Name: AUDIT_LOGS_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."AUDIT_LOGS_log_id_seq"', 24, true);


--
-- Name: BATCHES_batch_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."BATCHES_batch_id_seq"', 17, false);


--
-- Name: BRANDS_brand_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."BRANDS_brand_id_seq"', 9, false);


--
-- Name: CASHIER_SHIFTS_shift_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CASHIER_SHIFTS_shift_id_seq"', 5, false);


--
-- Name: CASH_MOVEMENTS_cash_movement_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CASH_MOVEMENTS_cash_movement_id_seq"', 1, false);


--
-- Name: CATEGORIES_category_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CATEGORIES_category_id_seq"', 9, false);


--
-- Name: CUSTOMERS_customer_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CUSTOMERS_customer_id_seq"', 7, false);


--
-- Name: CUSTOMER_TIERS_tier_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CUSTOMER_TIERS_tier_id_seq"', 5, false);


--
-- Name: DISPLAY_STOCK_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."DISPLAY_STOCK_id_seq"', 1, false);


--
-- Name: DISPOSAL_DETAILS_disposal_detail_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."DISPOSAL_DETAILS_disposal_detail_id_seq"', 3, false);


--
-- Name: DISPOSAL_REQUESTS_disposal_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."DISPOSAL_REQUESTS_disposal_id_seq"', 3, false);


--
-- Name: INVENTORY_CHECKS_check_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."INVENTORY_CHECKS_check_id_seq"', 5, false);


--
-- Name: INVENTORY_CHECK_DETAILS_check_detail_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."INVENTORY_CHECK_DETAILS_check_detail_id_seq"', 5, false);


--
-- Name: ORDERS_order_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."ORDERS_order_id_seq"', 13, false);


--
-- Name: ORDER_DETAILS_order_detail_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."ORDER_DETAILS_order_detail_id_seq"', 20, false);


--
-- Name: PERMISSIONS_permission_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PERMISSIONS_permission_id_seq"', 44, false);


--
-- Name: POINT_HISTORIES_point_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."POINT_HISTORIES_point_id_seq"', 18, false);


--
-- Name: PRODUCTS_product_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PRODUCTS_product_id_seq"', 10, false);


--
-- Name: PRODUCT_IMAGES_image_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PRODUCT_IMAGES_image_id_seq"', 1, false);


--
-- Name: PROMOTIONS_promotion_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PROMOTIONS_promotion_id_seq"', 14, false);


--
-- Name: PROMOTION_STEPS_step_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PROMOTION_STEPS_step_id_seq"', 4, false);


--
-- Name: PURCHASE_ORDERS_po_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PURCHASE_ORDERS_po_id_seq"', 7, false);


--
-- Name: PURCHASE_ORDER_DETAILS_po_detail_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."PURCHASE_ORDER_DETAILS_po_detail_id_seq"', 18, false);


--
-- Name: REFRESH_TOKENS_token_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."REFRESH_TOKENS_token_id_seq"', 7, true);


--
-- Name: RETURN_ORDERS_return_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."RETURN_ORDERS_return_id_seq"', 3, false);


--
-- Name: RETURN_ORDER_DETAILS_return_detail_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."RETURN_ORDER_DETAILS_return_detail_id_seq"', 3, false);


--
-- Name: RETURN_POLICIES_policy_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."RETURN_POLICIES_policy_id_seq"', 2, false);


--
-- Name: RETURN_POLICY_RULES_rule_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."RETURN_POLICY_RULES_rule_id_seq"', 1, false);


--
-- Name: ROLES_role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."ROLES_role_id_seq"', 5, false);


--
-- Name: STOCK_MOVEMENTS_movement_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."STOCK_MOVEMENTS_movement_id_seq"', 40, false);


--
-- Name: SUPPLIERS_supplier_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."SUPPLIERS_supplier_id_seq"', 6, false);


--
-- Name: TRANSFER_NOTES_transfer_note_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."TRANSFER_NOTES_transfer_note_id_seq"', 1, false);


--
-- Name: TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."TRANSFER_NOTE_ITEMS_transfer_note_item_id_seq"', 1, false);


--
-- Name: USERS_user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."USERS_user_id_seq"', 7, false);


--
-- Name: AUDIT_LOGS AUDIT_LOGS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AUDIT_LOGS"
    ADD CONSTRAINT "AUDIT_LOGS_pkey" PRIMARY KEY (log_id);


--
-- Name: BATCHES BATCHES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BATCHES"
    ADD CONSTRAINT "BATCHES_pkey" PRIMARY KEY (batch_id);


--
-- Name: BRANDS BRANDS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BRANDS"
    ADD CONSTRAINT "BRANDS_pkey" PRIMARY KEY (brand_id);


--
-- Name: CASHIER_SHIFTS CASHIER_SHIFTS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASHIER_SHIFTS"
    ADD CONSTRAINT "CASHIER_SHIFTS_pkey" PRIMARY KEY (shift_id);


--
-- Name: CASH_MOVEMENTS CASH_MOVEMENTS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASH_MOVEMENTS"
    ADD CONSTRAINT "CASH_MOVEMENTS_pkey" PRIMARY KEY (cash_movement_id);


--
-- Name: CATEGORIES CATEGORIES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CATEGORIES"
    ADD CONSTRAINT "CATEGORIES_pkey" PRIMARY KEY (category_id);


--
-- Name: CUSTOMERS CUSTOMERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CUSTOMERS"
    ADD CONSTRAINT "CUSTOMERS_pkey" PRIMARY KEY (customer_id);


--
-- Name: CUSTOMER_TIERS CUSTOMER_TIERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CUSTOMER_TIERS"
    ADD CONSTRAINT "CUSTOMER_TIERS_pkey" PRIMARY KEY (tier_id);


--
-- Name: DISPLAY_STOCK DISPLAY_STOCK_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPLAY_STOCK"
    ADD CONSTRAINT "DISPLAY_STOCK_pkey" PRIMARY KEY (id);


--
-- Name: DISPOSAL_DETAILS DISPOSAL_DETAILS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_DETAILS"
    ADD CONSTRAINT "DISPOSAL_DETAILS_pkey" PRIMARY KEY (disposal_detail_id);


--
-- Name: DISPOSAL_REQUESTS DISPOSAL_REQUESTS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_REQUESTS"
    ADD CONSTRAINT "DISPOSAL_REQUESTS_pkey" PRIMARY KEY (disposal_id);


--
-- Name: IDEMPOTENCY_KEYS IDEMPOTENCY_KEYS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."IDEMPOTENCY_KEYS"
    ADD CONSTRAINT "IDEMPOTENCY_KEYS_pkey" PRIMARY KEY (key);


--
-- Name: INVENTORY_CHECKS INVENTORY_CHECKS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECKS"
    ADD CONSTRAINT "INVENTORY_CHECKS_pkey" PRIMARY KEY (check_id);


--
-- Name: INVENTORY_CHECK_DETAILS INVENTORY_CHECK_DETAILS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECK_DETAILS"
    ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_pkey" PRIMARY KEY (check_detail_id);


--
-- Name: ORDERS ORDERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_pkey" PRIMARY KEY (order_id);


--
-- Name: ORDER_DETAILS ORDER_DETAILS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS"
    ADD CONSTRAINT "ORDER_DETAILS_pkey" PRIMARY KEY (order_detail_id);


--
-- Name: PERMISSIONS PERMISSIONS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PERMISSIONS"
    ADD CONSTRAINT "PERMISSIONS_pkey" PRIMARY KEY (permission_id);


--
-- Name: POINT_HISTORIES POINT_HISTORIES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."POINT_HISTORIES"
    ADD CONSTRAINT "POINT_HISTORIES_pkey" PRIMARY KEY (point_id);


--
-- Name: PRODUCTS PRODUCTS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCTS"
    ADD CONSTRAINT "PRODUCTS_pkey" PRIMARY KEY (product_id);


--
-- Name: PRODUCT_IMAGES PRODUCT_IMAGES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCT_IMAGES"
    ADD CONSTRAINT "PRODUCT_IMAGES_pkey" PRIMARY KEY (image_id);


--
-- Name: PROMOTIONS PROMOTIONS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTIONS"
    ADD CONSTRAINT "PROMOTIONS_pkey" PRIMARY KEY (promotion_id);


--
-- Name: PROMOTION_BRANDS PROMOTION_BRANDS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_BRANDS"
    ADD CONSTRAINT "PROMOTION_BRANDS_pkey" PRIMARY KEY (promotion_id, brand_id);


--
-- Name: PROMOTION_CATEGORIES PROMOTION_CATEGORIES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_CATEGORIES"
    ADD CONSTRAINT "PROMOTION_CATEGORIES_pkey" PRIMARY KEY (promotion_id, category_id);


--
-- Name: PROMOTION_ITEMS PROMOTION_ITEMS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_ITEMS"
    ADD CONSTRAINT "PROMOTION_ITEMS_pkey" PRIMARY KEY (promotion_id, product_id, role);


--
-- Name: PROMOTION_STEPS PROMOTION_STEPS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_STEPS"
    ADD CONSTRAINT "PROMOTION_STEPS_pkey" PRIMARY KEY (step_id);


--
-- Name: PURCHASE_ORDERS PURCHASE_ORDERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDERS"
    ADD CONSTRAINT "PURCHASE_ORDERS_pkey" PRIMARY KEY (po_id);


--
-- Name: PURCHASE_ORDER_DETAILS PURCHASE_ORDER_DETAILS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDER_DETAILS"
    ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_pkey" PRIMARY KEY (po_detail_id);


--
-- Name: REFRESH_TOKENS REFRESH_TOKENS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."REFRESH_TOKENS"
    ADD CONSTRAINT "REFRESH_TOKENS_pkey" PRIMARY KEY (token_id);


--
-- Name: RETURN_ORDERS RETURN_ORDERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_pkey" PRIMARY KEY (return_id);


--
-- Name: RETURN_ORDER_DETAILS RETURN_ORDER_DETAILS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDER_DETAILS"
    ADD CONSTRAINT "RETURN_ORDER_DETAILS_pkey" PRIMARY KEY (return_detail_id);


--
-- Name: RETURN_POLICIES RETURN_POLICIES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_POLICIES"
    ADD CONSTRAINT "RETURN_POLICIES_pkey" PRIMARY KEY (policy_id);


--
-- Name: RETURN_POLICY_RULES RETURN_POLICY_RULES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_POLICY_RULES"
    ADD CONSTRAINT "RETURN_POLICY_RULES_pkey" PRIMARY KEY (rule_id);


--
-- Name: ROLES ROLES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ROLES"
    ADD CONSTRAINT "ROLES_pkey" PRIMARY KEY (role_id);


--
-- Name: ROLE_PERMISSIONS ROLE_PERMISSIONS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ROLE_PERMISSIONS"
    ADD CONSTRAINT "ROLE_PERMISSIONS_pkey" PRIMARY KEY (role_id, permission_id);


--
-- Name: STOCK_MOVEMENTS STOCK_MOVEMENTS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."STOCK_MOVEMENTS"
    ADD CONSTRAINT "STOCK_MOVEMENTS_pkey" PRIMARY KEY (movement_id);


--
-- Name: SUPPLIERS SUPPLIERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SUPPLIERS"
    ADD CONSTRAINT "SUPPLIERS_pkey" PRIMARY KEY (supplier_id);


--
-- Name: SYSTEM_SETTINGS SYSTEM_SETTINGS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SYSTEM_SETTINGS"
    ADD CONSTRAINT "SYSTEM_SETTINGS_pkey" PRIMARY KEY (setting_key);


--
-- Name: TRANSFER_NOTES TRANSFER_NOTES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTES"
    ADD CONSTRAINT "TRANSFER_NOTES_pkey" PRIMARY KEY (transfer_note_id);


--
-- Name: TRANSFER_NOTE_ITEMS TRANSFER_NOTE_ITEMS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTE_ITEMS"
    ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_pkey" PRIMARY KEY (transfer_note_item_id);


--
-- Name: USERS USERS_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."USERS"
    ADD CONSTRAINT "USERS_pkey" PRIMARY KEY (user_id);


--
-- Name: USER_ROLES USER_ROLES_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."USER_ROLES"
    ADD CONSTRAINT "USER_ROLES_pkey" PRIMARY KEY (user_id, role_id);


--
-- Name: AUDIT_LOGS_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AUDIT_LOGS_created_at_idx" ON public."AUDIT_LOGS" USING btree (created_at);


--
-- Name: AUDIT_LOGS_entity_type_entity_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AUDIT_LOGS_entity_type_entity_id_idx" ON public."AUDIT_LOGS" USING btree (entity_type, entity_id);


--
-- Name: BATCHES_product_id_exp_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "BATCHES_product_id_exp_date_idx" ON public."BATCHES" USING btree (product_id, exp_date);


--
-- Name: BATCHES_product_id_lot_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "BATCHES_product_id_lot_code_key" ON public."BATCHES" USING btree (product_id, lot_code);


--
-- Name: BRANDS_brand_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "BRANDS_brand_code_key" ON public."BRANDS" USING btree (brand_code);


--
-- Name: CASHIER_SHIFTS_shift_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CASHIER_SHIFTS_shift_code_key" ON public."CASHIER_SHIFTS" USING btree (shift_code);


--
-- Name: CASH_MOVEMENTS_return_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CASH_MOVEMENTS_return_id_key" ON public."CASH_MOVEMENTS" USING btree (return_id);


--
-- Name: CASH_MOVEMENTS_shift_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CASH_MOVEMENTS_shift_id_created_at_idx" ON public."CASH_MOVEMENTS" USING btree (shift_id, created_at);


--
-- Name: CATEGORIES_category_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CATEGORIES_category_code_key" ON public."CATEGORIES" USING btree (category_code);


--
-- Name: CUSTOMERS_customer_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CUSTOMERS_customer_code_key" ON public."CUSTOMERS" USING btree (customer_code);


--
-- Name: CUSTOMERS_phone_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CUSTOMERS_phone_number_key" ON public."CUSTOMERS" USING btree (phone_number);


--
-- Name: CUSTOMER_TIERS_min_spend_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CUSTOMER_TIERS_min_spend_key" ON public."CUSTOMER_TIERS" USING btree (min_spend);


--
-- Name: CUSTOMER_TIERS_tier_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CUSTOMER_TIERS_tier_code_key" ON public."CUSTOMER_TIERS" USING btree (tier_code);


--
-- Name: CUSTOMER_TIERS_tier_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "CUSTOMER_TIERS_tier_name_key" ON public."CUSTOMER_TIERS" USING btree (tier_name);


--
-- Name: DISPLAY_STOCK_batch_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "DISPLAY_STOCK_batch_id_key" ON public."DISPLAY_STOCK" USING btree (batch_id);


--
-- Name: DISPOSAL_REQUESTS_disposal_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "DISPOSAL_REQUESTS_disposal_code_key" ON public."DISPOSAL_REQUESTS" USING btree (disposal_code);


--
-- Name: INVENTORY_CHECKS_check_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "INVENTORY_CHECKS_check_code_key" ON public."INVENTORY_CHECKS" USING btree (check_code);


--
-- Name: INVENTORY_CHECK_DETAILS_check_id_batch_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "INVENTORY_CHECK_DETAILS_check_id_batch_id_key" ON public."INVENTORY_CHECK_DETAILS" USING btree (check_id, batch_id);


--
-- Name: ORDERS_order_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "ORDERS_order_code_key" ON public."ORDERS" USING btree (order_code);


--
-- Name: ORDERS_order_promotion_id_customer_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ORDERS_order_promotion_id_customer_id_idx" ON public."ORDERS" USING btree (order_promotion_id, customer_id);


--
-- Name: ORDERS_shift_id_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ORDERS_shift_id_status_idx" ON public."ORDERS" USING btree (shift_id, status);


--
-- Name: ORDERS_status_completed_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ORDERS_status_completed_at_idx" ON public."ORDERS" USING btree (status, completed_at);


--
-- Name: ORDER_DETAILS_line_promotion_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ORDER_DETAILS_line_promotion_id_idx" ON public."ORDER_DETAILS" USING btree (line_promotion_id);


--
-- Name: PERMISSIONS_permission_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PERMISSIONS_permission_code_key" ON public."PERMISSIONS" USING btree (permission_code);


--
-- Name: POINT_HISTORIES_customer_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "POINT_HISTORIES_customer_id_created_at_idx" ON public."POINT_HISTORIES" USING btree (customer_id, created_at);


--
-- Name: PRODUCTS_barcode_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PRODUCTS_barcode_key" ON public."PRODUCTS" USING btree (barcode);


--
-- Name: PRODUCTS_sku_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PRODUCTS_sku_key" ON public."PRODUCTS" USING btree (sku);


--
-- Name: PRODUCT_IMAGES_product_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "PRODUCT_IMAGES_product_id_idx" ON public."PRODUCT_IMAGES" USING btree (product_id);


--
-- Name: PROMOTIONS_voucher_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PROMOTIONS_voucher_code_key" ON public."PROMOTIONS" USING btree (voucher_code);


--
-- Name: PROMOTION_STEPS_promotion_id_min_order_value_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PROMOTION_STEPS_promotion_id_min_order_value_key" ON public."PROMOTION_STEPS" USING btree (promotion_id, min_order_value);


--
-- Name: PURCHASE_ORDERS_po_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "PURCHASE_ORDERS_po_code_key" ON public."PURCHASE_ORDERS" USING btree (po_code);


--
-- Name: REFRESH_TOKENS_session_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "REFRESH_TOKENS_session_id_idx" ON public."REFRESH_TOKENS" USING btree (session_id);


--
-- Name: REFRESH_TOKENS_token_hash_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "REFRESH_TOKENS_token_hash_key" ON public."REFRESH_TOKENS" USING btree (token_hash);


--
-- Name: RETURN_ORDERS_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "RETURN_ORDERS_created_at_idx" ON public."RETURN_ORDERS" USING btree (created_at);


--
-- Name: RETURN_ORDERS_return_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "RETURN_ORDERS_return_code_key" ON public."RETURN_ORDERS" USING btree (return_code);


--
-- Name: RETURN_POLICY_RULES_policy_id_case_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "RETURN_POLICY_RULES_policy_id_case_code_key" ON public."RETURN_POLICY_RULES" USING btree (policy_id, case_code);


--
-- Name: ROLES_role_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "ROLES_role_code_key" ON public."ROLES" USING btree (role_code);


--
-- Name: STOCK_MOVEMENTS_batch_id_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "STOCK_MOVEMENTS_batch_id_created_at_idx" ON public."STOCK_MOVEMENTS" USING btree (batch_id, created_at);


--
-- Name: STOCK_MOVEMENTS_reference_type_reference_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "STOCK_MOVEMENTS_reference_type_reference_id_idx" ON public."STOCK_MOVEMENTS" USING btree (reference_type, reference_id);


--
-- Name: SUPPLIERS_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SUPPLIERS_email_key" ON public."SUPPLIERS" USING btree (email);


--
-- Name: SUPPLIERS_phone_number_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SUPPLIERS_phone_number_key" ON public."SUPPLIERS" USING btree (phone_number);


--
-- Name: SUPPLIERS_supplier_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SUPPLIERS_supplier_code_key" ON public."SUPPLIERS" USING btree (supplier_code);


--
-- Name: SUPPLIERS_tax_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "SUPPLIERS_tax_code_key" ON public."SUPPLIERS" USING btree (tax_code);


--
-- Name: TRANSFER_NOTES_transfer_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "TRANSFER_NOTES_transfer_code_key" ON public."TRANSFER_NOTES" USING btree (transfer_code);


--
-- Name: TRANSFER_NOTE_ITEMS_transfer_note_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "TRANSFER_NOTE_ITEMS_transfer_note_id_idx" ON public."TRANSFER_NOTE_ITEMS" USING btree (transfer_note_id);


--
-- Name: USERS_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "USERS_email_key" ON public."USERS" USING btree (email);


--
-- Name: USERS_employee_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "USERS_employee_code_key" ON public."USERS" USING btree (employee_code);


--
-- Name: USERS_username_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "USERS_username_key" ON public."USERS" USING btree (username);


--
-- Name: AUDIT_LOGS AUDIT_LOGS_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AUDIT_LOGS"
    ADD CONSTRAINT "AUDIT_LOGS_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: BATCHES BATCHES_locked_by_check_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BATCHES"
    ADD CONSTRAINT "BATCHES_locked_by_check_id_fkey" FOREIGN KEY (locked_by_check_id) REFERENCES public."INVENTORY_CHECKS"(check_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: BATCHES BATCHES_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BATCHES"
    ADD CONSTRAINT "BATCHES_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CASHIER_SHIFTS CASHIER_SHIFTS_cashier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASHIER_SHIFTS"
    ADD CONSTRAINT "CASHIER_SHIFTS_cashier_id_fkey" FOREIGN KEY (cashier_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CASHIER_SHIFTS CASHIER_SHIFTS_closed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASHIER_SHIFTS"
    ADD CONSTRAINT "CASHIER_SHIFTS_closed_by_fkey" FOREIGN KEY (closed_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CASHIER_SHIFTS CASHIER_SHIFTS_handover_confirmed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASHIER_SHIFTS"
    ADD CONSTRAINT "CASHIER_SHIFTS_handover_confirmed_by_fkey" FOREIGN KEY (handover_confirmed_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CASH_MOVEMENTS CASH_MOVEMENTS_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASH_MOVEMENTS"
    ADD CONSTRAINT "CASH_MOVEMENTS_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CASH_MOVEMENTS CASH_MOVEMENTS_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASH_MOVEMENTS"
    ADD CONSTRAINT "CASH_MOVEMENTS_return_id_fkey" FOREIGN KEY (return_id) REFERENCES public."RETURN_ORDERS"(return_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CASH_MOVEMENTS CASH_MOVEMENTS_shift_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CASH_MOVEMENTS"
    ADD CONSTRAINT "CASH_MOVEMENTS_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES public."CASHIER_SHIFTS"(shift_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CUSTOMERS CUSTOMERS_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CUSTOMERS"
    ADD CONSTRAINT "CUSTOMERS_tier_id_fkey" FOREIGN KEY (tier_id) REFERENCES public."CUSTOMER_TIERS"(tier_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: DISPLAY_STOCK DISPLAY_STOCK_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPLAY_STOCK"
    ADD CONSTRAINT "DISPLAY_STOCK_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: DISPOSAL_DETAILS DISPOSAL_DETAILS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_DETAILS"
    ADD CONSTRAINT "DISPOSAL_DETAILS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: DISPOSAL_DETAILS DISPOSAL_DETAILS_disposal_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_DETAILS"
    ADD CONSTRAINT "DISPOSAL_DETAILS_disposal_id_fkey" FOREIGN KEY (disposal_id) REFERENCES public."DISPOSAL_REQUESTS"(disposal_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: DISPOSAL_REQUESTS DISPOSAL_REQUESTS_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_REQUESTS"
    ADD CONSTRAINT "DISPOSAL_REQUESTS_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: DISPOSAL_REQUESTS DISPOSAL_REQUESTS_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."DISPOSAL_REQUESTS"
    ADD CONSTRAINT "DISPOSAL_REQUESTS_requested_by_fkey" FOREIGN KEY (requested_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: INVENTORY_CHECKS INVENTORY_CHECKS_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECKS"
    ADD CONSTRAINT "INVENTORY_CHECKS_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: INVENTORY_CHECKS INVENTORY_CHECKS_assigned_to_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECKS"
    ADD CONSTRAINT "INVENTORY_CHECKS_assigned_to_id_fkey" FOREIGN KEY (assigned_to_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: INVENTORY_CHECKS INVENTORY_CHECKS_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECKS"
    ADD CONSTRAINT "INVENTORY_CHECKS_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: INVENTORY_CHECK_DETAILS INVENTORY_CHECK_DETAILS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECK_DETAILS"
    ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: INVENTORY_CHECK_DETAILS INVENTORY_CHECK_DETAILS_check_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECK_DETAILS"
    ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_check_id_fkey" FOREIGN KEY (check_id) REFERENCES public."INVENTORY_CHECKS"(check_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: INVENTORY_CHECK_DETAILS INVENTORY_CHECK_DETAILS_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."INVENTORY_CHECK_DETAILS"
    ADD CONSTRAINT "INVENTORY_CHECK_DETAILS_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ORDERS ORDERS_cashier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_cashier_id_fkey" FOREIGN KEY (cashier_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ORDERS ORDERS_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public."CUSTOMERS"(customer_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ORDERS ORDERS_exchange_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_exchange_return_id_fkey" FOREIGN KEY (exchange_return_id) REFERENCES public."RETURN_ORDERS"(return_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ORDERS ORDERS_order_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_order_promotion_id_fkey" FOREIGN KEY (order_promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ORDERS ORDERS_policy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES public."RETURN_POLICIES"(policy_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ORDERS ORDERS_shift_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDERS"
    ADD CONSTRAINT "ORDERS_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES public."CASHIER_SHIFTS"(shift_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ORDER_DETAILS ORDER_DETAILS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS"
    ADD CONSTRAINT "ORDER_DETAILS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ORDER_DETAILS ORDER_DETAILS_line_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS"
    ADD CONSTRAINT "ORDER_DETAILS_line_promotion_id_fkey" FOREIGN KEY (line_promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ORDER_DETAILS ORDER_DETAILS_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS"
    ADD CONSTRAINT "ORDER_DETAILS_order_id_fkey" FOREIGN KEY (order_id) REFERENCES public."ORDERS"(order_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ORDER_DETAILS ORDER_DETAILS_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ORDER_DETAILS"
    ADD CONSTRAINT "ORDER_DETAILS_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: POINT_HISTORIES POINT_HISTORIES_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."POINT_HISTORIES"
    ADD CONSTRAINT "POINT_HISTORIES_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public."CUSTOMERS"(customer_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: POINT_HISTORIES POINT_HISTORIES_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."POINT_HISTORIES"
    ADD CONSTRAINT "POINT_HISTORIES_order_id_fkey" FOREIGN KEY (order_id) REFERENCES public."ORDERS"(order_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: POINT_HISTORIES POINT_HISTORIES_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."POINT_HISTORIES"
    ADD CONSTRAINT "POINT_HISTORIES_return_id_fkey" FOREIGN KEY (return_id) REFERENCES public."RETURN_ORDERS"(return_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: PRODUCTS PRODUCTS_brand_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCTS"
    ADD CONSTRAINT "PRODUCTS_brand_id_fkey" FOREIGN KEY (brand_id) REFERENCES public."BRANDS"(brand_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PRODUCTS PRODUCTS_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCTS"
    ADD CONSTRAINT "PRODUCTS_category_id_fkey" FOREIGN KEY (category_id) REFERENCES public."CATEGORIES"(category_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PRODUCT_IMAGES PRODUCT_IMAGES_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PRODUCT_IMAGES"
    ADD CONSTRAINT "PRODUCT_IMAGES_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: PROMOTIONS PROMOTIONS_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTIONS"
    ADD CONSTRAINT "PROMOTIONS_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTIONS PROMOTIONS_customer_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTIONS"
    ADD CONSTRAINT "PROMOTIONS_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES public."CUSTOMERS"(customer_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: PROMOTIONS PROMOTIONS_min_tier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTIONS"
    ADD CONSTRAINT "PROMOTIONS_min_tier_id_fkey" FOREIGN KEY (min_tier_id) REFERENCES public."CUSTOMER_TIERS"(tier_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: PROMOTION_BRANDS PROMOTION_BRANDS_brand_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_BRANDS"
    ADD CONSTRAINT "PROMOTION_BRANDS_brand_id_fkey" FOREIGN KEY (brand_id) REFERENCES public."BRANDS"(brand_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_BRANDS PROMOTION_BRANDS_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_BRANDS"
    ADD CONSTRAINT "PROMOTION_BRANDS_promotion_id_fkey" FOREIGN KEY (promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_CATEGORIES PROMOTION_CATEGORIES_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_CATEGORIES"
    ADD CONSTRAINT "PROMOTION_CATEGORIES_category_id_fkey" FOREIGN KEY (category_id) REFERENCES public."CATEGORIES"(category_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_CATEGORIES PROMOTION_CATEGORIES_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_CATEGORIES"
    ADD CONSTRAINT "PROMOTION_CATEGORIES_promotion_id_fkey" FOREIGN KEY (promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_ITEMS PROMOTION_ITEMS_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_ITEMS"
    ADD CONSTRAINT "PROMOTION_ITEMS_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_ITEMS PROMOTION_ITEMS_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_ITEMS"
    ADD CONSTRAINT "PROMOTION_ITEMS_promotion_id_fkey" FOREIGN KEY (promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PROMOTION_STEPS PROMOTION_STEPS_promotion_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PROMOTION_STEPS"
    ADD CONSTRAINT "PROMOTION_STEPS_promotion_id_fkey" FOREIGN KEY (promotion_id) REFERENCES public."PROMOTIONS"(promotion_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PURCHASE_ORDERS PURCHASE_ORDERS_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDERS"
    ADD CONSTRAINT "PURCHASE_ORDERS_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PURCHASE_ORDERS PURCHASE_ORDERS_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDERS"
    ADD CONSTRAINT "PURCHASE_ORDERS_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES public."SUPPLIERS"(supplier_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PURCHASE_ORDER_DETAILS PURCHASE_ORDER_DETAILS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDER_DETAILS"
    ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: PURCHASE_ORDER_DETAILS PURCHASE_ORDER_DETAILS_po_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDER_DETAILS"
    ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_po_id_fkey" FOREIGN KEY (po_id) REFERENCES public."PURCHASE_ORDERS"(po_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PURCHASE_ORDER_DETAILS PURCHASE_ORDER_DETAILS_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."PURCHASE_ORDER_DETAILS"
    ADD CONSTRAINT "PURCHASE_ORDER_DETAILS_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: REFRESH_TOKENS REFRESH_TOKENS_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."REFRESH_TOKENS"
    ADD CONSTRAINT "REFRESH_TOKENS_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDERS RETURN_ORDERS_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: RETURN_ORDERS RETURN_ORDERS_original_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_original_order_id_fkey" FOREIGN KEY (original_order_id) REFERENCES public."ORDERS"(order_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDERS RETURN_ORDERS_policy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES public."RETURN_POLICIES"(policy_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: RETURN_ORDERS RETURN_ORDERS_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_processed_by_fkey" FOREIGN KEY (processed_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDERS RETURN_ORDERS_shift_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDERS"
    ADD CONSTRAINT "RETURN_ORDERS_shift_id_fkey" FOREIGN KEY (shift_id) REFERENCES public."CASHIER_SHIFTS"(shift_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDER_DETAILS RETURN_ORDER_DETAILS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDER_DETAILS"
    ADD CONSTRAINT "RETURN_ORDER_DETAILS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDER_DETAILS RETURN_ORDER_DETAILS_order_detail_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDER_DETAILS"
    ADD CONSTRAINT "RETURN_ORDER_DETAILS_order_detail_id_fkey" FOREIGN KEY (order_detail_id) REFERENCES public."ORDER_DETAILS"(order_detail_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_ORDER_DETAILS RETURN_ORDER_DETAILS_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_ORDER_DETAILS"
    ADD CONSTRAINT "RETURN_ORDER_DETAILS_return_id_fkey" FOREIGN KEY (return_id) REFERENCES public."RETURN_ORDERS"(return_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RETURN_POLICY_RULES RETURN_POLICY_RULES_policy_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."RETURN_POLICY_RULES"
    ADD CONSTRAINT "RETURN_POLICY_RULES_policy_id_fkey" FOREIGN KEY (policy_id) REFERENCES public."RETURN_POLICIES"(policy_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ROLE_PERMISSIONS ROLE_PERMISSIONS_permission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ROLE_PERMISSIONS"
    ADD CONSTRAINT "ROLE_PERMISSIONS_permission_id_fkey" FOREIGN KEY (permission_id) REFERENCES public."PERMISSIONS"(permission_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ROLE_PERMISSIONS ROLE_PERMISSIONS_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ROLE_PERMISSIONS"
    ADD CONSTRAINT "ROLE_PERMISSIONS_role_id_fkey" FOREIGN KEY (role_id) REFERENCES public."ROLES"(role_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: STOCK_MOVEMENTS STOCK_MOVEMENTS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."STOCK_MOVEMENTS"
    ADD CONSTRAINT "STOCK_MOVEMENTS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: STOCK_MOVEMENTS STOCK_MOVEMENTS_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."STOCK_MOVEMENTS"
    ADD CONSTRAINT "STOCK_MOVEMENTS_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: SYSTEM_SETTINGS SYSTEM_SETTINGS_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."SYSTEM_SETTINGS"
    ADD CONSTRAINT "SYSTEM_SETTINGS_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TRANSFER_NOTES TRANSFER_NOTES_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTES"
    ADD CONSTRAINT "TRANSFER_NOTES_created_by_fkey" FOREIGN KEY (created_by) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TRANSFER_NOTE_ITEMS TRANSFER_NOTE_ITEMS_batch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTE_ITEMS"
    ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES public."BATCHES"(batch_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TRANSFER_NOTE_ITEMS TRANSFER_NOTE_ITEMS_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTE_ITEMS"
    ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public."PRODUCTS"(product_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TRANSFER_NOTE_ITEMS TRANSFER_NOTE_ITEMS_transfer_note_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."TRANSFER_NOTE_ITEMS"
    ADD CONSTRAINT "TRANSFER_NOTE_ITEMS_transfer_note_id_fkey" FOREIGN KEY (transfer_note_id) REFERENCES public."TRANSFER_NOTES"(transfer_note_id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: USER_ROLES USER_ROLES_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."USER_ROLES"
    ADD CONSTRAINT "USER_ROLES_role_id_fkey" FOREIGN KEY (role_id) REFERENCES public."ROLES"(role_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: USER_ROLES USER_ROLES_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."USER_ROLES"
    ADD CONSTRAINT "USER_ROLES_user_id_fkey" FOREIGN KEY (user_id) REFERENCES public."USERS"(user_id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--

\unrestrict SiWoedMkoBJOzTMbNHYeEbZ9WjJB78vSZhwqNs2jQ465JIkjfJ6Mde0bFBQLzHO

