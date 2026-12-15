-- ====================================================================
-- APEX CRYPTO TRADING PLATFORM - COMPLETE SUPABASE DATABASE SCHEMA
-- Production PostgreSQL schema for Supabase SQL Editor
-- ====================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUMS & CUSTOM TYPES
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('customer', 'employee', 'admin', 'super_admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE trade_direction AS ENUM ('UP', 'DOWN');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE trade_status AS ENUM ('ACTIVE', 'WON', 'LOST', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE transaction_type AS ENUM ('deposit', 'withdrawal', 'transfer', 'trade_win', 'trade_loss', 'adjustment');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE transaction_status AS ENUM ('pending', 'completed', 'failed', 'rejected');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. HELPER FUNCTIONS

-- Helper function to generate human-readable customer UID (e.g. APX-98234172)
CREATE OR REPLACE FUNCTION generate_display_uid()
RETURNS TEXT AS $$
DECLARE
    new_uid TEXT;
    done BOOL;
BEGIN
    done := FALSE;
    WHILE NOT done LOOP
        new_uid := 'APX-' || LPAD(FLOOR(RANDOM() * 100000000)::TEXT, 8, '0');
        done := NOT EXISTS(SELECT 1 FROM public.profiles WHERE display_uid = new_uid);
    END LOOP;
    RETURN new_uid;
END;
$$ LANGUAGE plpgsql VOLATILE;

-- Helper trigger function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. TABLES DEFINITIONS

-- 4.1 PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_uid TEXT UNIQUE NOT NULL DEFAULT generate_display_uid(),
    name TEXT,
    email TEXT,
    phone TEXT,
    country_code TEXT,
    avatar_url TEXT,
    kyc_tier TEXT DEFAULT 'TIER_1',
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'employee', 'admin', 'super_admin')),
    account_status TEXT DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'restricted', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_display_uid ON public.profiles(display_uid);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- 4.2 WALLETS TABLE
CREATE TABLE IF NOT EXISTS public.wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
    currency TEXT NOT NULL DEFAULT 'USD',
    total_balance NUMERIC(20, 8) NOT NULL DEFAULT 10000.00000000 CHECK (total_balance >= 0),
    available_balance NUMERIC(20, 8) NOT NULL DEFAULT 10000.00000000 CHECK (available_balance >= 0),
    locked_balance NUMERIC(20, 8) NOT NULL DEFAULT 0.00000000 CHECK (locked_balance >= 0),
    today_pnl_amount NUMERIC(20, 8) NOT NULL DEFAULT 0.00000000,
    today_pnl_percent NUMERIC(8, 4) NOT NULL DEFAULT 0.0000,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON public.wallets(user_id);

-- 4.3 TRADES TABLE
CREATE TABLE IF NOT EXISTS public.trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('UP', 'DOWN')),
    amount NUMERIC(20, 8) NOT NULL CHECK (amount > 0),
    duration_seconds INT NOT NULL DEFAULT 60,
    return_percent NUMERIC(8, 2) NOT NULL DEFAULT 85.00,
    start_price NUMERIC(20, 8) NOT NULL,
    exit_price NUMERIC(20, 8),
    pnl NUMERIC(20, 8) DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'WON', 'LOST', 'CANCELLED')),
    is_win BOOLEAN,
    start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    end_time TIMESTAMPTZ NOT NULL,
    settled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trades_user_id ON public.trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_status ON public.trades(status);
CREATE INDEX IF NOT EXISTS idx_trades_created_at ON public.trades(created_at DESC);

-- 4.4 TRANSACTIONS TABLE
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'transfer', 'trade_win', 'trade_loss', 'adjustment')),
    amount NUMERIC(20, 8) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'rejected')),
    reference TEXT,
    description TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON public.transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON public.transactions(created_at DESC);

-- 4.5 DEPOSITS TABLE
CREATE TABLE IF NOT EXISTS public.deposits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount NUMERIC(20, 8) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'USD',
    method TEXT NOT NULL,
    reference TEXT,
    proof_url TEXT,
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_deposits_user_id ON public.deposits(user_id);
CREATE INDEX IF NOT EXISTS idx_deposits_status ON public.deposits(status);

-- 4.6 WITHDRAWALS TABLE
CREATE TABLE IF NOT EXISTS public.withdrawals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    amount NUMERIC(20, 8) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'USD',
    destination TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'completed', 'rejected')),
    reference TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON public.withdrawals(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON public.withdrawals(status);

-- 5. AUTOMATIC TRIGGERS

-- Updated_at triggers
DROP TRIGGER IF EXISTS on_profiles_updated ON public.profiles;
CREATE TRIGGER on_profiles_updated
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS on_wallets_updated ON public.wallets;
CREATE TRIGGER on_wallets_updated
    BEFORE UPDATE ON public.wallets
    FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

DROP TRIGGER IF EXISTS on_trades_updated ON public.trades;
CREATE TRIGGER on_trades_updated
    BEFORE UPDATE ON public.trades
    FOR EACH ROW EXECUTE PROCEDURE public.handle_updated_at();

-- Trigger for new user signup: Automatically creates Profile and initial Wallet
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    user_full_name TEXT;
BEGIN
    user_full_name := COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'name',
        SPLIT_PART(NEW.email, '@', 1)
    );

    -- 1. Insert Profile
    INSERT INTO public.profiles (
        id,
        display_uid,
        name,
        email,
        avatar_url,
        role,
        kyc_tier,
        account_status
    )
    VALUES (
        NEW.id,
        generate_display_uid(),
        user_full_name,
        NEW.email,
        NEW.raw_user_meta_data->>'avatar_url',
        'customer',
        'TIER_1',
        'active'
    )
    ON CONFLICT (id) DO UPDATE
    SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
        updated_at = NOW();

    -- 2. Insert Default User Wallet with 10,000 Demo USD Balance
    INSERT INTO public.wallets (
        user_id,
        currency,
        total_balance,
        available_balance,
        locked_balance
    )
    VALUES (
        NEW.id,
        'USD',
        10000.00000000,
        10000.00000000,
        0.00000000
    )
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 6. ROW LEVEL SECURITY (RLS) POLICIES

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;

