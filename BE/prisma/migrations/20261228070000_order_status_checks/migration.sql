BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.digital_orders
  DROP CONSTRAINT digital_orders_status_check,
  ADD CONSTRAINT digital_orders_status_check
  CHECK (status IN ('PENDING','PAID','FAILED','CANCELLED','EXPIRED','ABANDONED'));

ALTER TABLE public.payment_orders
  DROP CONSTRAINT payment_orders_status_check,
  ADD CONSTRAINT payment_orders_status_check
  CHECK (status IN ('PENDING','PAID','FAILED','CANCELLED','EXPIRED'));

COMMIT;