-- Helper function to check if the current user is an admin or employee
CREATE OR REPLACE FUNCTION public.is_admin_or_staff()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role IN ('admin', 'super_admin', 'employee')
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6.1 PROFILES POLICIES
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        -- Protect role and account_status from self-escalation
        AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
        AND account_status = (SELECT account_status FROM public.profiles WHERE id = auth.uid())
    );

DROP POLICY IF EXISTS "Admins can update any profile" ON public.profiles;
CREATE POLICY "Admins can update any profile"
    ON public.profiles FOR UPDATE
    USING (public.is_admin_or_staff());

-- 6.2 WALLETS POLICIES
DROP POLICY IF EXISTS "Users can view own wallet" ON public.wallets;
CREATE POLICY "Users can view own wallet"
    ON public.wallets FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can update own wallet balance" ON public.wallets;
CREATE POLICY "Users can update own wallet balance"
    ON public.wallets FOR UPDATE
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

-- 6.3 TRADES POLICIES
DROP POLICY IF EXISTS "Users can view own trades" ON public.trades;
CREATE POLICY "Users can view own trades"
    ON public.trades FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can create own trades" ON public.trades;
CREATE POLICY "Users can create own trades"
    ON public.trades FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own trades" ON public.trades;
CREATE POLICY "Users can update own trades"
    ON public.trades FOR UPDATE
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

-- 6.4 TRANSACTIONS POLICIES
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions"
    ON public.transactions FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
CREATE POLICY "Users can insert own transactions"
    ON public.transactions FOR INSERT
    WITH CHECK (auth.uid() = user_id OR public.is_admin_or_staff());

-- 6.5 DEPOSITS POLICIES
DROP POLICY IF EXISTS "Users can view own deposits" ON public.deposits;
CREATE POLICY "Users can view own deposits"
    ON public.deposits FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can create own deposits" ON public.deposits;
CREATE POLICY "Users can create own deposits"
    ON public.deposits FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can update deposits" ON public.deposits;
CREATE POLICY "Admins can update deposits"
    ON public.deposits FOR UPDATE
    USING (public.is_admin_or_staff());

-- 6.6 WITHDRAWALS POLICIES
DROP POLICY IF EXISTS "Users can view own withdrawals" ON public.withdrawals;
CREATE POLICY "Users can view own withdrawals"
    ON public.withdrawals FOR SELECT
    USING (auth.uid() = user_id OR public.is_admin_or_staff());

DROP POLICY IF EXISTS "Users can create own withdrawals" ON public.withdrawals;
CREATE POLICY "Users can create own withdrawals"
    ON public.withdrawals FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can update withdrawals" ON public.withdrawals;
CREATE POLICY "Admins can update withdrawals"
    ON public.withdrawals FOR UPDATE
    USING (public.is_admin_or_staff());

-- 7. STORAGE BUCKETS (If storage schema is present)
DO $$
BEGIN
    INSERT INTO storage.buckets (id, name, public)
    VALUES 
        ('avatars', 'avatars', true),
        ('deposit-proofs', 'deposit-proofs', false),
        ('verification-documents', 'verification-documents', false)
    ON CONFLICT (id) DO NOTHING;
EXCEPTION
    WHEN undefined_table THEN null;
END $$;

-- Storage policies (wrapped safely)
DO $$
BEGIN
    -- Public avatar access
    DROP POLICY IF EXISTS "Public Avatar Access" ON storage.objects;
    CREATE POLICY "Public Avatar Access"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'avatars');

    -- Authenticated avatar upload
    DROP POLICY IF EXISTS "Users can upload own avatar" ON storage.objects;
    CREATE POLICY "Users can upload own avatar"
        ON storage.objects FOR INSERT
        WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

    -- Private deposit proofs
    DROP POLICY IF EXISTS "Users can upload deposit proofs" ON storage.objects;
    CREATE POLICY "Users can upload deposit proofs"
        ON storage.objects FOR INSERT
        WITH CHECK (bucket_id = 'deposit-proofs' AND auth.uid()::text = (storage.foldername(name))[1]);

    DROP POLICY IF EXISTS "Users can view own deposit proofs" ON storage.objects;
    CREATE POLICY "Users can view own deposit proofs"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'deposit-proofs' AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_admin_or_staff()));
EXCEPTION
    WHEN undefined_table THEN null;
END $$;

-- 8. REALTIME REPLICATION (Enable realtime for active trades, wallet, and transactions)
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.wallets;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.trades;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
EXCEPTION
    WHEN undefined_object THEN null;
    WHEN duplicate_object THEN null;
END $$;

-- ====================================================================
-- END OF SCHEMA MIGRATION SCRIPT
-- ====================================================================
